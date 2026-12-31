-- =====================================================================
-- Lote 2E do resgate do PR 4718: ledger de idempotencia do gateway de
-- integracao + fila de efeitos da mensagem recebida (optout) + ingestao.
-- Tabela nova com RLS, tres rotinas novas. Nada troca rotina da main.
-- Desfazer: supabase/voltas/volta-20261231143000_lote2e_idempotencia_inbound_e_outbox_optout.sql
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '180s';

-- 1) ledger de idempotencia do gateway --
-- integration-messages: dedupe persistente por `client_message_id`.
--
-- A edge `integration-messages` (a que o Lalamove consome) respondia
-- `idempotent: false` fixo e só mandava o `client_message_id` para o
-- `console.log` — o próprio cabeçalho do arquivo documentava a lacuna: "um
-- retry do chamador pode duplicar a mensagem". A irmã `external-send-message`
-- já tinha ledger (`external_message_log`), mas aquela tabela é chaveada por
-- `recipient_ref` (e-mail/group_key) e não serve para número cru.
--
-- Desenho: o claim é uma RPC SECURITY DEFINER (não INSERT direto do cliente)
-- porque a decisão "reenvia ou não" tem de ser atômica — duas chamadas
-- concorrentes com o mesmo `client_message_id` não podem as duas achar que são
-- a primeira. O UNIQUE em `client_message_id` é a trava; o 23505 vira leitura
-- do estado real.
create table if not exists public.integration_message_log (
  id uuid primary key default gen_random_uuid(),
  client_message_id text not null,
  kind text not null check (kind in ('text', 'media')),
  status text not null check (status in ('sending', 'sent', 'failed')),
  provider_message_id text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create unique index if not exists integration_message_log_client_message_id_key
  on public.integration_message_log (client_message_id);

create index if not exists integration_message_log_created_at_idx
  on public.integration_message_log (created_at desc);

alter table public.integration_message_log enable row level security;

-- Sem policy: a tabela é só do servidor (service_role ignora RLS). Cliente
-- autenticado não lê nem escreve — o ledger não é dado de tela.
revoke all on table public.integration_message_log from public, anon, authenticated;

comment on table public.integration_message_log is
  'Ledger de idempotência da edge integration-messages (API consumida pelos sistemas internos, ex.: Lalamove). Uma linha por client_message_id.';

/**
 * Reivindica o envio de um `client_message_id`.
 *
 * Devolve `(claim_id, outcome, provider_message_id)`:
 *   - `claimed`   — primeira tentativa (ou retentativa de uma que falhou/morreu): PODE enviar;
 *   - `sent`      — já foi enviada antes: NÃO reenvia, devolve o id do provedor;
 *   - `in_flight` — outra chamada está enviando agora (lease de 5 min): NÃO reenvia.
 *
 * Tentativa `sending` parada há mais de 5 minutos é considerada morta e
 * reaproveitada — senão uma edge que morreu no meio trava o id para sempre.
 */
create or replace function public.integration_message_claim(
  p_client_message_id text,
  p_kind text
)
returns table (claim_id uuid, outcome text, provider_message_id text)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_lease constant interval := interval '5 minutes';
  v_atual public.integration_message_log%rowtype;
begin
  if p_client_message_id is null or btrim(p_client_message_id) = '' then
    raise exception 'integration_message_claim: client_message_id obrigatorio' using errcode = '22023';
  end if;
  if p_kind not in ('text', 'media') then
    raise exception 'integration_message_claim: kind invalido' using errcode = '22023';
  end if;

  begin
    insert into public.integration_message_log (client_message_id, kind, status)
    values (btrim(p_client_message_id), p_kind, 'sending')
    returning * into v_atual;
    return query select v_atual.id, 'claimed'::text, null::text;
    return;
  exception when unique_violation then
    -- Cai para a leitura do estado real abaixo.
    null;
  end;

  select * into v_atual
  from public.integration_message_log
  where client_message_id = btrim(p_client_message_id)
  for update;

  if not found then
    -- Linha sumiu entre o conflito e a leitura (expurgo concorrente): trata como nova.
    insert into public.integration_message_log (client_message_id, kind, status)
    values (btrim(p_client_message_id), p_kind, 'sending')
    returning * into v_atual;
    return query select v_atual.id, 'claimed'::text, null::text;
    return;
  end if;

  if v_atual.status = 'sent' then
    return query select v_atual.id, 'sent'::text, v_atual.provider_message_id;
    return;
  end if;

  if v_atual.status = 'sending' and v_atual.created_at > now() - v_lease then
    return query select v_atual.id, 'in_flight'::text, null::text;
    return;
  end if;

  -- `failed`, ou `sending` com lease vencida: reabre para nova tentativa.
  update public.integration_message_log
     set status = 'sending',
         kind = p_kind,
         created_at = now(),
         completed_at = null,
         provider_message_id = null
   where id = v_atual.id;
  return query select v_atual.id, 'claimed'::text, null::text;
end;
$function$;

/** Fecha a tentativa reivindicada: `sent` com o id do provedor, ou `failed`. */
create or replace function public.integration_message_settle(
  p_claim_id uuid,
  p_status text,
  p_provider_message_id text default null
)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if p_status not in ('sent', 'failed') then
    raise exception 'integration_message_settle: status invalido' using errcode = '22023';
  end if;
  update public.integration_message_log
     set status = p_status,
         provider_message_id = nullif(btrim(coalesce(p_provider_message_id, '')), ''),
         completed_at = now()
   where id = p_claim_id;
end;
$function$;

revoke all on function public.integration_message_claim(text, text) from public, anon, authenticated;
revoke all on function public.integration_message_settle(uuid, text, text) from public, anon, authenticated;
grant execute on function public.integration_message_claim(text, text) to service_role;
grant execute on function public.integration_message_settle(uuid, text, text) to service_role;

-- 2) fila de efeitos da mensagem recebida (optout) --
-- inbound_message_effects_outbox_optout (E006/E007 do plano de pendencias 300)
--
-- Rollback (SQL executavel, na ordem):
--   drop function if exists public.drain_inbound_message_effects(uuid, text);
--   drop function if exists public.ingest_inbound_message(uuid, text, text, text, text, text, text, timestamptz, boolean, text, text, text);
--   drop table if exists public.inbound_message_effects;
--   -- e recriar (com o corpo anterior) as 6 assinaturas de public.ingest_inbound_message que esta
--   -- migration substitui. Corpo anterior vigente: migration 20261014160000_ingest_inbound_message_reabre_conversa.sql.
--   -- ATENCAO: dropar a outbox descarta os efeitos ainda pendentes (messages com decisao 'indeterminate'
--   -- fora do outbox ficam sem a resolucao pos-RPC). Exportar antes:
--   --   copy (select * from public.inbound_message_effects where applied_at is null) to '/tmp/efeitos.csv' csv header;
--
-- Causa (E006/E007). A resolucao do opt-out acontecia DEPOIS do ingest, na edge function
-- (supabase/functions/_shared/evolution-webhook-messages.ts): quando a fonte autoritativa
-- (public.talkx_match_optout) falhava ou expirava no meio, a mensagem ja estava gravada e
-- nenhum rastro dizia que aquela mensagem ainda devia ser resolvida -- o efeito colateral
-- (supressao + atribuicao que sobrou) se perdia em silencio, e a reentrega do provedor caia
-- no ramo 'duplicate'/'updated' sem refazer a resolucao.
--
-- O que esta migration faz:
--  1. cria public.inbound_message_effects: a outbox transacional dos efeitos do inbound, com
--     chave unica (conexao, external_id, effect) e ciclo de vida attempts/last_error/applied_at;
--  2. acrescenta AO FINAL da assinatura de public.ingest_inbound_message os 5 parametros do
--     contrato (p_from_me, p_optout_decision, p_whatsapp_message_id, p_quoted_external_id,
--     p_quoted_message_id). Os 4 primeiros parametros novos sao os MESMOS das versoes que
--     ja existiam no banco (10...12 args), com os mesmos defaults, entao o DROP das 6
--     assinaturas e a recriacao preservam o contrato de todos os chamadores;
--  3. com decisao 'indeterminate', grava o efeito 'optout_resolve' NA MESMA TRANSACAO do
--     ingest, SEM supressao otimista e SEM atribuicao; redelivery nao duplica o efeito e nao
--     mexe na pendencia; decisao invalida aborta tudo (22023); p_from_me=true nao enfileira;
--  4. cria public.drain_inbound_message_effects(conexao, external_id): le a fonte
--     autoritativa e fecha a pendencia -- casou -> so public.talkx_suppress_contact; nao casou ->
--     public.attribute_talkx_reply + public.attribute_multiplix_item_reply, UMA vez. Excecao
--     grava last_error, soma attempts e mantem applied_at nulo, e a reentrega resolve.
--
-- Contrato de banco: supabase/tests/indeterminate_optout_outbox.sql (T1..T8).
-- Prova em CI: scripts/db-audit/inbound-effects-replay.test.sh.

