-- 20261011180000_indeterminate_optout_outbox
-- Rollback: remove a decisao explicita de opt-out do ingest (sobrecarga de 12 argumentos), a outbox do inbound criada como dependencia (tabela, indices, ACL e funcao de drenagem) e o efeito 'optout_resolve' — tudo que esta migration introduz. O CHECK volta ao conjunto de 3 efeitos ao remover a tabela; se a outbox do #69 estiver presente na base, o rollback tambem a remove (efeito colateral documentado no relato).
-- Rollback (SQL executável, na ordem):
--   drop function if exists public.ingest_inbound_message(uuid, text, text, text, text, text, text, timestamptz, boolean, text, text, text);
--   drop function if exists public.drain_inbound_message_effects(uuid, text);
--   drop table if exists public.inbound_message_effects;

-- #190 + R2-API-006: a outbox do inbound (#69, migration 20261005224959) pode
-- ainda NAO estar na base da branch (o #69 nao foi integrado). Sem ela a
-- resolucao de opt-out pendente nao tem onde ser gravada na MESMA transacao do
-- ingest. Esta migration garante a tabela com a forma canonica do #69 (mesmo
-- nome de CHECK e de indices) usando IF NOT EXISTS: converge sem erro quando a
-- 20261005224959 ja estiver aplicada e cria sozinha quando ela faltar.
CREATE TABLE IF NOT EXISTS public.inbound_message_effects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  whatsapp_connection_id uuid NOT NULL,
  external_id text NOT NULL,
  effect text NOT NULL CHECK (effect IN ('optout_suppress', 'talkx_reply', 'multiplix_reply')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  attempts integer NOT NULL DEFAULT 0,
  applied_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_inbound_message_effects
  ON public.inbound_message_effects (whatsapp_connection_id, external_id, effect);

CREATE INDEX IF NOT EXISTS idx_inbound_message_effects_pending
  ON public.inbound_message_effects (whatsapp_connection_id, external_id)
  WHERE applied_at IS NULL;

-- Sem policy => anon/authenticated nao acessam; service_role usa o grant
-- explicito (BYPASSRLS do papel).
ALTER TABLE public.inbound_message_effects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.inbound_message_effects FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.inbound_message_effects TO service_role;

COMMENT ON TABLE public.inbound_message_effects IS
  'R2-API-006 + #190: outbox duravel dos efeitos do inbound (supressao de opt-out, atribuicoes TalkX/Multiplix e resolucao de opt-out pendente optout_resolve). Gravada na mesma transacao do ingest; drenada por drain_inbound_message_effects em toda entrega.';

