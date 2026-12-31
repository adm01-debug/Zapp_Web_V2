-- Desfazer de supabase/migrations/20261231152000_lote2j_expurgos_desligados_e_lixeira_sem_expurgo.sql
-- RECOLIGA DE EXPURGO: so com decisao nova e explicita do dono. Reagenda os 3 jobs
-- (dias/horas medidas em 13/12/2026) e volta retention_days_test_sends para 90.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $religa$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente: nada a reagendar.';
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'lgpd-purge-talkx-dados') = false THEN
    PERFORM cron.schedule('lgpd-purge-talkx-dados', '17 3 * * *',
      'SELECT public.purge_talkx_expired_data_tick(1000);');
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'lgpd-purge-voice-logs') = false THEN
    PERFORM cron.schedule('lgpd-purge-voice-logs', '47 3 * * *',
      'SELECT public.purge_voice_command_logs_tick(30, 1000);');
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'crm-sync-outbox-cleanup') = false THEN
    PERFORM cron.schedule('crm-sync-outbox-cleanup', '17 4 * * *',
      'select public.run_crm_sync_outbox_cleanup()');
  END IF;
END
$religa$;

UPDATE public.talkx_settings
   SET value = '90'::jsonb,
       description = 'Dias ate apagar talkx_test_send_claims (90).',
       updated_at = now()
 WHERE key = 'retention_days_test_sends';

COMMENT ON FUNCTION public.purge_talkx_expired_data(integer) IS NULL;
COMMENT ON FUNCTION public.purge_voice_command_logs(integer, integer) IS NULL;
COMMENT ON FUNCTION public.cleanup_crm_sync_outbox(integer, integer, integer) IS NULL;
COMMIT;
