-- NOTA (fix de 15/12/2026, substitui a versao da PR #3871): duas correcoes que a versao
-- anterior nao tinha, provadas em producao com transacao revertida:
--   1. udit_logs.entity_id e uuid: p_contact_id::text fazia toda chamada das RPCs
--      estourar 42804: column "entity_id" is of type uuid but expression is of type text;
--   2. o gatilho guard_message_immutable_columns recusava o marcador proprio da LGPD-2
--      (42501: message_content_edit_requires_rpc). A guarda ganha a MESMA isencao
--      explicita do expurgo por prazo, restrita ao dono da funcao e a primeira anonimizacao.
-- O DDL e idempotente (IF NOT EXISTS / CREATE OR REPLACE), entao rodar depois da versao
-- antiga nao conflita.
-- =============================================================================================
-- LGPD-2 — Portabilidade e exclusão a pedido do titular (art. 18, II e VI, LGPD)
--
-- Item do ledger: docs/pendencias/exportaa-a-o-portabilidade-e-exclusa-o-a-pedido--lgpd2.md
--
--   (a) tabela `contact_data_subject_requests`: o pedido do titular com prazo de 15 dias
--       (due_at), autor, decisão e trilha. Nada é apagado no ato do pedido;
--   (b) `export_contact_data(p_contact_id)` — portabilidade: devolve em JSON os dados
--       pessoais do contato, as notas e o texto das mensagens ainda não anonimizadas;
--   (c) `request_contact_erasure(p_contact_id, p_reason)` — registra o pedido de exclusão;
--   (d) `process_contact_data_subject_request(p_request_id, p_decision)` — o gestor decide.
--       'completed' ANONIMIZA (não apaga): mesmo formato do expurgo por prazo da LGPD-1
--       (nome vira "Contato anonimizado", telefone/e-mail/avatar/endereço saem, mensagens
--       recebem o marcador e `anonymized_at`), preservando FKs, histórico de negócios e
--       contadores. Apagar a linha quebraria relatórios e conversas de terceiros;
--   (e) tudo auditado em `audit_logs` (`lgpd.export`, `lgpd.erasure_requested`,
--       `lgpd.erasure_completed`, `lgpd.erasure_rejected`).
--
-- Rollback:
--   drop function if exists public.process_contact_data_subject_request(uuid, text);
--   drop function if exists public.request_contact_erasure(uuid, text);
--   drop function if exists public.export_contact_data(uuid);
--   drop table if exists public.contact_data_subject_requests;
-- =============================================================================================

CREATE TABLE IF NOT EXISTS public.contact_data_subject_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('export', 'erasure')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'completed', 'rejected')),
  reason text,
  requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz NOT NULL DEFAULT now() + interval '15 days',
  decided_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decided_at timestamptz,
  decision_notes text,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cdsr_status_due
  ON public.contact_data_subject_requests (status, due_at);
CREATE INDEX IF NOT EXISTS idx_cdsr_contact
  ON public.contact_data_subject_requests (contact_id, requested_at DESC);

COMMENT ON TABLE public.contact_data_subject_requests IS
  'LGPD-2: pedidos de titular (exportacao ou exclusao) com prazo de 15 dias. Escrita so pelas RPCs SECURITY DEFINER.';

ALTER TABLE public.contact_data_subject_requests ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.contact_data_subject_requests TO authenticated, service_role;

DROP POLICY IF EXISTS "gestao le pedidos de titular" ON public.contact_data_subject_requests;
CREATE POLICY "gestao le pedidos de titular" ON public.contact_data_subject_requests
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

DROP TRIGGER IF EXISTS trg_cdsr_updated_at ON public.contact_data_subject_requests;
CREATE TRIGGER trg_cdsr_updated_at
  BEFORE UPDATE ON public.contact_data_subject_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ---------------------------------------------------------------------------------------------