-- ---------------------------------------------------------------------------
-- 1. Outbox
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inbound_message_effects (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  whatsapp_connection_id uuid NOT NULL,
  external_id            text NOT NULL,
  effect                 text NOT NULL,
  payload                jsonb NOT NULL,
  attempts               integer NOT NULL DEFAULT 0,
  last_error             text,
  applied_at             timestamptz,
  created_at             timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at             timestamptz NOT NULL DEFAULT statement_timestamp(),
  CONSTRAINT inbound_message_effects_effect_check
    CHECK (effect IN ('optout_resolve')),
  CONSTRAINT inbound_message_effects_attempts_check CHECK (attempts >= 0),
  CONSTRAINT inbound_message_effects_key UNIQUE (whatsapp_connection_id, external_id, effect)
);

CREATE INDEX IF NOT EXISTS inbound_message_effects_pendentes_idx
  ON public.inbound_message_effects (created_at)
  WHERE applied_at IS NULL;

COMMENT ON TABLE public.inbound_message_effects IS
  'E006/E007: outbox transacional dos efeitos do inbound. Uma linha por (conexao, external_id, effect); applied_at nulo = pendente. RLS ligada sem policy: so service_role le/escreve.';
COMMENT ON COLUMN public.inbound_message_effects.payload IS
  'Dados para executar o efeito depois (message_id, contact_id, phone, text, quoted_external_id).';

