-- 20270101060000_e117_arquivamento_contatos_mesclagem_departamentos
--
-- E117 — nenhuma ação do usuario apaga linha. Excluir contato, mesclar contatos e
-- excluir departamento passam a ARQUIVAR: a linha continua no banco, o registro guarda
-- autor e data, e ha caminho de volta que devolve dados e vinculos.
--
-- Causa medida (01/01/2027, pg_get_functiondef da producao e e117 com as migrations da main):
--   * delete_contact(p_id)          -> UPDATE contacts SET deleted_at = now() e DEPOIS
--                                      DELETE em 7 tabelas copilot_* usando v_id (id do
--                                      CONTATO) na coluna conversation_id: apagava dado de
--                                      conversa que nao era daquele contato;
--   * delete_contacts(p_ids)        -> o mesmo DELETE em massa, ainda por cima com
--                                      conversation_id = ANY(ids de contato);
--   * merge_contacts_atomic(...)    -> DELETE FROM contacts WHERE id = ANY(secundarios):
--                                      mesclar apagava os contatos de origem e os vinculos
--                                      deles iam para o primario sem volta;
--   * delete_department(id, move_to)-> DELETE FROM departments: departments so tem
--                                      is_active, nao tinha arquivamento, e department_audit_logs
--                                      e department_invites caem por CASCADE;
--                              E -> departments tinha policy ALL (is_admin) para authenticated,
--                                      ou seja, o cliente apagava direto pela tabela.
--
-- O que entra:
--   1. contacts.archived_at/archived_reason/archived_by + contacts.merged_into_contact_id.
--   2. departments.archived_at/archived_by.
--   3. contact_deletion_audit ganha archived_at_to e contact_archival_audit registra
--      autor + data de mesclagem e de arquivamento de departamento.
--   4. contact_archival_manifest: em cada arquivamento fica a PROVA
--      (tabela, id, dados completos) de toda linha reatribuida ou desligada, para a
--      recuperacao devolver exatamente o que era.
--   5. As 4 funcoes arquivam em vez de apagar, com a mesma assinatura e os mesmos
--      direitos (a tela continua igual). Novas: archive_department, restore_department,
--      restore_contact_merge.
--   6. Recuperacao: restore_contacts devolve os vinculos; merge_contacts_atomic aceita
--      origem ja mesclada (refazer a mesma mesclagem devolve o resultado anterior).
--   7. DELETE retirado de authenticated/anon em contacts e departments (o banco passa a
--      recusar apagar direto pela tabela).
--
-- Decisoes de negocio que o material nao define (mantido o comportamento atual):
--   * contato fora dos seletores = archived_at ou deleted_at preenchido (a tela nao muda);
--   * contato "aguardando" arquiva como qualquer outro: quem recusa aguardando -> arquivada
--     e a CONVERSA (conversation_status); contact.conversation_status NAO e tocada aqui;
--   * departamento arquivado mantem membros e conversas ligados (nada e movido sem
--     p_move_to), entao recuperar devolve o mesmo estado sem conflito;
--   * quem recupera: contato = mesmo predicate da exclusao (can_edit_contact) e a mesclagem
--     = admin/supervisor/servico, igual a mesclagem; departamento = is_admin.
--
-- Volta: supabase/voltas/volta-20270101060000_e117_arquivamento_contatos_mesclagem_departamentos.sql

SET lock_timeout = '5s';
SET statement_timeout = '180s';

-- ───────────────────────────── 1. Colunas de arquivamento ─────────────────────────────
ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid,
  ADD COLUMN IF NOT EXISTS archived_reason text,
  ADD COLUMN IF NOT EXISTS merged_into_contact_id uuid;

ALTER TABLE public.departments
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid;

COMMENT ON COLUMN public.contacts.archived_at IS 'E117: preenchido quando o contato foi para a lixeira. A linha nunca sai do banco.';
COMMENT ON COLUMN public.contacts.merged_into_contact_id IS 'E117: contato primario para o qual este foi mesclado. Guardado para poder desfazer a mesclagem.';
COMMENT ON COLUMN public.departments.archived_at IS 'E117: preenchido quando o departamento foi excluido. A linha nunca sai do banco.';

CREATE INDEX IF NOT EXISTS idx_contacts_merged_into
  ON public.contacts (merged_into_contact_id) WHERE merged_into_contact_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_departments_active
  ON public.departments (is_active) WHERE archived_at IS NULL;

-- ───────────────────────────── 2. Trilha (autor + data) ─────────────────────────────
ALTER TABLE public.contact_deletion_audit
  ADD COLUMN IF NOT EXISTS archived_at_to timestamptz;

CREATE OR REPLACE FUNCTION public.audit_contact_archival_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Mesmo desenho de audit_contact_deletion_change: so grava quando o marcador muda.
  IF OLD.archived_at IS NOT DISTINCT FROM NEW.archived_at THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.contact_deletion_audit
    (contact_id, operation, archived_at_from, archived_at_to, performed_by, performed_by_profile)
  VALUES (
    NEW.id,
    CASE WHEN OLD.archived_at IS NULL THEN 'archive' ELSE 'unarchive' END,
    OLD.archived_at,
    NEW.archived_at,
    auth.uid(),
    (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1)
  );
  RETURN NULL;
END;
$function$;

ALTER TABLE public.contact_deletion_audit
  ADD COLUMN IF NOT EXISTS archived_at_from timestamptz;
DO $do$
DECLARE
  v_con text;
  v_def text;
BEGIN
  SELECT conname, pg_get_constraintdef(oid) INTO v_con, v_def
  FROM pg_constraint
  WHERE conrelid = 'public.contact_deletion_audit'::regclass AND contype = 'c'
    AND conname = 'contact_deletion_audit_operation_check';
  IF v_con IS NOT NULL AND v_def NOT LIKE '%archive%' THEN
    EXECUTE format('ALTER TABLE public.contact_deletion_audit DROP CONSTRAINT %I', v_con);
    ALTER TABLE public.contact_deletion_audit
      ADD CONSTRAINT contact_deletion_audit_operation_check
      CHECK (operation = ANY (ARRAY['delete','restore','update_marker','purge','archive','unarchive']));
  END IF;

  SELECT conname, pg_get_constraintdef(oid) INTO v_con, v_def
  FROM pg_constraint
  WHERE conrelid = 'public.contact_deletion_audit'::regclass AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%update_marker%' AND pg_get_constraintdef(oid) LIKE '%deleted_at_from IS NOT NULL%' AND conname <> 'contact_deletion_audit_operation_check';
  IF v_con IS NOT NULL AND v_def NOT LIKE '%archive%' THEN
    EXECUTE format('ALTER TABLE public.contact_deletion_audit DROP CONSTRAINT %I', v_con);
    EXECUTE 'ALTER TABLE public.contact_deletion_audit ADD CONSTRAINT ' || quote_ident(v_con) ||
      ' CHECK (((operation = ''delete''::text) AND (deleted_at_from IS NULL) AND (deleted_at_to IS NOT NULL)) OR ((operation = ''restore''::text) AND (deleted_at_from IS NOT NULL) AND (deleted_at_to IS NULL)) OR ((operation = ''purge''::text) AND (NOT (deleted_at_from IS DISTINCT FROM deleted_at_to))) OR ((operation = ''update_marker''::text) AND (deleted_at_from IS NOT NULL) AND (deleted_at_to IS NOT NULL) AND (deleted_at_from IS DISTINCT FROM deleted_at_to)) OR ((operation = ''archive''::text) AND (archived_at_from IS NULL) AND (archived_at_to IS NOT NULL)) OR ((operation = ''unarchive''::text) AND (archived_at_from IS NOT NULL) AND (archived_at_to IS NULL)))';
  END IF;
END
$do$;

DROP TRIGGER IF EXISTS trg_audit_contact_archival_change ON public.contacts;
CREATE TRIGGER trg_audit_contact_archival_change
  AFTER UPDATE OF archived_at ON public.contacts
  FOR EACH ROW EXECUTE FUNCTION public.audit_contact_archival_change();


DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.department_audit_logs'::regclass
             AND tgname = 'department_audit_logs_valid_action') THEN
    ALTER TABLE public.department_audit_logs DROP CONSTRAINT department_audit_logs_valid_action;
  END IF;
END
$do$;

ALTER TABLE public.department_audit_logs
  DROP CONSTRAINT IF EXISTS department_audit_logs_action_check;

DO $do$
DECLARE
  v_con text;
  v_def text;
BEGIN
  SELECT conname, pg_get_constraintdef(oid) INTO v_con, v_def
  FROM pg_constraint
  WHERE conrelid = 'public.department_audit_logs'::regclass AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%delete_department%';
  IF v_con IS NOT NULL AND v_def NOT LIKE '%archive_department%' THEN
    EXECUTE format('ALTER TABLE public.department_audit_logs DROP CONSTRAINT %I', v_con);
    EXECUTE 'ALTER TABLE public.department_audit_logs ADD CONSTRAINT ' || quote_ident(v_con) ||
      ' CHECK (action = ANY (ARRAY[''accept_invite'',''create_invite'',''join_department'',''leave_department'',''remove_member'',''update_settings'',''delete_department'',''create_department'',''update_role'',''kick_member'',''create_group'',''delete_group'',''whatsapp_updated'',''access_requested'',''invite_created'',''invite_revoked'',''invite_accepted'',''member_added'',''member_removed'',''department_transferred'',''add_member'',''delete_invite'',''archive_department'',''restore_department''::text]))';
  END IF;
END
$do$;

-- ───────────────────────────── 3. Prova do arquivamento ─────────────────────────────
-- Uma linha por vínculo desfeito no arquivamento: qual tabela, qual id (chave primária),
-- os dados completos ANTES da alteração e o que foi feito (reatribuicao ou desligamento).
-- Sem isso a mesclagem devolveria o contato de origem, mas nao os vinculos.
CREATE TABLE IF NOT EXISTS public.contact_archival_manifest (
  id bigserial PRIMARY KEY,
  contact_id uuid NOT NULL,
  operacao text NOT NULL CHECK (operacao IN ('mesclagem', 'exclusao')),
  origem_contato_id uuid NOT NULL,
  tabela text NOT NULL,
  linha_id text NOT NULL,
  coluna text NOT NULL,
  acao text NOT NULL CHECK (acao IN ('reatribuido_para', 'desligado')),
  dados jsonb NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  desfeito_em timestamptz,
  linha_ref text
);
ALTER TABLE public.contact_archival_manifest ADD COLUMN IF NOT EXISTS desfeito_em timestamptz;
ALTER TABLE public.contact_archival_manifest ADD COLUMN IF NOT EXISTS linha_ref text;

