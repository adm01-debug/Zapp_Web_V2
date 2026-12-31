-- =====================================================================
-- Desfazer de 20261231143000_lote2e_idempotencia_inbound_e_outbox_optout.sql
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';

DROP FUNCTION IF EXISTS public.drain_inbound_message_effects(uuid, text);
DROP FUNCTION IF EXISTS public.ingest_inbound_message(uuid, text, text, text, text, text, text, timestamptz, boolean, text, text, text, text);
DROP TABLE IF EXISTS public.inbound_message_effects;
DROP FUNCTION IF EXISTS public.integration_message_settle(uuid, text, text);
DROP FUNCTION IF EXISTS public.integration_message_claim(text, text);
DROP TABLE IF EXISTS public.integration_message_log;

COMMIT;