ALTER TABLE public.inbound_message_effects ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.inbound_message_effects FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.inbound_message_effects TO service_role;

-- ---------------------------------------------------------------------------
-- 2. ingest_inbound_message com o contrato da outbox
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.ingest_inbound_message(uuid, text, text, text, text, text, text, timestamptz, boolean, text, text, text);
DROP FUNCTION IF EXISTS public.ingest_inbound_message(uuid, text, text, text, text, text, text, timestamptz, boolean, text, text);
DROP FUNCTION IF EXISTS public.ingest_inbound_message(uuid, text, text, text, text, text, text, timestamptz, boolean, text);
DROP FUNCTION IF EXISTS public.ingest_inbound_message(uuid, text, text, text, text, text, text, timestamptz, boolean);
DROP FUNCTION IF EXISTS public.ingest_inbound_message(uuid, text, text, text, text, text, text, timestamptz);

CREATE OR REPLACE FUNCTION public.ingest_inbound_message(
  p_connection_id        uuid,
  p_phone                text,
  p_push_name            text,
  p_content              text,
  p_message_type         text,
  p_media_url            text,
  p_external_id          text,
  p_created_at           timestamptz,
  p_from_me              boolean DEFAULT false,
  p_optout_decision      text DEFAULT NULL,
  p_whatsapp_message_id  text DEFAULT NULL,
  p_quoted_external_id   text DEFAULT NULL,
  p_quoted_message_id    text DEFAULT NULL
)
 RETURNS TABLE(contact_id uuid, contact_name text, assigned_to uuid, avatar_url text, contact_created boolean, message_id uuid, outcome text)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_variants text[] := public.phone_variants(p_phone);
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_canonical text;
  v_contact record;
  v_created boolean := false;
  v_existing record;
  v_message_id uuid;
  v_outcome text;
  v_status text;
  v_content text;
