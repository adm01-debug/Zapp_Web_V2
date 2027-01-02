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

-- 2) as duas funcoes do expurgo voltam com a definicao lida da PRODUCAO em 31/12
-- (pg_get_functiondef). O estado anterior delas e o "expurgo desligado" da
-- 20261219120000: contact_trash_purge_after devolve NULL e purge_contacts recusa
-- sempre. ACL de producao = EXECUTE para authenticated e service_role, sem anon.
CREATE OR REPLACE FUNCTION public.contact_trash_purge_after(p_deleted_at timestamp with time zone)
 RETURNS timestamp with time zone
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- Expurgo desligado: não existe prazo. A função continua existindo porque
  -- `contacts_trash` e telas antigas ainda a citam.
  SELECT NULL::timestamptz;
$function$;

COMMENT ON FUNCTION public.contact_trash_purge_after(timestamp with time zone) IS
  'CT-086: expurgo DESLIGADO por decisao do dono (nada e apagado). Sempre NULL - nao existe prazo de retencao a cumprir na lixeira de contatos.';

CREATE OR REPLACE FUNCTION public.purge_contacts(p_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Recusa SEMPRE, sem escrever em nenhuma tabela. A lixeira é histórico, não fila de
  -- exclusão: contato excluído fica guardado e pode ser restaurado por restore_contacts().
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RAISE EXCEPTION 'O expurgo definitivo da lixeira está desligado: contatos excluídos ficam guardados para sempre e podem ser restaurados.'
    USING ERRCODE = 'feature_not_supported';
END;
$function$;

COMMENT ON FUNCTION public.purge_contacts(uuid[]) IS
  'CT-086: DESLIGADA por decisao do dono - recusa sempre (feature_not_supported), nao apaga nada. Use restore_contacts(uuid[]).';

REVOKE ALL ON FUNCTION public.contact_trash_purge_after(timestamp with time zone) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.purge_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contact_trash_purge_after(timestamp with time zone) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.purge_contacts(uuid[]) TO authenticated, service_role;

-- zapp_agente_leitura (papel de leitura do agente de IA) tem SELECT em
-- queue_alert_dismissals na producao; o GRANT e explicito, entao e reposto.
DO $papel$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zapp_agente_leitura') THEN
    EXECUTE 'GRANT SELECT ON TABLE public.queue_alert_dismissals TO zapp_agente_leitura';
  END IF;
END
$papel$;

COMMIT;
