-- =====================================================================
-- Desfazer de 20261231135500_lote2a_maquina_relogio_e_canal.sql
-- Devolve o banco ao estado anterior: remove o gatilho e as quatro rotinas.
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';

-- 4) ciclo de SLA
DROP TRIGGER IF EXISTS trg_messages_sla_open_cycle ON public.messages;
DROP FUNCTION IF EXISTS public.messages_sla_open_cycle_trigger();

-- 3) canal de departamento
DROP FUNCTION IF EXISTS public.read_department_channel(uuid, timestamptz, integer);

-- 2) resumo diario
DROP FUNCTION IF EXISTS public.notify_client_errors_daily();

-- 1) credencial de maquina
DROP FUNCTION IF EXISTS public.get_zapp_send_cron_secret();
DELETE FROM vault.secrets WHERE name = 'zapp_send_cron_secret';

COMMIT;
