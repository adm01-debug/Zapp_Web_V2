-- 20261205150000_058_agendar_jobs_lgpd_purge
--
-- 058 (P1) — Jobs LGPD: as funções de retenção existem, mas NUNCA são agendadas.
--
-- Causa medida (05/12/2026):
--   Em produção, as RPCs abaixo existem e respondem, porém nenhuma migration com
--   `cron.schedule` as chama. São rotinas de retenção: sem agendador, o prazo
--   definido em talkx_settings/feature_flags nunca é aplicado — dado pessoal fica
--   além do prazo declarado (risco LGPD direto).
--
--     public.purge_talkx_expired_data(integer)        -> /rpc/purge_talkx_expired_data
--     public.ai_rate_limit_purge(timestamptz)         -> janelas de limite de IA (IA-043/044)
--     public.purge_voice_command_logs(integer,integer) -> /rpc/purge_voice_command_logs
--
--   Já agendadas (não mexemos): purge_qr_attempts, purge_voice_changer_tmp,
--   purge_old_search_events, login-attempts-retention-90d, run_copilot_retention.
--
-- O que esta migration faz: agenda os três jobs diários em horários distintos,
-- fora do minuto cheio (onde já coincidem 9 jobs contra max_worker_processes=6).
--   * lgpd-purge-talkx-dados   03:17 UTC  (Talk X: mensagens/atributos vencidos)
--   * lgpd-purge-ai-rate-limit 03:37 UTC  (janelas de limite de IA vencidas)
--   * lgpd-purge-voice-logs    03:47 UTC  (comandos de voz: 30d)
--
-- Idempotência: unschedule antes de schedule (reenvio do mesmo nome).
-- Segurança: nenhum segredo; as funções são SECURITY DEFINER com checagem interna
-- e o pg_cron roda como postgres (dono das funções).
--
-- Rollback:
--   SELECT cron.unschedule(jobname) FROM cron.job
--    WHERE jobname IN ('lgpd-purge-talkx-dados','lgpd-purge-ai-rate-limit',
--                      'lgpd-purge-voice-logs');

DO $$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE '058: pg_cron ausente — jobs LGPD nao agendados neste ambiente.';
    RETURN;
  END IF;

  IF to_regprocedure('public.purge_talkx_expired_data(integer)') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'lgpd-purge-talkx-dados') THEN
      PERFORM cron.unschedule('lgpd-purge-talkx-dados');
    END IF;
    PERFORM cron.schedule('lgpd-purge-talkx-dados', '17 3 * * *',
                          $cron$SELECT public.purge_talkx_expired_data(1000);$cron$);
  ELSE
    RAISE NOTICE '058: purge_talkx_expired_data ausente — job nao agendado.';
  END IF;

  IF to_regprocedure('public.ai_rate_limit_purge(timestamp with time zone)') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'lgpd-purge-ai-rate-limit') THEN
      PERFORM cron.unschedule('lgpd-purge-ai-rate-limit');
    END IF;
    PERFORM cron.schedule('lgpd-purge-ai-rate-limit', '37 3 * * *',
                          $cron$SELECT public.ai_rate_limit_purge(now() - interval '2 days');$cron$);
  ELSE
    RAISE NOTICE '058: ai_rate_limit_purge(timestamptz) ausente — job nao agendado.';
  END IF;

  IF to_regprocedure('public.purge_voice_command_logs(integer,integer)') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'lgpd-purge-voice-logs') THEN
      PERFORM cron.unschedule('lgpd-purge-voice-logs');
    END IF;
    PERFORM cron.schedule('lgpd-purge-voice-logs', '47 3 * * *',
                          $cron$SELECT public.purge_voice_command_logs(30, 1000);$cron$);
  ELSE
    RAISE NOTICE '058: purge_voice_command_logs(integer,integer) ausente — job nao agendado.';
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE '058: agendamento parcialmente nao aplicado (%)', SQLERRM;
END
$$