BEGIN
  -- E006: decisao de opt-out fora do vocabulario e erro de contrato, nunca um chute.
  -- Aborta ANTES de qualquer escrita (T7: nada meio-escrito).
  IF p_optout_decision IS NOT NULL AND p_optout_decision NOT IN ('matched', 'no_match', 'indeterminate') THEN
    RAISE EXCEPTION 'ingest_inbound_message: p_optout_decision invalida (%)', p_optout_decision USING ERRCODE = '22023';
  END IF;

  -- Forma canonica: BR com 13 digitos e 9o digito vira a forma de 12; o resto fica como esta.
  v_canonical := CASE
    WHEN v_clean LIKE '55%' AND length(v_clean) = 13 AND substr(v_clean, 5, 1) = '9'
      THEN substr(v_clean, 1, 4) || substr(v_clean, 6)
    ELSE v_clean
  END;
  PERFORM pg_advisory_xact_lock(hashtext('ingest_inbound_message:' || v_canonical));

  SELECT c.id, c.name, c.assigned_to, c.avatar_url INTO v_contact
  FROM public.contacts c
  WHERE c.phone = ANY(v_variants) AND c.whatsapp_connection_id = p_connection_id
  ORDER BY c.created_at
  LIMIT 1;

  IF v_contact.id IS NULL THEN
    SELECT c.id, c.name, c.assigned_to, c.avatar_url INTO v_contact
    FROM public.contacts c
    WHERE c.phone = ANY(v_variants)
    ORDER BY c.created_at
    LIMIT 1;

    IF v_contact.id IS NOT NULL THEN
      UPDATE public.contacts SET whatsapp_connection_id = p_connection_id, updated_at = now() WHERE id = v_contact.id;
    ELSE
      INSERT INTO public.contacts (phone, name, whatsapp_connection_id)
      VALUES (p_phone, coalesce(nullif(p_push_name, ''), p_phone), p_connection_id)
      ON CONFLICT (phone) DO NOTHING
      RETURNING contacts.id, contacts.name, contacts.assigned_to, contacts.avatar_url INTO v_contact;

      IF v_contact.id IS NULL THEN
        SELECT c.id, c.name, c.assigned_to, c.avatar_url INTO v_contact
        FROM public.contacts c
        WHERE c.phone = ANY(v_variants)
        ORDER BY c.created_at
        LIMIT 1;
        IF v_contact.id IS NULL THEN
          RAISE EXCEPTION 'ingest_inbound_message: contato % nao encontrado apos conflito', p_phone USING ERRCODE = 'P0002';
        END IF;
        UPDATE public.contacts SET whatsapp_connection_id = p_connection_id, updated_at = now() WHERE id = v_contact.id;
      ELSE
        v_created := true;
      END IF;
    END IF;
  END IF;

  SELECT m.id, m.status, m.content INTO v_existing
  FROM public.messages m
  WHERE m.whatsapp_connection_id = p_connection_id AND m.sender = 'contact' AND m.external_id = p_external_id
  ORDER BY m.created_at DESC
  LIMIT 1;

  IF v_existing.id IS NOT NULL THEN
    v_status := CASE WHEN v_existing.status IS NOT NULL AND v_existing.status <> 'received' THEN v_existing.status ELSE 'received' END;
    v_content := CASE WHEN v_existing.status = 'deleted' THEN coalesce(v_existing.content, '[Mensagem apagada]') ELSE p_content END;
    UPDATE public.messages
    SET contact_id = v_contact.id, whatsapp_connection_id = p_connection_id, content = v_content,
        message_type = p_message_type, media_url = p_media_url, sender = 'contact',
        status = v_status
    WHERE id = v_existing.id;
    v_message_id := v_existing.id;
    v_outcome := 'updated';
  ELSE
    INSERT INTO public.messages (contact_id, whatsapp_connection_id, content, message_type, media_url, sender, external_id, status, created_at)
    VALUES (v_contact.id, p_connection_id, p_content, p_message_type, p_media_url, 'contact', p_external_id, 'received', p_created_at)
    ON CONFLICT (whatsapp_connection_id, external_id, sender) DO NOTHING
    RETURNING id INTO v_message_id;
    v_outcome := CASE WHEN v_message_id IS NULL THEN 'duplicate' ELSE 'inserted' END;
  END IF;

  -- ADR-005 ?3: inbound do contato reabre conversa encerrada/arquivada. So quando a mensagem
  -- entrou de verdade (v_outcome = 'inserted'); redelivery ('updated') e duplicata ('duplicate')
  -- nao reabrem. So com a flag inbox.status-fsm ligada. resolved->open e archived->open sao
  -- validas no gatilho FSM. Nao toca assigned_to.
  IF v_outcome = 'inserted'
     AND EXISTS (SELECT 1 FROM public.feature_flags WHERE key = 'inbox.status-fsm' AND enabled) THEN
    UPDATE public.contacts
       SET conversation_status = 'open',
           conversation_status_changed_at = now()
     WHERE id = v_contact.id
       AND conversation_status IN ('resolved', 'archived');
  END IF;

  -- E006: decisao 'indeterminate' (a fonte autoritativa nao respondeu) enfileira a resolucao
  -- NA MESMA TRANSACAO, sem supressao otimista e sem atribuicao. ON CONFLICT na chave unica
  -- torna a reentrega idempotente e nao mexe na pendencia ja enfileirada. Mensagem do proprio
  -- numero (p_from_me) nunca enfileira.
  IF p_optout_decision = 'indeterminate'
     AND COALESCE(p_from_me, false) = false
     AND v_message_id IS NOT NULL THEN
    INSERT INTO public.inbound_message_effects
      (whatsapp_connection_id, external_id, effect, payload)
    VALUES (
      p_connection_id,
      p_external_id,
      'optout_resolve',
      jsonb_build_object(
        'message_id', v_message_id,
        'contact_id', v_contact.id,
        'phone', p_phone,
        'text', COALESCE(p_content, ''),
        'quoted_external_id', NULLIF(btrim(COALESCE(p_quoted_external_id, '')), '')
      )
    )
    ON CONFLICT (whatsapp_connection_id, external_id, effect) DO NOTHING;
  END IF;

  RETURN QUERY SELECT v_contact.id, v_contact.name, v_contact.assigned_to, v_contact.avatar_url, v_created, v_message_id, v_outcome;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.ingest_inbound_message(uuid, text, text, text, text, text, text, timestamptz, boolean, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ingest_inbound_message(uuid, text, text, text, text, text, text, timestamptz, boolean, text, text, text, text) TO service_role;

COMMENT ON FUNCTION public.ingest_inbound_message(uuid, text, text, text, text, text, text, timestamptz, boolean, text, text, text, text) IS
  'E006/E007: ingest do inbound. p_optout_decision (matched|no_match|indeterminate) enfileira optout_resolve em public.inbound_message_effects quando indeterminado. 8 args = compatibilidade.';

-- ---------------------------------------------------------------------------
-- 3. Drenagem da outbox
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.drain_inbound_message_effects(
  p_connection_id uuid,
  p_external_id   text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_effect        record;
  v_pending       integer := 0;
  v_talkx         jsonb;
  v_multiplix     jsonb;
  v_optout_status text;
  v_suppression   uuid;
  v_keyword       text;
  v_message_id    uuid;
  v_contact_id    uuid;
  v_phone         text;
  v_text          text;
  v_quoted        text;
  v_reason        text;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;

  -- FOR UPDATE: duas reentregas simultaneas do mesmo evento nao executam o efeito duas vezes.
  FOR v_effect IN
    SELECT * FROM public.inbound_message_effects
     WHERE whatsapp_connection_id = p_connection_id
       AND external_id = p_external_id
       AND applied_at IS NULL
     ORDER BY created_at, id
     FOR UPDATE
  LOOP
    IF v_effect.effect <> 'optout_resolve' THEN
      -- Efeito de outro tipo (futuro): nao baixa em silencio, soma a pendencia.
      v_pending := v_pending + 1;
      CONTINUE;
    END IF;

    v_message_id := NULLIF(v_effect.payload->>'message_id', '')::uuid;
    v_contact_id := NULLIF(v_effect.payload->>'contact_id', '')::uuid;
    v_phone      := v_effect.payload->>'phone';
    v_text       := COALESCE(v_effect.payload->>'text', '');
    v_quoted     := NULLIF(v_effect.payload->>'quoted_external_id', '');

    BEGIN
      v_keyword := public.talkx_match_optout(v_text);

      IF v_keyword IS NOT NULL THEN
        v_reason := 'Opt-out via mensagem: ' || v_keyword;
        v_suppression := public.talkx_suppress_contact(
          v_contact_id, v_phone, v_reason, 'opt_out'::public.talkx_blacklist_reason,
          'auto_optout', v_message_id, NULL
        );
        v_optout_status := 'suppressed';
      ELSE
        v_talkx := public.attribute_talkx_reply(v_contact_id, v_phone, v_message_id);
        v_multiplix := public.attribute_multiplix_item_reply(
          v_phone, v_message_id::text, v_quoted
        );
        v_optout_status := 'not_matched';
      END IF;
    EXCEPTION WHEN others THEN
      -- A fonte autoritativa falhou: a pendencia fica, com o motivo, e a reentrega resolve.
      UPDATE public.inbound_message_effects
         SET attempts = attempts + 1,
             last_error = SQLERRM,
             updated_at = statement_timestamp()
       WHERE id = v_effect.id;
      v_pending := v_pending + 1;
      CONTINUE;
    END;

    UPDATE public.inbound_message_effects
       SET attempts = attempts + 1,
           last_error = NULL,
           applied_at = statement_timestamp(),
           updated_at = statement_timestamp()
     WHERE id = v_effect.id;
  END LOOP;

  RETURN jsonb_build_object(
    'pending_failed', v_pending,
    'talkx_reply', v_talkx,
    'multiplix_reply', v_multiplix,
    'optout_status', v_optout_status,
    'suppression_id', v_suppression
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.drain_inbound_message_effects(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.drain_inbound_message_effects(uuid, text) TO service_role;

COMMENT ON FUNCTION public.drain_inbound_message_effects(uuid, text) IS
  'E006/E007: fecha os efeitos pendentes do inbound (optout_resolve) lendo a fonte autoritativa. Idempotente; exclusiva de service_role.';

COMMIT;