-- Guarda de imutabilidade do conteudo das mensagens: isencao explicita do tombstone da LGPD-2
-- (mesmo formato do expurgo por prazo da LGPD-1: so o dono da funcao, so na primeira
-- anonimizacao da linha e so com o marcador exato).
-- ---------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_message_immutable_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  -- Edges (service_role) continuam atualizando status, external_id e midia.
  IF current_user = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Identidade da mensagem: nunca muda pelo cliente autenticado. O dono da RPC
  -- (postgres) nao e barrado aqui porque complete_outbound_message troca
  -- external_id/status; o conteudo tem guarda propria abaixo, que vale para ele
  -- tambem.
  IF current_user <> 'postgres' THEN
    IF NEW.sender IS DISTINCT FROM OLD.sender
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.external_id IS DISTINCT FROM OLD.external_id
       OR NEW.contact_id IS DISTINCT FROM OLD.contact_id
       OR NEW.agent_id IS DISTINCT FROM OLD.agent_id THEN
      RAISE EXCEPTION 'message_immutable_columns_forbidden'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Conteudo: so pela RPC edit_message (dono + marca de sessao) ou no soft
  -- delete inicial com o tombstone padrao. Um UPDATE direto de content por
  -- authenticated cai aqui, mesmo dentro da janela de edicao; ligar is_deleted=true
  -- com outro texto, reescrever uma mensagem ja apagada ou desfazer is_deleted
  -- nao vira atalho.
  IF OLD.is_deleted IS TRUE
     AND NEW.is_deleted IS NOT TRUE
     AND current_user NOT IN ('postgres', 'service_role') THEN
    RAISE EXCEPTION 'message_undelete_forbidden'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.content IS DISTINCT FROM OLD.content
     AND NOT (OLD.is_deleted IS NOT TRUE
              AND NEW.is_deleted IS TRUE
              AND NEW.content = '[Mensagem apagada]')
     AND NOT (current_user = 'postgres'
              AND coalesce(current_setting('app.edit_message_rpc', true), 'off') = 'on')
     -- Expurgo por prazo (LGPD, 20261128190000 + 20261204160000): o dono da funcao
     -- SECURITY DEFINER grava o tombstone de retencao na primeira anonimizacao da linha.
     AND NOT (current_user = 'postgres'
              AND OLD.anonymized_at IS NULL
              AND NEW.anonymized_at IS NOT NULL
              AND NEW.content IN ('[mensagem expurgada por prazo de retencao]',
                                  '[mensagem anonimizada a pedido do titular]')) THEN
    RAISE EXCEPTION 'message_content_edit_requires_rpc'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;