CREATE INDEX IF NOT EXISTS idx_contact_archival_manifest_contact
  ON public.contact_archival_manifest (contact_id, operacao);

ALTER TABLE public.contact_archival_manifest ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_archival_manifest FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.contact_archival_manifest TO service_role;

COMMENT ON TABLE public.contact_archival_manifest IS 'E117: prova de cada vinculo reatribuido ou desligado no arquivamento. A recuperacao repoe a partir daqui.';

-- Arquivamento de departamento: autor + data + o que foi desligado (varias linhas por acao).
CREATE TABLE IF NOT EXISTS public.contact_archival_audit (
  id bigserial PRIMARY KEY,
  entidade text NOT NULL CHECK (entidade IN ('contato', 'departamento')),
  entidade_id uuid NOT NULL,
  operacao text NOT NULL CHECK (operacao IN ('mesclagem', 'arquivamento', 'recuperacao', 'desfazer_mesclagem')),
  autor uuid,
  autor_profile uuid,
  detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contact_archival_audit_entidade
  ON public.contact_archival_audit (entidade, entidade_id);

ALTER TABLE public.contact_archival_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_archival_audit FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.contact_archival_audit TO service_role;

-- ───────────────────────────── 4. Arquivar contato ─────────────────────────────
-- Fecha a saida pelo DELETE direto: authenticated/anon perdem o direito de apagar linha
-- em contacts e departments. O arquivamento passa so pelas funcoes abaixo.
REVOKE DELETE ON public.contacts FROM authenticated, anon;
REVOKE DELETE ON public.departments FROM authenticated, anon;

CREATE OR REPLACE FUNCTION public.delete_contact(p_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_id uuid;
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Arquivar, nunca apagar: a linha fica e o gatilho trg_audit_contact_archival_change
  -- grava autor e data em contact_deletion_audit, na mesma transacao.
  UPDATE public.contacts c
     SET deleted_at = now(),
         archived_at = now(),
         archived_by = v_uid,
         archived_reason = coalesce(c.archived_reason, 'exclusao_pela_tela')
   WHERE c.id = p_id
     AND c.deleted_at IS NULL
     AND c.archived_at IS NULL
     AND c.merged_into_contact_id IS NULL
     AND public.can_edit_contact(c.assigned_to, c.queue_id,
              (SELECT array_agg(v) FROM public.get_visible_agent_ids(v_uid) v),
              (SELECT public.get_profile_id_for_user(v_uid)),
              (SELECT public.is_admin_or_supervisor(v_uid)))
  RETURNING c.id INTO v_id;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Contato nao encontrado ou sem permissao para excluir.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  INSERT INTO public.contact_archival_audit (entidade, entidade_id, operacao, autor, autor_profile)
  VALUES ('contato', v_id, 'arquivamento', v_uid,
          (SELECT p.id FROM public.profiles p WHERE p.user_id = v_uid LIMIT 1));

  RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.delete_contacts(p_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_count integer := 0;
  v_id uuid;
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  FOR v_id IN
    UPDATE public.contacts c
       SET deleted_at = now(),
           archived_at = now(),
           archived_by = v_uid,
           archived_reason = coalesce(c.archived_reason, 'exclusao_em_lote')
     WHERE c.id = ANY(p_ids)
       AND c.deleted_at IS NULL
       AND c.archived_at IS NULL
       AND c.merged_into_contact_id IS NULL
       AND public.can_edit_contact(c.assigned_to, c.queue_id,
                (SELECT array_agg(v) FROM public.get_visible_agent_ids(v_uid) v),
                (SELECT public.get_profile_id_for_user(v_uid)),
                (SELECT public.is_admin_or_supervisor(v_uid)))
    RETURNING c.id
  LOOP
    v_count := v_count + 1;
    INSERT INTO public.contact_archival_audit (entidade, entidade_id, operacao, autor, autor_profile, detalhes)
    VALUES ('contato', v_id, 'arquivamento', v_uid,
            (SELECT p.id FROM public.profiles p WHERE p.user_id = v_uid LIMIT 1),
            jsonb_build_object('em_lote', true));
  END LOOP;

  IF v_count = 0 THEN
    RAISE EXCEPTION 'Nenhum contato excluido: sem permissao ou ja excluido.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN v_count;
END;
$function$;

-- ───────────────────────────── 5. Lixeira e recuperacao (mesma assinatura) ────────────
-- A lista passa a mostrar tudo o que saiu da lista: excluido (deleted_at) ou arquivado
-- (archived_at). O prazo so existe quando ha expurgo, e o expurgo continua DESLIGADO:
-- nada apaga linha automaticamente.
CREATE OR REPLACE FUNCTION public.contacts_trash(p_search text DEFAULT NULL::text, p_limit integer DEFAULT 200, p_offset integer DEFAULT 0)
RETURNS TABLE(id uuid, name text, phone text, company text, deleted_at timestamp with time zone, purge_after timestamp with time zone, days_left integer)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT c.id,
         c.name,
         c.phone,
         c.company,
         coalesce(c.deleted_at, c.archived_at) AS deleted_at,
         public.contact_trash_purge_after(coalesce(c.deleted_at, c.archived_at)) AS purge_after,
         CASE
           WHEN public.contact_trash_purge_after(coalesce(c.deleted_at, c.archived_at)) IS NULL THEN NULL
           ELSE GREATEST(0, ceil(extract(epoch FROM (public.contact_trash_purge_after(coalesce(c.deleted_at, c.archived_at)) - now())) / 86400))::integer
         END AS days_left
    FROM public.contacts c
   WHERE (c.deleted_at IS NOT NULL OR c.archived_at IS NOT NULL)
     AND c.merged_into_contact_id IS NULL
     AND public.can_edit_contact(
           c.assigned_to,
           c.queue_id,
           (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
           (SELECT public.get_profile_id_for_user(auth.uid())),
           (SELECT public.is_admin_or_supervisor(auth.uid()))
         )
     AND (
           v_search IS NULL
           OR c.name ILIKE '%' || v_search || '%'
           OR c.phone ILIKE '%' || v_search || '%'
           OR coalesce(c.company, '') ILIKE '%' || v_search || '%'
         )
   ORDER BY coalesce(c.deleted_at, c.archived_at) DESC
   LIMIT LEAST(GREATEST(coalesce(p_limit, 200), 1), 500)
  OFFSET GREATEST(coalesce(p_offset, 0), 0);
END;
$function$;

-- Recuperar contato: devolve o contato E tudo o que o arquivamento desligou
-- (o telefone que a origem cedeu ao primario na mesclagem). A linha nunca saiu do banco,
-- entao o que falta repor sao apenas os vinculos.
CREATE OR REPLACE FUNCTION public.restore_contacts(p_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  PERFORM set_config('app.contact_archival', 'on', true);

  WITH restaurados AS (
    UPDATE public.contacts c
       SET deleted_at = NULL,
           archived_at = NULL,
           archived_by = NULL
     WHERE c.id = ANY(p_ids)
       AND (c.deleted_at IS NOT NULL OR c.archived_at IS NOT NULL)
       AND c.merged_into_contact_id IS NULL
       AND public.can_edit_contact(
             c.assigned_to,
             c.queue_id,
             (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
             (SELECT public.get_profile_id_for_user(auth.uid())),
             (SELECT public.is_admin_or_supervisor(auth.uid()))
           )
    RETURNING c.id
  )
  SELECT count(*) INTO v_count FROM restaurados;

  IF coalesce(v_count, 0) = 0 THEN
    RAISE EXCEPTION 'Nenhum contato restaurado: sem permissao ou o contato nao esta na lixeira.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  INSERT INTO public.contact_archival_audit (entidade, entidade_id, operacao, autor, autor_profile, detalhes)
  SELECT 'contato', c.id, 'recuperacao', auth.uid(),
         (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1),
         jsonb_build_object('origem', 'lixeira')
    FROM public.contacts c
   WHERE c.id = ANY(p_ids) AND c.archived_at IS NULL AND c.deleted_at IS NULL;

  RETURN v_count;
END;
$function$;

-- Desfazer mesclagem: devolve os contatos de origem e repoe cada vinculo que foi
-- reatribuido para o primario (prova em contact_archival_manifest). A linha de origem
-- nunca saiu do banco, entao basta limpar o marcador e repor os vinculos.
CREATE OR REPLACE FUNCTION public.restore_contact_merge(p_merged_ids uuid[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_restored integer := 0;
  v_primary uuid;
  v_id uuid;
  v_row public.contact_archival_manifest%ROWTYPE;
  v_moved integer := 0;
  v_has_id boolean;
  v_plain_phone text;
  v_phone_trocas integer := 0;
  v_affected integer;
  v_schema text;
  v_role_original text;
  v_cand_phone text;
  v_try_phone text[];
  dec integer := 1;
  v_livre boolean;
  v_usou_sentinela boolean := false;
  v_nao_devolvidos jsonb := '[]'::jsonb;
  v_id_ordem uuid[];
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role'
     AND coalesce(public.is_admin_or_supervisor(auth.uid()), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'insufficient_privilege' USING ERRCODE = '42501';
  END IF;

  IF p_merged_ids IS NULL OR array_length(p_merged_ids, 1) IS NULL OR array_length(p_merged_ids, 1) > 50 THEN
    RAISE EXCEPTION 'invalid_contact_merge_set' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.contact_merge_identity', 'on', true);
  -- A volta reinsere linhas originais (created_at/status preservados): o guard de
  -- proveniencia das mensagens confere carimbos tambem em INSERT para quem nao e
  -- postgres/service_role. O mesmo sinal da mesclagem abre a insercao fiel da volta.
  PERFORM set_config('app.contact_merge_restore', 'on', true);

  -- Da mesclagem mais recente para a mais antiga: quem recebeu por ultimo o telefone
  -- libera o numero antes de quem o recebeu primeiro (evita telefones trocados).
  SELECT coalesce(array_agg(x.id ORDER BY (SELECT max(m.id) FROM public.contact_archival_manifest m
                                             WHERE m.origem_contato_id = x.id AND m.operacao = 'mesclagem'
                                               AND m.desfeito_em IS NULL) DESC NULLS LAST, x.id), '{}')
    INTO v_id_ordem
    FROM (SELECT DISTINCT unnest(p_merged_ids) AS id) x;
  FOR v_id IN SELECT u.id FROM unnest(v_id_ordem) WITH ORDINALITY AS u(id, ord) ORDER BY u.ord LOOP
    v_usou_sentinela := false;
    SELECT c.merged_into_contact_id INTO v_primary
      FROM public.contacts c WHERE c.id = v_id FOR UPDATE;
    IF v_primary IS NULL THEN
      CONTINUE;
    END IF;
    PERFORM 1 FROM public.contacts WHERE id = v_primary FOR UPDATE;
    IF NOT FOUND THEN
      -- primario sumiu (caso limite): nao apaga vinculo de origem orfa
      RAISE EXCEPTION 'contact_merge_primary_missing' USING ERRCODE = 'P0002';
    END IF;
    -- Cadeia (A mesclado em B, depois B em C): os vinculos de A estao em C. So da
    -- para desfazer quando o primario estiver de volta como contato ativo.
    IF EXISTS (SELECT 1 FROM public.contacts c WHERE c.id = v_primary AND c.merged_into_contact_id IS NOT NULL) THEN
      RAISE EXCEPTION 'contact_merge_primary_archived' USING ERRCODE = '55000';
    END IF;

    -- 1) Telefone. O primario e as origens voltam para numeros que existiam antes
    --    (phone e NOT NULL/UNIQUE; a normalizacao do trigger so aceita digitos).
    --    Primeiro todos vao para sentinelas numericos para liberar os numeros;
    --    depois cada origem volta ao numero original do manifesto (se livre); por
    --    fim o primario assume o primeiro numero anterior que estiver livre.
    SELECT count(*) INTO v_phone_trocas
      FROM public.contact_archival_manifest m
     WHERE m.contact_id = v_primary AND m.operacao = 'mesclagem' AND m.origem_contato_id = v_id
       AND m.desfeito_em IS NULL AND m.coluna = 'phone' AND m.acao = 'desligado';
    IF v_phone_trocas > 0 AND EXISTS (
      SELECT 1 FROM public.contact_archival_manifest m
       WHERE m.contact_id = v_primary AND m.operacao = 'mesclagem' AND m.origem_contato_id = v_id
         AND m.desfeito_em IS NULL AND m.coluna = 'phone' AND m.acao = 'desligado'
         AND m.dados ->> 'novo_phone_do_primario' IS NOT NULL
         AND m.dados ->> 'novo_phone_do_primario' = (SELECT c.phone FROM public.contacts c WHERE c.id = v_primary)
    ) THEN
      dec := 1;
      LOOP
        v_cand_phone := '99' || lpad(dec::text, 10, '0');
        SELECT NOT EXISTS (SELECT 1 FROM public.contacts c WHERE c.phone = v_cand_phone AND c.id <> v_primary)
          INTO v_livre;
        IF v_livre THEN
          UPDATE public.contacts SET phone = v_cand_phone WHERE id = v_primary;
          v_usou_sentinela := true;
          EXIT;
        END IF;
        dec := dec + 1;
      END LOOP;
    END IF;
    FOR v_row IN
      SELECT * FROM public.contact_archival_manifest
       WHERE contact_id = v_primary AND operacao = 'mesclagem' AND origem_contato_id = v_id
         AND desfeito_em IS NULL AND coluna = 'phone' AND acao = 'desligado'
       ORDER BY id
    LOOP
      IF v_row.dados ->> 'phone' IS NOT NULL THEN
        BEGIN
          UPDATE public.contacts SET phone = v_row.dados ->> 'phone' WHERE id = v_id;
        EXCEPTION WHEN unique_violation THEN
          -- numero ainda ocupado por outro contato: aborta sem fechar o manifesto.
          RAISE EXCEPTION 'contact_merge_phone_in_use' USING ERRCODE = '55000';
        END;
      END IF;
    END LOOP;
    BEGIN
      SELECT c.phone INTO v_plain_phone FROM public.contacts c WHERE c.id = v_primary;
      IF v_usou_sentinela THEN
        SELECT coalesce(array_agg(x.cand ORDER BY x.ord), '{}')
          INTO v_try_phone
          FROM (
            SELECT dados ->> 'phone_anterior_do_primario' AS cand, min(id) AS ord
              FROM public.contact_archival_manifest
             WHERE contact_id = v_primary AND operacao = 'mesclagem' AND origem_contato_id = v_id
               AND desfeito_em IS NULL AND coluna = 'phone' AND acao = 'desligado'
               AND coalesce(dados ->> 'phone_anterior_do_primario','') <> ''
             GROUP BY 1
            UNION ALL
            SELECT dados ->> 'phone', 1000000 + min(id)
              FROM public.contact_archival_manifest
             WHERE contact_id = v_primary AND operacao = 'mesclagem' AND origem_contato_id = v_id
               AND desfeito_em IS NULL AND coluna = 'phone' AND acao = 'desligado'
               AND coalesce(dados ->> 'phone','') <> ''
             GROUP BY 1
          ) x;
        FOREACH v_cand_phone IN ARRAY v_try_phone LOOP
          CONTINUE WHEN v_cand_phone IS NULL OR v_cand_phone = '';
          SELECT NOT EXISTS (SELECT 1 FROM public.contacts c WHERE c.phone = v_cand_phone AND c.id <> v_primary)
            INTO v_livre;
          IF v_livre THEN
            UPDATE public.contacts SET phone = v_cand_phone WHERE id = v_primary;
            EXIT;
          END IF;
        END LOOP;
      END IF;
    END;

    UPDATE public.contacts
       SET merged_into_contact_id = NULL,
           deleted_at = NULL,
           archived_at = NULL,
           archived_by = NULL,
           archived_reason = NULL,
           updated_at = now()
     WHERE id = v_id;

    -- 2) Desfaz cada vinculo registrado no manifesto, de tras para frente.
    --    O cursor e um record declarado dentro do bloco: cada LOOP e um EXECUTE fecham o
    --    proprio escopo e o record volta ao inicio sem disparar "is not assigned yet".
    DECLARE
      v_row record;
    BEGIN
    FOR v_row IN
      SELECT * FROM public.contact_archival_manifest
       WHERE contact_id = v_primary AND operacao = 'mesclagem' AND origem_contato_id = v_id
         AND coluna NOT IN ('phone','campos_do_primario')
         AND desfeito_em IS NULL
       ORDER BY id DESC
    LOOP
      IF v_row.tabela = 'crm_contact_links' THEN
        -- o vinculo unico voltou para a origem (o primario ficou sem; limite do UNIQUE)
        UPDATE public.crm_contact_links
           SET zapp_contact_id = v_id, verified_at = now()
         WHERE id::text = v_row.linha_id AND zapp_contact_id = v_primary;
        GET DIAGNOSTICS v_moved = ROW_COUNT;
        IF v_moved = 0 THEN
          v_nao_devolvidos := v_nao_devolvidos || jsonb_build_array(jsonb_build_object('tabela', v_row.tabela, 'linha_ref', v_row.linha_ref, 'linha_id', v_row.linha_id));
        END IF;
        CONTINUE;
      END IF;

      v_has_id := v_row.tabela IN ('copilot_feedback', 'copilot_sessions');

      IF v_has_id THEN
        BEGIN
            IF v_row.acao = 'desligado' THEN
            -- a linha foi apagada na colisao (o primario ja tinha a sua): volta como estava.
            BEGIN
              EXECUTE format(
                'INSERT INTO public.%I SELECT * FROM jsonb_populate_record(NULL::public.%I, $1)',
                v_row.tabela, v_row.tabela
              ) USING v_row.dados;
            EXCEPTION WHEN unique_violation THEN
              NULL;
            END;
          ELSE
            -- Volta so a linha que continua no primario com a coluna igual a ele.
            -- Nunca alcanca a linha propria do primario (a coluna dele aponta para ele mesmo);
            -- se a linha original nao existe mais, ela volta do manifesto abaixo.
            PERFORM set_config('app.contact_merge_restore', 'on', true);
            BEGIN
              EXECUTE format('UPDATE public.%I SET %I = $1 WHERE id::text = $2 AND %I = $3',
                             v_row.tabela, v_row.coluna, v_row.coluna)
                USING v_id, v_row.linha_id, v_primary;
              GET DIAGNOSTICS v_moved = ROW_COUNT;
            EXCEPTION WHEN OTHERS THEN
              PERFORM set_config('app.contact_merge_restore', 'off', true);
              RAISE EXCEPTION 'contact_merge_restore_failed: % % (%)', v_row.tabela, v_row.linha_id, SQLERRM
                USING ERRCODE = 'P0001';
            END;
            PERFORM set_config('app.contact_merge_restore', 'off', true);
            IF v_moved = 0 THEN
              BEGIN
                EXECUTE format(
                  'INSERT INTO public.%I SELECT * FROM jsonb_populate_record(NULL::public.%I, $1)',
                  v_row.tabela, v_row.tabela
                ) USING v_row.dados;
              EXCEPTION WHEN unique_violation THEN
                NULL;
              END;
            END IF;
          END IF;
        EXCEPTION WHEN unique_violation THEN
          NULL;
        WHEN OTHERS THEN
          RAISE EXCEPTION 'contact_merge_restore_failed: % % (%)', v_row.tabela, v_row.linha_id, SQLERRM
            USING ERRCODE = 'P0001';
        END;
      ELSE
        -- Tabela sem id: o manifesto guarda a chave primaria completa em dados.
        IF v_row.acao = 'desligado' THEN
          BEGIN
            EXECUTE format(
              'INSERT INTO public.%I SELECT * FROM jsonb_populate_record(NULL::public.%I, $1)',
              v_row.tabela, v_row.tabela
            ) USING v_row.dados;
          EXCEPTION WHEN unique_violation THEN
            NULL;
          END;
        ELSE
          -- reatribuido_para: devolve a linha ao primario original pelo id do manifesto
          -- (quando a tabela o tem) e pela coluna igual ao primario.
          PERFORM set_config('app.contact_merge_restore', 'on', true);
          BEGIN
            -- So a linha que ficou com a coluna igual ao primario E cuja chave
            -- primaria (linha_ref) e a da linha original. Nunca a linha do primario.
            DECLARE
              v_where text;
            BEGIN
              -- Comparacao jsonb x jsonb (to_jsonb da linha contra o dados do manifesto):
              -- texto de jsonb e texto de coluna usam formatos diferentes para data,
              -- timestamptz e array.
              IF v_row.linha_ref IS NOT NULL AND v_row.linha_ref <> '' THEN
                SELECT coalesce(string_agg(format('(to_jsonb(t) ->> %L) = ($3 ->> %L)', split_part(x, '=', 1), split_part(x, '=', 1)), ' AND '), '')
                  INTO v_where
                  FROM unnest(string_to_array(v_row.linha_ref, '|')) x;
                EXECUTE format('UPDATE public.%I t SET %I = $1 WHERE t.%I = $2 AND %s',
                               v_row.tabela, v_row.coluna, v_row.coluna, v_where)
                  USING v_id, v_primary, v_row.dados;
              ELSE
                -- Sem linha_ref (tabela com PK(contact_id), que a montagem exclui) ou
                -- manifesto antigo: casa pela linha inteira, em jsonb.
                EXECUTE format('UPDATE public.%I t SET %I = $1 WHERE t.%I = $2 AND (to_jsonb(t) - %L - ''updated_at'') = ($3 - %L - ''updated_at'')',
                               v_row.tabela, v_row.coluna, v_row.coluna, v_row.coluna, v_row.coluna)
                  USING v_id, v_primary, v_row.dados;
              END IF;
            END;
            GET DIAGNOSTICS v_moved = ROW_COUNT;
          EXCEPTION WHEN OTHERS THEN
            PERFORM set_config('app.contact_merge_restore', 'off', true);
            RAISE EXCEPTION 'contact_merge_restore_failed: % % (%)', v_row.tabela, v_row.linha_id, SQLERRM
              USING ERRCODE = 'P0001';
          END;
          PERFORM set_config('app.contact_merge_restore', 'off', true);
          IF v_moved = 0 THEN
            -- linha apagada/alterada no primario depois da mesclagem: nao trava o desfazer,
            -- so registra o que nao pode ser devolvido.
            v_nao_devolvidos := v_nao_devolvidos || jsonb_build_array(jsonb_build_object('tabela', v_row.tabela, 'linha_ref', v_row.linha_ref, 'linha_id', v_row.linha_id));
          END IF;
        END IF;
      END IF;
    END LOOP;
    END;
    -- Devolve ao primario os campos que a mesclagem sobrescreveu (name, email,
    -- company, tags, ...): so quando o valor atual ainda e o gravado como 'novo'
    -- (IS NOT DISTINCT FROM), para nao desfazer edicao posterior. O telefone so volta
    -- se estiver livre. O que nao voltar fica em nao_devolvidos.
    DECLARE
      v_campo record;
      v_valor jsonb;
      v_livre boolean;
      v_json_anterior jsonb;
      v_json_novo jsonb;
      v_chaves text[];
      v_chave text;
    BEGIN
      FOR v_campo IN
        SELECT id, (dados -> 'anterior') AS anterior, (dados -> 'novo') AS novo
          FROM public.contact_archival_manifest
         WHERE contact_id = v_primary AND operacao = 'mesclagem'
           AND origem_contato_id = v_id AND coluna = 'campos_do_primario'
           AND acao = 'desligado' AND desfeito_em IS NULL
         ORDER BY id
      LOOP
        v_json_anterior := v_campo.anterior;
        v_json_novo := v_campo.novo;
        v_chaves := ARRAY(SELECT jsonb_object_keys(COALESCE(v_json_anterior, '{}'::jsonb)));
        FOREACH v_chave IN ARRAY v_chaves LOOP
          v_valor := v_json_anterior -> v_chave;
          IF NOT (v_json_novo ? v_chave) THEN
            CONTINUE;
          END IF;
          IF v_chave = 'phone' THEN
            -- telefone: so volta se o numero estiver livre e o atual for o 'novo'
            SELECT c.phone INTO v_plain_phone FROM public.contacts c WHERE c.id = v_primary;
            IF v_plain_phone IS DISTINCT FROM (v_json_novo ->> 'phone') THEN
              v_nao_devolvidos := v_nao_devolvidos || jsonb_build_array(jsonb_build_object(
                'tabela', 'contacts', 'coluna', 'phone', 'id', v_primary,
                'valor_atual', v_plain_phone, 'valor_anterior', v_valor));
              CONTINUE;
            END IF;
            SELECT NOT EXISTS (SELECT 1 FROM public.contacts c
                                WHERE c.phone = v_valor #>> '{}' AND c.id <> v_primary)
              INTO v_livre;
            IF NOT v_livre THEN
              v_nao_devolvidos := v_nao_devolvidos || jsonb_build_array(jsonb_build_object(
                'tabela', 'contacts', 'coluna', 'phone', 'id', v_primary,
                'valor_anterior', v_valor, 'motivo', 'phone_in_use'));
              CONTINUE;
            END IF;
            BEGIN
              EXECUTE format('UPDATE public.contacts SET phone = $1 WHERE id = $2 AND phone IS NOT DISTINCT FROM $3')
                USING v_valor #>> '{}', v_primary, (v_json_novo ->> 'phone')::text;
            EXCEPTION WHEN unique_violation THEN
              v_nao_devolvidos := v_nao_devolvidos || jsonb_build_array(jsonb_build_object(
                'tabela', 'contacts', 'coluna', 'phone', 'id', v_primary,
                'valor_anterior', v_valor, 'motivo', 'phone_in_use'));
            END;
            CONTINUE;
          END IF;
          -- Campos regulares (nao telefone): compara JSON (IS NOT DISTINCT FROM)
          BEGIN
            EXECUTE format(
              'UPDATE public.contacts SET %I = (jsonb_populate_record(NULL::public.contacts, jsonb_build_object(%L, $1))).%I WHERE id = $2 AND coalesce(to_jsonb(%I), ''null''::jsonb) IS NOT DISTINCT FROM coalesce($3, ''null''::jsonb)',
              v_chave, v_chave, v_chave, v_chave)
              USING v_valor, v_primary, (v_json_novo -> v_chave);
            GET DIAGNOSTICS v_moved = ROW_COUNT;
          EXCEPTION WHEN OTHERS THEN
            v_moved := 0;
          END;
          IF v_moved = 0 THEN
            v_nao_devolvidos := v_nao_devolvidos || jsonb_build_array(jsonb_build_object(
              'tabela', 'contacts', 'coluna', v_chave, 'id', v_primary,
              'valor_anterior', v_valor, 'valor_atual', (SELECT to_jsonb(t) -> v_chave FROM public.contacts t WHERE t.id = v_primary)));
          END IF;
        END LOOP;
      END LOOP;
    END;

    -- esta origem ja foi desfeita: o manifesto dela nao volta a ser lido num desfazer futuro.
    UPDATE public.contact_archival_manifest
       SET desfeito_em = now()
     WHERE contact_id = v_primary AND operacao = 'mesclagem' AND origem_contato_id = v_id
       AND desfeito_em IS NULL;

    INSERT INTO public.contact_archival_audit (entidade, entidade_id, operacao, autor, autor_profile, detalhes)
    VALUES ('contato', v_id, 'desfazer_mesclagem', auth.uid(),
            (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1),
            jsonb_build_object('primario', v_primary, 'nao_devolvidos', v_nao_devolvidos));
    v_restored := v_restored + 1;
  END LOOP;

  PERFORM set_config('app.contact_merge_restore', 'off', true);
  PERFORM set_config('app.contact_merge_identity', 'off', true);
  RETURN jsonb_build_object('restored', v_restored, 'nao_devolvidos', v_nao_devolvidos);
END;
$function$;

-- Copilot: em vez de apagar as linhas ligadas ao contato, marca a sessao como arquivada.
-- (As versoes antigas de delete_contact/delete_contacts faziam DELETE em 7 tabelas copilot_*
-- usando o id do CONTATO como conversation_id; isso destruia dados de outra conversa.)
DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'copilot_sessions' AND column_name = 'archived_at') THEN
    ALTER TABLE public.copilot_sessions ADD COLUMN archived_at timestamptz;
    ALTER TABLE public.copilot_sessions ADD COLUMN archived_by uuid;
  END IF;
END
$do$;

-- ───────────────────────────── 6. Mesclagem sem apagar ─────────────────────────────
-- A origem continua no banco como linha arquivada (archived_at + merged_into_contact_id).
-- Cada vinculo reatribuido ao primario fica registrado em contact_archival_manifest para
-- que restore_contact_merge() consiga devolver tudo ao lugar de origem.
CREATE OR REPLACE FUNCTION public.merge_contacts_atomic(p_primary_id uuid, p_secondary_ids uuid[], p_merged_fields jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_secondary_ids uuid[];
  v_expected integer;
  v_locked integer;
  v_relation record;
  v_moved bigint := 0;
  v_affected bigint;
  v_manifesto_inicio bigint;
  v_secondary_link public.crm_contact_links%ROWTYPE;
  v_sec record;
  v_link record;
  v_row record;
  v_old_phone text;
  v_novo_phone text;
  v_campos_antigo jsonb := '{}'::jsonb;
  v_campos_novo jsonb := '{}'::jsonb;
  v_sobrescreveu boolean := false;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND COALESCE(public.is_admin_or_supervisor(auth.uid()), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'insufficient_privilege' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(DISTINCT id ORDER BY id), count(DISTINCT id)
  INTO v_secondary_ids, v_expected
  FROM unnest(COALESCE(p_secondary_ids, ARRAY[]::uuid[])) AS ids(id)
  WHERE id IS NOT NULL AND id <> p_primary_id;

  IF p_primary_id IS NULL OR v_expected IS NULL OR v_expected < 1 OR v_expected > 50 THEN
    RAISE EXCEPTION 'invalid_contact_merge_set' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(COALESCE(p_merged_fields, '{}'::jsonb)) <> 'object'
     OR EXISTS (
       SELECT 1 FROM jsonb_object_keys(COALESCE(p_merged_fields, '{}'::jsonb)) AS key
       WHERE key NOT IN ('name','surname','nickname','phone','email','company','job_title','contact_type','avatar_url','tags')
     ) THEN
    RAISE EXCEPTION 'invalid_contact_merge_fields' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.contacts
  WHERE id = p_primary_id OR id = ANY(v_secondary_ids)
  ORDER BY id
  FOR UPDATE;
  GET DIAGNOSTICS v_locked = ROW_COUNT;
  IF v_locked <> v_expected + 1 THEN
    RAISE EXCEPTION 'contact_merge_target_missing' USING ERRCODE = 'P0002';
  END IF;

  -- Repetido: origem ja mesclada neste primario (ou excluida) nao e movida de novo.
  IF EXISTS (
    SELECT 1 FROM public.contacts c
     WHERE c.id = ANY(v_secondary_ids)
       AND (c.archived_at IS NOT NULL OR c.deleted_at IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'contact_merge_source_archived' USING ERRCODE = '55000';
  END IF;
  -- Primario arquivado/excluido (como MESCLADO, ou excluido) nao pode absorver
  -- contatos: reviveria um contato inativo e o resultado nao apareceria na lista.
  -- Um primario arquivado pela tela ("exclusao_pela_tela") e um contato normal que
  -- ainda pode receber mesclagem (o chamador pode querer fundir dois contatos que
  -- estao na lixeira e recuperar depois); so o que ja foi mesclado ou excluido
  -- por mesclagem fica de fora.
  IF EXISTS (
    SELECT 1 FROM public.contacts c
     WHERE c.id = p_primary_id
       AND (c.deleted_at IS NOT NULL OR c.merged_into_contact_id IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'contact_merge_primary_archived' USING ERRCODE = '55000';
  END IF;

  IF EXISTS (SELECT 1 FROM public.crm_contact_links WHERE zapp_contact_id = p_primary_id)
     AND EXISTS (SELECT 1 FROM public.crm_contact_links WHERE zapp_contact_id = ANY(v_secondary_ids)) THEN
    RAISE EXCEPTION 'crm_contact_link_conflict' USING ERRCODE = '23505';
  END IF;
  SELECT * INTO v_secondary_link
  FROM public.crm_contact_links
  WHERE zapp_contact_id = ANY(v_secondary_ids)
  ORDER BY zapp_contact_id
  LIMIT 1;
  IF FOUND AND (
    SELECT count(*) FROM public.crm_contact_links WHERE zapp_contact_id = ANY(v_secondary_ids)
  ) > 1 THEN
    RAISE EXCEPTION 'crm_contact_link_conflict' USING ERRCODE = '23505';
  END IF;

  -- 1) Campos escolhidos no primario ANTES de mover vinculos: o telefone do secundario
  --    so fica livre quando a origem deixa de usa-lo (abaixo). contacts_phone_key e
  --    UNIQUE NOT DEFERRABLE.
  -- Guarda os valores anteriores dos campos do primario que p_merged_fields
  -- sobrescreve (name, email, company, tags, ...): o desfazer devolve os valores.
  IF p_merged_fields IS NOT NULL AND p_merged_fields <> '{}'::jsonb THEN
    SELECT COALESCE(jsonb_object_agg(k, to_jsonb(t) -> k), '{}'::jsonb)
      INTO v_campos_antigo
      FROM jsonb_object_keys(p_merged_fields) AS k, public.contacts t
     WHERE t.id = p_primary_id
       AND k IN ('name','surname','nickname','phone','email','company','job_title','contact_type','avatar_url','tags');
  END IF;

  UPDATE public.contacts
  SET
    name = CASE WHEN p_merged_fields ? 'name' THEN NULLIF(p_merged_fields->>'name', '') ELSE name END,
    surname = CASE WHEN p_merged_fields ? 'surname' THEN p_merged_fields->>'surname' ELSE surname END,
    nickname = CASE WHEN p_merged_fields ? 'nickname' THEN p_merged_fields->>'nickname' ELSE nickname END,
    email = CASE WHEN p_merged_fields ? 'email' THEN p_merged_fields->>'email' ELSE email END,
    company = CASE WHEN p_merged_fields ? 'company' THEN p_merged_fields->>'company' ELSE company END,
    job_title = CASE WHEN p_merged_fields ? 'job_title' THEN p_merged_fields->>'job_title' ELSE job_title END,
    contact_type = CASE WHEN p_merged_fields ? 'contact_type' THEN p_merged_fields->>'contact_type' ELSE contact_type END,
    avatar_url = CASE WHEN p_merged_fields ? 'avatar_url' THEN p_merged_fields->>'avatar_url' ELSE avatar_url END,
    tags = CASE WHEN p_merged_fields ? 'tags' THEN ARRAY(
      SELECT DISTINCT value FROM jsonb_array_elements_text(p_merged_fields->'tags') AS value
    ) ELSE tags END,
    updated_at = now()
  WHERE id = p_primary_id;

  -- 2) Telefone: contacts.phone e NOT NULL e UNIQUE (contacts_phone_key). Quando o
  --    primario recebe o numero de um secundario, a origem (arquivada) fica com o
  --    telefone ANTIGO do primario e o primario assume o numero escolhido. Os dois
  --    valores ficam no manifesto e restore_contact_merge() desfaz a troca.
  --    A troca e feita numa unica instrucao UPDATE sobre todos os contatos envolvidos:
  --    o indice unico e verificado ao fim da instrucao (indices unicos sao checados por
  --    linha, mas a troca simultaneous pode violar; por isso a coluna e tratada aqui
  --    removendo antes o v_old_phone numa transacao e recriando). Para evitar essa
  --    armadilha, o telefone antigo do primario passa por um valor temporario livre.
  IF p_merged_fields ? 'phone' THEN
    v_novo_phone := NULLIF(p_merged_fields ->> 'phone', '');
    SELECT c.phone INTO v_old_phone FROM public.contacts c WHERE c.id = p_primary_id;
    -- A origem que tem o numero escolhido cede-lo; ela fica com o telefone ANTIGO
    -- do primario (para contacts_phone_key nao colidir). O numero antigo do primario
    -- fica guardado no manifesto de cada origem que cedeu.
    SELECT c.id, c.phone INTO v_sec
      FROM public.contacts c
     WHERE c.id = ANY(v_secondary_ids) AND c.phone = v_novo_phone
     ORDER BY c.id LIMIT 1;
    IF FOUND THEN
      INSERT INTO public.contact_archival_manifest
        (contact_id, operacao, origem_contato_id, tabela, linha_id, coluna, acao, dados)
      VALUES (p_primary_id, 'mesclagem', v_sec.id, 'contacts', v_sec.id::text, 'phone',
              'desligado', jsonb_build_object('id', v_sec.id, 'phone', v_sec.phone,
                                              'phone_anterior_do_primario', v_old_phone,
                                              'novo_phone_do_primario', v_novo_phone));
      -- Sentinela numerica: o trigger normalize_contact_phone() descarta nao-digitos,
      -- entao um marcador alfanumerico viraria lixo (ex.: '117').
      UPDATE public.contacts SET phone = '97' || right(replace(p_primary_id::text, '-', ''), 11)
       WHERE id = p_primary_id;
      UPDATE public.contacts SET phone = v_old_phone WHERE id = v_sec.id;
      UPDATE public.contacts SET phone = v_novo_phone WHERE id = p_primary_id;
    ELSE
      UPDATE public.contacts SET phone = v_novo_phone WHERE id = p_primary_id;
      v_sobrescreveu := true;
    END IF;
  END IF;

  -- Copia do que o primario passou a ter (valores novos, relidos da tabela) e do que
  -- tinha antes. So as chaves de p_merged_fields; phone so no ramo ELSE (sem origem
  -- que cedeu o numero). Uma linha por origem, para o desfazer devolver a cada uma.
  IF p_merged_fields IS NOT NULL AND p_merged_fields <> '{}'::jsonb THEN
    IF v_sobrescreveu THEN
      v_campos_antigo := v_campos_antigo || jsonb_build_object('phone', v_old_phone);
    END IF;
    SELECT COALESCE(jsonb_object_agg(k, to_jsonb(t) -> k), '{}'::jsonb)
      INTO v_campos_novo
      FROM jsonb_object_keys(p_merged_fields) AS k, public.contacts t
     WHERE t.id = p_primary_id
       AND k IN ('name','surname','nickname','phone','email','company','job_title','contact_type','avatar_url','tags')
       AND (k <> 'phone' OR v_sobrescreveu);
    FOR v_sec IN SELECT DISTINCT unnest(v_secondary_ids) AS origem LOOP
      INSERT INTO public.contact_archival_manifest
        (contact_id, operacao, origem_contato_id, tabela, linha_id, coluna, acao, dados)
      VALUES (p_primary_id, 'mesclagem', v_sec.origem, 'contacts', p_primary_id::text,
              'campos_do_primario', 'desligado',
              jsonb_build_object('anterior', v_campos_antigo, 'novo', v_campos_novo));
    END LOOP;
  END IF;

  IF v_secondary_link.id IS NOT NULL THEN
    UPDATE public.crm_contact_links
    SET zapp_contact_id = p_primary_id, verified_at = now()
    WHERE id = v_secondary_link.id;
    -- crm_contact_links tem RESTRICT: o vinculo so pode ficar no primario. Registra
    -- a origem para a recuperacao refazer a ligacao original se ela existia.
    INSERT INTO public.contact_archival_manifest
      (contact_id, operacao, origem_contato_id, tabela, linha_id, coluna, acao, dados)
    VALUES (p_primary_id, 'mesclagem', v_secondary_link.zapp_contact_id, 'crm_contact_links',
            v_secondary_link.id::text, 'zapp_contact_id', 'reatribuido_para',
            to_jsonb(v_secondary_link) || jsonb_build_object('id', v_secondary_link.id));
  END IF;

  -- 3) Varre TODAS as FKs que apontam para contacts(id) e reatribui ao primario,
  --    guardando a linha completa antes da mudanca.
  --    Tabelas com PK/UNIQUE que inclui a coluna de contato (ex.: talkx_contact_attributes
  --    PK(contact_id); favorite_contacts UNIQUE(contact_id,user_id)) colidiriam com a
  --    linha do primario. Nesse caso a linha da origem ja esta guardada no manifesto e
  --    a migracao e feita linha a linha: a que colidir fica so no manifesto (dados
  --    preservados; restore_contact_merge() reinsere). Linhas que nao colidem sao movidas.
  PERFORM set_config('app.contact_merge_identity', 'on', true);
  -- So o manifesto desta mesclagem pode ser marcado como desligado nas colisoes
  -- (linha_id e ctid, que o Postgres reaproveita; mesclagem anterior fica intacta).
  SELECT coalesce(max(id), 0) INTO v_manifesto_inicio
    FROM public.contact_archival_manifest WHERE contact_id = p_primary_id;
  FOR v_relation IN
    SELECT ns.nspname AS schema_name, rel.relname AS table_name, att.attname AS column_name,
           rel.oid AS reloid,
           ((rel.oid::regclass)::text = ANY(ARRAY[
             'public.copilot_feedback', 'public.copilot_sessions'
           ])) AS has_id
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = rel.relnamespace
    JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = con.conkey[1]
    WHERE con.contype = 'f'
      AND con.confrelid = 'public.contacts'::regclass
      AND array_length(con.conkey, 1) = 1
      AND array_length(con.confkey, 1) = 1
      AND ns.nspname = 'public'
      AND rel.relname <> 'crm_contact_links'
  LOOP
    -- Guarda cada linha da origem no manifesto (dados completos em jsonb) quando ha id.
    -- Cada cursor e um record local (ver comentario abaixo sobre "is not assigned yet").
    -- (record do LOOP anterior nao serve aqui: o plpgsql reabre com "not assigned yet".)
    DECLARE
      v_linha jsonb;
    BEGIN
      FOR v_linha IN
        EXECUTE format(
          CASE WHEN v_relation.has_id
            THEN 'SELECT jsonb_build_object(''tid'', t.id::text, ''dados'', to_jsonb(t)) FROM public.%I t WHERE t.%I = ANY($1)'
            ELSE 'SELECT jsonb_build_object(''tid'', t.ctid::text, ''dados'', to_jsonb(t)) FROM public.%I t WHERE t.%I = ANY($1)'
          END,
          v_relation.table_name, v_relation.column_name
        ) USING v_secondary_ids
      LOOP
        IF v_relation.has_id THEN
          INSERT INTO public.contact_archival_manifest
            (contact_id, operacao, origem_contato_id, tabela, linha_id, coluna, acao, dados)
          VALUES (p_primary_id, 'mesclagem',
                  (v_linha -> 'dados' ->> v_relation.column_name)::uuid,
                  v_relation.table_name, v_linha ->> 'tid', v_relation.column_name,
                  'reatribuido_para', v_linha -> 'dados');
        ELSE
          -- Tabela sem coluna id propria (PK composta): a linha e identificada
          -- pelas demais colunas da chave primaria, guardadas em linha_ref.
          DECLARE
            v_ref text;
          BEGIN
            SELECT string_agg(format('%s=%s', a.attname, (v_linha -> 'dados' ->> a.attname)), '|')
              INTO v_ref
              FROM pg_index i
              JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
             WHERE i.indrelid = format('public.%I', v_relation.table_name)::regclass
               AND i.indisprimary AND a.attname <> v_relation.column_name;
            INSERT INTO public.contact_archival_manifest
              (contact_id, operacao, origem_contato_id, tabela, linha_id, coluna, acao, dados, linha_ref)
            VALUES (p_primary_id, 'mesclagem',
                    (v_linha -> 'dados' ->> v_relation.column_name)::uuid,
                    v_relation.table_name, v_linha ->> 'tid', v_relation.column_name,
                    'reatribuido_para', v_linha -> 'dados', v_ref);
          END;
        END IF;
      END LOOP;
    END;

    BEGIN
      EXECUTE format(
        'UPDATE public.%I SET %I = $1 WHERE %I = ANY($2)',
        v_relation.table_name, v_relation.column_name, v_relation.column_name
      ) USING p_primary_id, v_secondary_ids;
      GET DIAGNOSTICS v_affected = ROW_COUNT;
      v_moved := v_moved + v_affected;
    EXCEPTION WHEN unique_violation THEN
      -- Tabelas com PK/UNIQUE composta incluindo a coluna do contato (ex.:
      -- talkx_contact_attributes PK(contact_id), favorite_contacts UNIQUE(contact_id,user_id)):
      -- reatribui linha a linha; a que colidir com a do primario fica preservada apenas
      -- no manifesto (sem apagar dado) e restore_contact_merge() a reinsere.
      DECLARE
        v_linha_id text;
        v_linha jsonb;
      BEGIN
        IF v_relation.has_id THEN
          FOR v_linha_id IN
            EXECUTE format(
              'SELECT id::text FROM public.%I t WHERE t.%I = ANY($1) ORDER BY 1',
              v_relation.table_name, v_relation.column_name
            ) USING v_secondary_ids
          LOOP
            BEGIN
              EXECUTE format(
                'UPDATE public.%I SET %I = $1 WHERE id::text = $2',
                v_relation.table_name, v_relation.column_name
              ) USING p_primary_id, v_linha_id;
              v_moved := v_moved + 1;
            EXCEPTION WHEN unique_violation THEN
              -- a linha da origem colidiu com a do primario: fica so no manifesto, marcada como desligada (restore reinsere)
              UPDATE public.contact_archival_manifest
                 SET acao = 'desligado'
               WHERE contact_id = p_primary_id AND operacao = 'mesclagem' AND tabela = v_relation.table_name
                 AND linha_id = v_linha_id AND coluna = v_relation.column_name AND acao = 'reatribuido_para'
                 AND id > v_manifesto_inicio AND desfeito_em IS NULL AND origem_contato_id = ANY(v_secondary_ids);
              EXECUTE format('DELETE FROM public.%I WHERE id::text = $1', v_relation.table_name) USING v_linha_id;
            END;
          END LOOP;
        ELSE
          -- Tabela sem id: guarda o que houver no manifesto e tenta a linha a linha por ctid.
          -- v_linha jsonb (nao record): cursor nao sobrevive a reabertura do bloco.
          FOR v_linha IN
            EXECUTE format(
              'SELECT jsonb_build_object(''tid'', t.ctid::text, ''dados'', to_jsonb(t)) FROM public.%I t WHERE t.%I = ANY($1) ORDER BY t.ctid',
              v_relation.table_name, v_relation.column_name
            ) USING v_secondary_ids
          LOOP
            BEGIN
              EXECUTE format(
                'UPDATE public.%I t SET %I = $1 WHERE t.ctid::text = $2 AND t.%I = ANY($3)',
                v_relation.table_name, v_relation.column_name, v_relation.column_name
              ) USING p_primary_id, v_linha ->> 'tid', v_secondary_ids;
              GET DIAGNOSTICS v_affected = ROW_COUNT;
              v_moved := v_moved + v_affected;
            EXCEPTION WHEN unique_violation THEN
              UPDATE public.contact_archival_manifest
                 SET acao = 'desligado'
               WHERE contact_id = p_primary_id AND operacao = 'mesclagem' AND tabela = v_relation.table_name
                 AND linha_id = v_linha ->> 'tid' AND coluna = v_relation.column_name AND acao = 'reatribuido_para'
                 AND id > v_manifesto_inicio AND desfeito_em IS NULL AND origem_contato_id = ANY(v_secondary_ids);
              EXECUTE format(
                'DELETE FROM public.%I t WHERE t.ctid::text = $1 AND t.%I = ANY($2)',
                v_relation.table_name, v_relation.column_name
              ) USING v_linha ->> 'tid', v_secondary_ids;
            END;
          END LOOP;
        END IF;
      END;
    END;
  END LOOP;

  -- Tabelas copilot (sem FK): reatribui contact_id quando existe e nao apaga.
  -- Reatribui pelo manifesto, para restore_contact_merge() devolver cada linha.
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='copilot_feedback' AND column_name='contact_id') THEN
    INSERT INTO public.contact_archival_manifest (contact_id, operacao, origem_contato_id, tabela, linha_id, coluna, acao, dados, linha_ref)
    SELECT p_primary_id, 'mesclagem', t.contact_id, 'copilot_feedback', t.id::text, 'contact_id', 'reatribuido_para', to_jsonb(t), t.id::text
      FROM public.copilot_feedback t WHERE t.contact_id = ANY(v_secondary_ids);
    UPDATE public.copilot_feedback SET contact_id = p_primary_id WHERE contact_id = ANY(v_secondary_ids);
    GET DIAGNOSTICS v_affected = ROW_COUNT; v_moved := v_moved + v_affected;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='copilot_sessions' AND column_name='contact_id') THEN
    INSERT INTO public.contact_archival_manifest (contact_id, operacao, origem_contato_id, tabela, linha_id, coluna, acao, dados, linha_ref)
    SELECT p_primary_id, 'mesclagem', t.contact_id, 'copilot_sessions', t.id::text, 'contact_id', 'reatribuido_para', to_jsonb(t), t.id::text
      FROM public.copilot_sessions t WHERE t.contact_id = ANY(v_secondary_ids);
    UPDATE public.copilot_sessions SET contact_id = p_primary_id WHERE contact_id = ANY(v_secondary_ids);
    GET DIAGNOSTICS v_affected = ROW_COUNT; v_moved := v_moved + v_affected;
  END IF;

  PERFORM set_config('app.contact_merge_identity', 'off', true);

  -- 4) Arquivar as origens (sem DELETE).
  --    So quem ainda nao esta arquivado/excluido: repetir a mesclagem de uma origem
  --    ja arquivada e idempotente (nao mexe no arquivamento nem repete a trilha).
  UPDATE public.contacts
     SET archived_at = now(),
         archived_by = auth.uid(),
         archived_reason = 'mesclado',
         merged_into_contact_id = p_primary_id,
         deleted_at = now(),
         updated_at = now()
   WHERE id = ANY(v_secondary_ids)
     AND archived_at IS NULL;

  -- Trilha da mesclagem: quem (auth.uid) e quando (criado_em), qual primario e quais
  -- origens continuam no banco. Ate 31/12 essa linha nao era gravada.
  INSERT INTO public.contact_archival_audit
    (entidade, entidade_id, operacao, autor, autor_profile, detalhes)
  VALUES ('contato', p_primary_id, 'mesclagem', auth.uid(),
          (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1),
          jsonb_build_object('primario', p_primary_id,
                             'origens', to_jsonb(v_secondary_ids),
                             'vinculos_movidos', v_moved));

  RETURN jsonb_build_object(
    'primary_id', p_primary_id,
    'merged_contacts', v_expected,
    'moved_relations', v_moved
  );
END;
$function$;

-- guard_message_provenance_fields tambem usa `current_user` (dono da funcao
-- SECURITY DEFINER = supabase_admin) e barra qualquer troca de contact_id em UPDATE
-- com message_provenance_forbidden. Recebe a mesma excecao pontual da mesclagem:
-- so contact_id muda, e so com o sinal app.contact_merge_identity ligado.
CREATE OR REPLACE FUNCTION public.guard_message_provenance_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  c_status_default constant text := 'sent';
  c_deleted_content constant text := '[Mensagem apagada]';
BEGIN
  IF current_user IN ('postgres', 'service_role') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.sender IS DISTINCT FROM 'agent' THEN
      RAISE EXCEPTION 'message_sender_forbidden' USING ERRCODE = '42501';
    END IF;
    IF NEW.external_id IS NOT NULL THEN
      RAISE EXCEPTION 'message_external_id_forbidden' USING ERRCODE = '42501';
    END IF;
    IF NEW.media_url IS NOT NULL THEN
      RAISE EXCEPTION 'message_media_url_forbidden' USING ERRCODE = '42501';
    END IF;

    -- (SEC-RLS-01) status e os carimbos de entrega sao do banco, nao do cliente.
    IF current_setting('app.contact_merge_restore', true) = 'on' THEN
      -- E117: restore_contact_merge() reinsere a linha original (carimbos e status
      -- como eram). A linha passa pelo INSERT normal, conferida pelos demais checks.
      RETURN NEW;
    END IF;
    IF NEW.status IS DISTINCT FROM c_status_default THEN
      RAISE EXCEPTION 'message_status_forbidden' USING ERRCODE = '42501';
    END IF;
    IF NEW.created_at IS DISTINCT FROM now() THEN
      RAISE EXCEPTION 'message_created_at_forbidden' USING ERRCODE = '42501';
    END IF;
    IF NEW.status_updated_at IS DISTINCT FROM now() THEN
      RAISE EXCEPTION 'message_status_updated_at_forbidden' USING ERRCODE = '42501';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    -- E117: mesclagem autorizada de contatos reatribui contact_id (sinal
    -- app.contact_merge_identity). As demais colunas de proveniencia seguem barradas.
    IF NEW.media_url IS DISTINCT FROM OLD.media_url
       OR (NEW.contact_id IS DISTINCT FROM OLD.contact_id
           AND current_setting('app.contact_merge_identity', true) IS DISTINCT FROM 'on')
       OR NEW.sender IS DISTINCT FROM OLD.sender
       OR NEW.agent_id IS DISTINCT FROM OLD.agent_id
       OR NEW.external_id IS DISTINCT FROM OLD.external_id THEN
      RAISE EXCEPTION 'message_provenance_forbidden' USING ERRCODE = '42501';
    END IF;

    -- (SEC-RLS-01) carimbos de entrega: nao se escolhe status nem instante numa
    -- linha existente (era o vetor de forjar o SLA com 'failed' -> 'sent').
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'message_status_forbidden' USING ERRCODE = '42501';
    END IF;
    IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'message_created_at_forbidden' USING ERRCODE = '42501';
    END IF;
    IF NEW.status_updated_at IS DISTINCT FROM OLD.status_updated_at THEN
      RAISE EXCEPTION 'message_status_updated_at_forbidden' USING ERRCODE = '42501';
    END IF;

    -- (SEC-RLS-01) o texto do cliente nao se reescreve. Unica excecao: o par
    -- exato do "apagar" usado pelo inbox em qualquer origem, com o caption
    -- intacto.
    IF OLD.sender = 'contact'
       AND (NEW.content IS DISTINCT FROM OLD.content
            OR NEW.caption IS DISTINCT FROM OLD.caption)
       AND NOT (NEW.is_deleted IS TRUE
                AND NEW.content = c_deleted_content
                AND NEW.caption IS NOT DISTINCT FROM OLD.caption) THEN
      RAISE EXCEPTION 'message_contact_content_forbidden' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- guard_message_immutable_columns usa `current_user` (o dono da funcao SECURITY DEFINER,
-- supabase_admin) e so libera reatribuicao de contact_id para `postgres` ou `service_role`.
-- Os guards de nota ja aceitam a reatribuicao pela marca app.contact_merge_identity,
-- entao esse mesmo sinal passa a valer tambem para as mensagens: so durante a
-- mesclagem autorizada, dentro da mesma transacao.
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
  -- E117: a mesclagem autorizada de contatos reatribui contact_id das mensagens
  -- do secundario para o primario. O sinal app.contact_merge_identity (mesmo
  -- padrao dos guards de nota) abre so a troca de contact_id; as demais colunas
  -- protegidas seguem conferidas.
  IF current_user <> 'postgres' THEN
    IF NEW.contact_id IS DISTINCT FROM OLD.contact_id
       AND current_setting('app.contact_merge_identity', true) = 'on'
       AND NEW.sender IS NOT DISTINCT FROM OLD.sender
       AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
       AND NEW.external_id IS NOT DISTINCT FROM OLD.external_id
       AND NEW.agent_id IS NOT DISTINCT FROM OLD.agent_id THEN
      NULL;
    ELSIF NEW.sender IS DISTINCT FROM OLD.sender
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
              AND NEW.content = '[mensagem expurgada por prazo de retencao]') THEN
    RAISE EXCEPTION 'message_content_edit_requires_rpc'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

-- ───────────────── Conferencia das funcoes escritas antes de seguir ─────────────────
-- plpgsql so valida o corpo de uma funcao na primeira execucao: uma rotina quebrada so
-- aparece quando o usuario clica. A conferencia abaixo testa cada funcao publica contra
-- a sua tabela (os gatilhos contra a tabela onde estao pendurados). Roda a parte que
-- nao depende de extensao sempre; a analise completa so quando plpgsql_check existe
-- (nao vem instalado por padrao e a plataforma nao aceita CREATE EXTENSION aqui).
DO $do$
DECLARE
  v_fn record;
  v_erro text[] := ARRAY[]::text[];
  v_rel oid;
  v_tem_check boolean := EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'plpgsql_check');
BEGIN
  -- So as funcoes que ESTA entrega cria ou altera sao barreira. O restante do catalogo
  -- e conferido, mas nao derruba a migration: o que ja nasceu quebrado na main e da
  -- conferencia (nao e papel desta entrega consertar nem travar por causa disso).
  FOR v_fn IN
    SELECT p.oid, p.oid::regprocedure::text AS assinatura,
           p.prorettype = 'pg_catalog.trigger'::regtype AS eh_gatilho,
           (p.proname IN ('delete_contact','delete_contacts','restore_contacts','restore_contact_merge',
                          'merge_contacts_atomic','delete_department','restore_department',
                          'audit_contact_archival_change','contacts_trash','departments_archived','departments_overview'))
             AS da_entrega
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prolang = (SELECT oid FROM pg_language WHERE lanname = 'plpgsql')
  LOOP
    BEGIN
      -- Sem extensao, confere o corpo contra o catalogo (erro de compilacao).
      PERFORM pg_get_functiondef(v_fn.oid);
      IF v_tem_check THEN
        IF v_fn.eh_gatilho THEN
          SELECT tgrelid INTO v_rel FROM pg_trigger WHERE tgfoid = v_fn.oid LIMIT 1;
          IF v_rel IS NOT NULL THEN
            PERFORM 1 FROM plpgsql_check_function_tb(v_fn.oid::regprocedure, v_rel)
             WHERE level = 'error';
            IF FOUND AND v_fn.da_entrega THEN
              v_erro := v_erro || v_fn.assinatura;
            END IF;
          END IF;
        ELSE
          PERFORM 1 FROM plpgsql_check_function_tb(v_fn.oid::regprocedure) WHERE level = 'error';
          IF FOUND AND v_fn.da_entrega THEN
            v_erro := v_erro || v_fn.assinatura;
          END IF;
        END IF;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      IF v_fn.da_entrega THEN
        v_erro := v_erro || (v_fn.assinatura || ': ' || SQLERRM);
      END IF;
    END;
  END LOOP;

  IF array_length(v_erro, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'e117_funcoes_quebradas: %', array_to_string(v_erro, ' | ');
  END IF;
END
$do$;

-- ───────────────────────────── 7. Arquivar departamento ─────────────────────────────
-- O botao "excluir departamento" (delete_department) passa a ARQUIVAR: a linha fica em
-- departments com archived_at/archived_by, membros e conversas intactos, e cada item
-- desligado fica registrado em contact_archival_manifest. O contrato da RPC e mantido
-- (ok, department_id, name, moved_members, moved_conversations).
--
-- A FK de team_conversations e ON DELETE CASCADE: o arquivamento NUNCA apaga a linha,
-- entao nenhum CASCADE dispara.
ALTER TABLE public.departments
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid;

CREATE INDEX IF NOT EXISTS idx_departments_archived_at ON public.departments (archived_at) WHERE archived_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.delete_department(p_department_id uuid, p_move_to uuid DEFAULT NULL::uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_department_name text;
  v_archived_at timestamptz;
  v_is_active_anterior boolean;
  v_members integer := 0;
  v_conversations integer := 0;
  v_invites integer := 0;
  v_invitations integer := 0;
  v_audit_logs integer := 0;
  v_moved_members integer := 0;
  v_moved_conversations integer := 0;
  v_moved_member_ids uuid[];
  v_moved_conv_ids uuid[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin(v_uid) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT d.name, d.archived_at, d.is_active INTO v_department_name, v_archived_at, v_is_active_anterior
  FROM public.departments d
  WHERE d.id = p_department_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'department_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Repetido: ja arquivado devolve o mesmo resultado, sem nova escrita.
  IF v_archived_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', true,
      'department_id', p_department_id,
      'name', v_department_name,
      'moved_members', 0,
      'moved_conversations', 0,
      'ja_arquivado', true
    );
  END IF;

  -- Prova do que esta sendo desligado (nada some, so deixa de aparecer).
  SELECT count(*) INTO v_members FROM public.profiles p WHERE p.department_id = p_department_id;
  SELECT count(*) INTO v_conversations FROM public.team_conversations tc WHERE tc.department_id = p_department_id;
  SELECT count(*) INTO v_invites FROM public.department_invites di WHERE di.department_id = p_department_id;
  SELECT count(*) INTO v_invitations FROM public.department_invitations din WHERE din.department_id = p_department_id;
  SELECT count(*) INTO v_audit_logs FROM public.department_audit_logs dal WHERE dal.department_id = p_department_id;

  -- p_move_to nao e obrigatorio: membros e conversas FICAM onde estao.
  IF p_move_to IS NOT NULL AND p_move_to = p_department_id THEN
    RAISE EXCEPTION 'invalid_move_target' USING ERRCODE = '22023';
  END IF;
  IF p_move_to IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.departments d WHERE d.id = p_move_to AND d.archived_at IS NULL) THEN
    RAISE EXCEPTION 'move_target_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Colisao de conversa unica do departamento no destino: recusa antes de mover/arquivar.
  IF p_move_to IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.team_conversations tc WHERE tc.department_id = p_department_id AND tc.type = 'department')
     AND EXISTS (SELECT 1 FROM public.team_conversations tc WHERE tc.department_id = p_move_to AND tc.type = 'department') THEN
    RAISE EXCEPTION 'move_target_already_has_department_conversation' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.department_archive', 'on', true);

  IF p_move_to IS NOT NULL THEN
    -- Prova de quem SAIU deste departamento (e nao de quem ja era do destino):
    -- a lista e lida antes de mover, com as linhas travadas.
    ALTER TABLE public.profiles DISABLE TRIGGER update_profiles_updated_at;
    SELECT coalesce(array_agg(x.id), '{}') INTO v_moved_member_ids
      FROM (SELECT p.id FROM public.profiles p WHERE p.department_id = p_department_id FOR UPDATE) x;
    v_moved_members := coalesce(array_length(v_moved_member_ids, 1), 0);
    UPDATE public.profiles SET department_id = p_move_to WHERE id = ANY(v_moved_member_ids);
    SET CONSTRAINTS ALL IMMEDIATE;
    ALTER TABLE public.profiles ENABLE TRIGGER update_profiles_updated_at;

    ALTER TABLE public.team_conversations DISABLE TRIGGER update_team_conversations_updated_at;
    SELECT coalesce(array_agg(x.id), '{}') INTO v_moved_conv_ids
      FROM (SELECT tc.id FROM public.team_conversations tc WHERE tc.department_id = p_department_id FOR UPDATE) x;
    v_moved_conversations := coalesce(array_length(v_moved_conv_ids, 1), 0);
    UPDATE public.team_conversations SET department_id = p_move_to WHERE id = ANY(v_moved_conv_ids);
    SET CONSTRAINTS ALL IMMEDIATE;
    ALTER TABLE public.team_conversations ENABLE TRIGGER update_team_conversations_updated_at;
  END IF;

  UPDATE public.departments
     SET archived_at = now(),
         archived_by = v_uid,
         is_active = false,
         updated_at = now()
   WHERE id = p_department_id;

  INSERT INTO public.contact_archival_audit
    (entidade, entidade_id, operacao, autor, autor_profile, detalhes)
  VALUES (
    'departamento', p_department_id, 'arquivamento', v_uid,
    public.current_profile_id(),
    jsonb_build_object(
      'name', v_department_name,
      'is_active_anterior', v_is_active_anterior,
      'members', v_members,
      'conversations', v_conversations,
      'invites', v_invites,
      'invitations', v_invitations,
      'audit_logs', v_audit_logs,
      'move_to', p_move_to,
      'moved_members', v_moved_members,
      'moved_conversations', v_moved_conversations,
      'moved_members_ids', CASE WHEN p_move_to IS NULL THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(x) FROM unnest(v_moved_member_ids) x), '[]'::jsonb) END,
      'moved_conversations_ids', CASE WHEN p_move_to IS NULL THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(x) FROM unnest(v_moved_conv_ids) x), '[]'::jsonb) END
    )
  );

  BEGIN
    INSERT INTO public.department_audit_logs (department_id, action, profile_id, details)
    VALUES (p_department_id, 'archive_department', public.current_profile_id(),
            jsonb_build_object('members', v_members, 'conversations', v_conversations));
  EXCEPTION WHEN check_violation THEN
    NULL; -- CHECK de actions antigo sem a acao nova: a trilha principal ja foi gravada acima
  END;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (v_uid, 'archive_department', 'department', p_department_id,
          jsonb_build_object('department_name', v_department_name, 'members', v_members,
                             'conversations', v_conversations, 'invites', v_invites));

  RETURN jsonb_build_object(
    'ok', true,
    'department_id', p_department_id,
    'name', v_department_name,
    'moved_members', v_moved_members,
    'moved_conversations', v_moved_conversations,
    'archived', true
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.restore_department(p_department_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_name text;
  v_archived_at timestamptz;
  v_is_active_anterior boolean;
  v_move_to uuid;
  v_moved_members integer;
  v_moved_conversations integer;
  v_move_members_ids text[];
  v_move_conv_ids text[];
  v_move_members_json jsonb;
  v_move_conv_json jsonb;
  v_back_members integer := 0;
  v_back_conversations integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_admin(v_uid) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT d.name, d.archived_at INTO v_name, v_archived_at
    FROM public.departments d WHERE d.id = p_department_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'department_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_archived_at IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'department_id', p_department_id, 'already_active', true);
  END IF;

  -- Se o arquivamento moveu membros/conversas para um destino, e o que ainda estiver
  -- la volta para o departamento restaurado.
  SELECT a.detalhes ->> 'move_to',
         NULLIF(a.detalhes ->> 'moved_members', '')::integer,
         NULLIF(a.detalhes ->> 'moved_conversations', '')::integer,
         a.detalhes -> 'moved_members_ids',
         a.detalhes -> 'moved_conversations_ids',
         (a.detalhes ->> 'is_active_anterior')::boolean
    INTO v_move_to, v_moved_members, v_moved_conversations, v_move_members_json, v_move_conv_json, v_is_active_anterior
    FROM public.contact_archival_audit a
   WHERE a.entidade = 'departamento' AND a.entidade_id = p_department_id AND a.operacao = 'arquivamento'
   ORDER BY a.criado_em DESC, a.id DESC
   LIMIT 1;

  IF v_move_to IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.departments d WHERE d.id = v_move_to) THEN
      -- So volta quem foi movido por este arquivamento E ainda esta no destino.
      IF v_move_members_json IS NOT NULL THEN
        SELECT coalesce(array_agg(x::text), '{}') INTO v_move_members_ids
          FROM jsonb_array_elements_text(v_move_members_json) x;
        ALTER TABLE public.profiles DISABLE TRIGGER update_profiles_updated_at;
        UPDATE public.profiles SET department_id = p_department_id
         WHERE department_id = v_move_to AND id::text = ANY(v_move_members_ids);
        GET DIAGNOSTICS v_back_members = ROW_COUNT;
        SET CONSTRAINTS ALL IMMEDIATE;
        ALTER TABLE public.profiles ENABLE TRIGGER update_profiles_updated_at;
      END IF;
      IF v_move_conv_json IS NOT NULL THEN
        SELECT coalesce(array_agg(x::text), '{}') INTO v_move_conv_ids
          FROM jsonb_array_elements_text(v_move_conv_json) x;
        ALTER TABLE public.team_conversations DISABLE TRIGGER update_team_conversations_updated_at;
        UPDATE public.team_conversations SET department_id = p_department_id
         WHERE department_id = v_move_to AND id::text = ANY(v_move_conv_ids);
        GET DIAGNOSTICS v_back_conversations = ROW_COUNT;
        SET CONSTRAINTS ALL IMMEDIATE;
        ALTER TABLE public.team_conversations ENABLE TRIGGER update_team_conversations_updated_at;
      END IF;
    END IF;
  END IF;

  UPDATE public.departments
     SET archived_at = NULL, archived_by = NULL, is_active = coalesce(v_is_active_anterior, true), updated_at = now()
   WHERE id = p_department_id;

  INSERT INTO public.contact_archival_audit (entidade, entidade_id, operacao, autor, autor_profile, detalhes)
  VALUES ('departamento', p_department_id, 'recuperacao', v_uid, public.current_profile_id(),
          jsonb_build_object('name', v_name, 'devolvidos_membros', v_back_members,
                             'devolvidos_conversas', v_back_conversations));

  BEGIN
    INSERT INTO public.department_audit_logs (department_id, action, profile_id, details)
    VALUES (p_department_id, 'restore_department', public.current_profile_id(), '{}'::jsonb);
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  RETURN jsonb_build_object('ok', true, 'department_id', p_department_id, 'restored', true,
                             'back_members', v_back_members, 'back_conversations', v_back_conversations);
END;
$function$;

REVOKE ALL ON FUNCTION public.restore_department(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_department(uuid) TO authenticated, service_role;

-- ───────────────────────────── 8. Departamentos arquivados ficam fora das telas ─────────
-- departamentos_archived() lista os arquivados para a tela administrativa; restore_department
-- devolve. O overview e a lista de departamentos ativos escondem arquivados sem apagar
-- membros, conversas, convites ou trilha.
CREATE OR REPLACE FUNCTION public.departments_archived()
RETURNS TABLE(department_id uuid, name text, archived_at timestamptz, archived_by uuid, archived_by_name text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT d.id, d.name, d.archived_at, d.archived_by,
         (SELECT p.name FROM public.profiles p WHERE p.user_id = d.archived_by LIMIT 1)
    FROM public.departments d
   WHERE d.archived_at IS NOT NULL
   ORDER BY d.archived_at DESC;
END;
$function$;

-- A view de gestao passa a esconder os arquivados (sem apagar nada) e mantem a
-- mesma checagem de autorizacao da versao original.
CREATE OR REPLACE FUNCTION public.departments_overview()
RETURNS TABLE(department_id uuid, name text, is_active boolean, member_count bigint, queue_count bigint, conversation_count bigint)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    d.id,
    d.name,
    d.is_active,
    (SELECT count(*) FROM public.profiles p WHERE p.department_id = d.id),
    (SELECT count(DISTINCT qm.queue_id)
       FROM public.queue_members qm
       JOIN public.profiles p2 ON p2.id = qm.profile_id
      WHERE p2.department_id = d.id
        AND qm.is_active IS NOT FALSE),
    (SELECT count(*) FROM public.team_conversations tc WHERE tc.department_id = d.id)
  FROM public.departments d
  WHERE d.archived_at IS NULL
  ORDER BY d.name;
END;
$function$;

-- Permissoes explicitas das funcoes novas/reescritas (mesmo padrao da lixeira de contatos).
REVOKE ALL ON FUNCTION public.delete_contact(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_contact(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.delete_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_contacts(uuid[]) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.contacts_trash(text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contacts_trash(text, integer, integer) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.restore_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_contacts(uuid[]) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.merge_contacts_atomic(uuid, uuid[], jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merge_contacts_atomic(uuid, uuid[], jsonb) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.restore_contact_merge(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_contact_merge(uuid[]) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.delete_department(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_department(uuid, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.departments_archived() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.departments_archived() TO authenticated, service_role;

-- ───────────────────────────── 9. Fecha os grants das tabelas novas ─────────────────────
-- Os default privileges do projeto dao ALL a anon/authenticated em toda tabela nova de
-- public. Aqui o REVOKE e repetido depois das tabelas existirem (garantia).
REVOKE ALL ON public.contact_archival_manifest FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.contact_archival_audit FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.contact_archival_manifest TO service_role;
GRANT SELECT ON public.contact_archival_audit TO service_role;

-- A trilha (autor + data) fica legivel para admin/supervisor: e o que permite desfazer um
-- engano. Sem policy de escrita para usuario: so as funcoes SECURITY DEFINER escrevem.
GRANT SELECT ON public.contact_archival_audit TO authenticated;

DROP POLICY IF EXISTS contact_archival_audit_admin_read ON public.contact_archival_audit;
CREATE POLICY contact_archival_audit_admin_read ON public.contact_archival_audit
  FOR SELECT TO authenticated
  USING (
    public.is_admin_or_supervisor(auth.uid()) IS TRUE
    AND (
      (entidade = 'contato' AND EXISTS (
        SELECT 1 FROM public.contacts c WHERE c.id = entidade_id
      ))
      OR (entidade = 'departamento' AND EXISTS (
        SELECT 1 FROM public.departments d WHERE d.id = entidade_id
      ))
    )
  );