-- ---------------------------------------------------------------------------------------------
-- (b) Portabilidade
-- ---------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.export_contact_data(p_contact_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_contact public.contacts;
  v_allowed boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_contact FROM public.contacts WHERE id = p_contact_id;
  IF v_contact.id IS NULL THEN
    RAISE EXCEPTION 'contact_not_found' USING ERRCODE = '22023';
  END IF;

  v_allowed := public.is_admin_or_supervisor(auth.uid())
            OR public.can_edit_contact(v_contact.assigned_to, v_contact.queue_id);

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (auth.uid(), 'lgpd.export', 'contact', p_contact_id,
          jsonb_build_object('kind', 'portability'));

  RETURN jsonb_build_object(
    'generated_at', now(),
    'legal_basis', 'LGPD art. 18, II (portabilidade)',
    'contact', jsonb_build_object(
      'id', v_contact.id,
      'name', v_contact.name,
      'phone', v_contact.phone,
      'email', v_contact.email,
      'company', v_contact.company,
      'job_title', v_contact.job_title,
      'nickname', v_contact.nickname,
      'address', v_contact.address,
      'address_number', v_contact.address_number,
      'neighborhood', v_contact.neighborhood,
      'city', v_contact.city,
      'state', v_contact.state,
      'postal_code', v_contact.postal_code,
      'lead_origin', v_contact.lead_origin,
      'tags', v_contact.tags,
      'notes', v_contact.notes,
      'created_at', v_contact.created_at,
      'anonymized_at', v_contact.anonymized_at
    ),
    'contact_notes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'created_at', note.created_at,
               'category', note.category,
               'content', note.content))
        FROM (SELECT * FROM public.contact_notes
               WHERE contact_id = p_contact_id
               ORDER BY created_at DESC LIMIT 1000) AS note
    ), '[]'::jsonb),
    'messages', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'created_at', msg.created_at,
               'sender', msg.sender,
               'type', msg.message_type,
               'content', msg.content,
               'has_media', msg.media_url IS NOT NULL))
        FROM (SELECT * FROM public.messages
               WHERE contact_id = p_contact_id
               ORDER BY created_at DESC LIMIT 2000) AS msg
    ), '[]'::jsonb),
    'messages_limited_to', 2000
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.export_contact_data(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.export_contact_data(uuid) TO authenticated;

COMMENT ON FUNCTION public.export_contact_data(uuid) IS
  'LGPD-2: portabilidade — JSON com dados pessoais, notas e ate 2000 mensagens do contato. Gestao ou responsavel pelo contato.';

-- ---------------------------------------------------------------------------------------------
-- (c) Pedido de exclusão
-- ---------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_contact_erasure(p_contact_id uuid, p_reason text DEFAULT NULL)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_request_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.contacts WHERE id = p_contact_id) THEN
    RAISE EXCEPTION 'contact_not_found' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_request_id
    FROM public.contact_data_subject_requests
   WHERE contact_id = p_contact_id AND kind = 'erasure' AND status = 'pending'
   LIMIT 1;

  IF v_request_id IS NULL THEN
    INSERT INTO public.contact_data_subject_requests
      (contact_id, kind, reason, requested_by)
    VALUES (p_contact_id, 'erasure', NULLIF(btrim(COALESCE(p_reason, '')), ''), auth.uid())
    RETURNING id INTO v_request_id;

    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
    VALUES (auth.uid(), 'lgpd.erasure_requested', 'contact', p_contact_id,
            jsonb_build_object('request_id', v_request_id, 'reason', p_reason));
  END IF;

  RETURN v_request_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.request_contact_erasure(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_contact_erasure(uuid, text) TO authenticated;

COMMENT ON FUNCTION public.request_contact_erasure(uuid, text) IS
  'LGPD-2: registra pedido de exclusao com prazo de 15 dias. Nao apaga nada; a decisao e do gestor.';

-- ---------------------------------------------------------------------------------------------
-- (d) Decisão: completar (anonimizar) ou recusar
-- ---------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.process_contact_data_subject_request(
  p_request_id uuid,
  p_decision text,
  p_decision_notes text DEFAULT NULL
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_request public.contact_data_subject_requests;
  v_now timestamptz := now();
  v_messages integer := 0;
  v_notes integer := 0;
  v_contact_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF p_decision NOT IN ('completed', 'rejected') THEN
    RAISE EXCEPTION 'invalid_decision' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_request
    FROM public.contact_data_subject_requests
   WHERE id = p_request_id
   FOR UPDATE;
  IF v_request.id IS NULL THEN
    RAISE EXCEPTION 'request_not_found' USING ERRCODE = '22023';
  END IF;
  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'request_already_decided' USING ERRCODE = '22023';
  END IF;

  v_contact_id := v_request.contact_id;

  IF p_decision = 'completed' AND v_request.kind = 'erasure' THEN
    -- mensagens: mesmo formato do expurgo por prazo (LGPD-1) — texto vira marcador
    WITH alvo AS (
      SELECT id FROM public.messages
       WHERE contact_id = v_contact_id AND anonymized_at IS NULL
       FOR UPDATE
    )
    UPDATE public.messages AS message
       SET content = '[mensagem anonimizada a pedido do titular]',
           media_url = NULL,
           anonymized_at = v_now,
           updated_at = v_now
      FROM alvo
     WHERE message.id = alvo.id;
    GET DIAGNOSTICS v_messages = ROW_COUNT;

    WITH notas AS (
      SELECT id FROM public.contact_notes WHERE contact_id = v_contact_id FOR UPDATE
    )
    DELETE FROM public.contact_notes AS note USING notas WHERE note.id = notas.id;
    GET DIAGNOSTICS v_notes = ROW_COUNT;

    UPDATE public.contacts
       SET name = 'Contato anonimizado',
           phone = 'anon-' || replace(id::text, '-', ''),
           -- phone_search_digits e coluna GERADA a partir de phone: nao se escreve nela.
           email = NULL,
           avatar_url = NULL,
           nickname = NULL,
           company = NULL,
           job_title = NULL,
           notes = NULL,
           tags = '{}',
           lead_origin = NULL,
           address = NULL,
           address_number = NULL,
           neighborhood = NULL,
           city = NULL,
           state = NULL,
           postal_code = NULL,
           latitude = NULL,
           longitude = NULL,
           anonymized_at = COALESCE(anonymized_at, v_now),
           updated_at = v_now
     WHERE id = v_contact_id;
  END IF;

  UPDATE public.contact_data_subject_requests
     SET status = p_decision,
         decided_by = auth.uid(),
         decided_at = v_now,
         decision_notes = NULLIF(btrim(COALESCE(p_decision_notes, '')), ''),
         updated_at = v_now
   WHERE id = p_request_id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    auth.uid(),
    CASE WHEN p_decision = 'completed' THEN 'lgpd.erasure_completed' ELSE 'lgpd.erasure_rejected' END,
    'contact',
    v_contact_id,
    jsonb_build_object(
      'request_id', p_request_id,
      'kind', v_request.kind,
      'messages_anonymized', v_messages,
      'notes_deleted', v_notes,
      'decision_notes', p_decision_notes
    )
  );

  RETURN jsonb_build_object(
    'request_id', p_request_id,
    'status', p_decision,
    'messages_anonymized', v_messages,
    'notes_deleted', v_notes
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.process_contact_data_subject_request(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_contact_data_subject_request(uuid, text, text) TO authenticated;

COMMENT ON FUNCTION public.process_contact_data_subject_request(uuid, text, text) IS
  'LGPD-2: decide o pedido do titular. completed anonimiza contato/mensagens (nao apaga) e remove notas pessoais; rejected so encerra. Gestao apenas.';
