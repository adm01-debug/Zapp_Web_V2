-- 058 · dois jobs do pg_cron de expurgo LGPD falham em 100% das execuções por
-- falta de contexto de serviço — mesma causa e mesma correção já provada em
-- produção na migration 20261208141500_crons_service_role_claim.sql.
--
-- Medido em produção (cron.job_run_details):
--   lgpd-purge-talkx-dados (jobid 55)  ERROR: service_role_required
--   lgpd-purge-voice-logs  (jobid 57)  ERROR: service_role_required
--   lgpd-purge-ai-rate-limit (jobid 56) succeeds — ai_rate_limit_purge não tem
--     a guarda auth.role() (confia só em REVOKE/GRANT), por isso roda sem erro.
--
-- CAUSA. purge_talkx_expired_data e purge_voice_command_logs são SECURITY
-- DEFINER e recusam quem não declara auth.role() = 'service_role'. O pg_cron
-- roda os jobs como `postgres`, sem JWT, então `auth.role()` lê NULL e a
-- guarda recusa — mesmo sendo o caller legítimo. Sem isso os 2/3 jobs falham
-- todo dia e o prazo de retenção declarado em talkx_settings/voice_command_logs
-- não é de fato aplicado (a lacuna original da auditoria: dado pessoal retido
-- além do prazo).
--
-- CORREÇÃO. Wrappers SECURITY INVOKER que declaram o contexto de serviço
-- (set_config de role + request.jwt.claim.role, locais à transação) antes de
-- chamar a função SECURITY DEFINER original. As funções originais, suas
-- guardas, grants e policies NÃO mudam.
--
-- rollback:
--   DO $r$ DECLARE v bigint; BEGIN
--     FOR v IN SELECT jobid FROM cron.job
--               WHERE jobname IN ('lgpd-purge-talkx-dados', 'lgpd-purge-voice-logs') LOOP
--       PERFORM cron.alter_job(v, command => CASE
--         WHEN v = (SELECT jobid FROM cron.job WHERE jobname='lgpd-purge-talkx-dados')
--           THEN 'SELECT public.purge_talkx_expired_data(1000);'
--         ELSE 'SELECT public.purge_voice_command_logs(30, 1000);' END);
--     END LOOP;
--   END $r$;
--   DROP FUNCTION IF EXISTS public.purge_talkx_expired_data_tick(integer);
--   DROP FUNCTION IF EXISTS public.purge_voice_command_logs_tick(integer, integer);

-- ============================================================================
-- 1) Expurgo de dados do Talk X vencidos (X032)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.purge_talkx_expired_data_tick(p_limit integer DEFAULT 1000)
RETURNS jsonb
LANGUAGE plpgsql
-- SECURITY INVOKER de propósito: set_config('role', ...) é proibido dentro de
-- SECURITY DEFINER.
SET search_path = public, pg_temp
AS $fn$
BEGIN
  PERFORM set_config('role', 'service_role', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  RETURN public.purge_talkx_expired_data(p_limit);
END;
$fn$;

REVOKE ALL ON FUNCTION public.purge_talkx_expired_data_tick(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_talkx_expired_data_tick(integer) TO service_role;

COMMENT ON FUNCTION public.purge_talkx_expired_data_tick(integer) IS
  'Tick do expurgo de dados do Talk X (058, 2026-12-10): declara o contexto de '
  'serviço (role + request.jwt.claim.role = service_role, locais à transação) e '
  'chama public.purge_talkx_expired_data(). Existe porque o pg_cron roda como '
  'postgres, sem JWT, e a função original recusa sessão sem service_role.';

-- ============================================================================
-- 2) Expurgo de logs de comando de voz vencidos
-- ============================================================================
CREATE OR REPLACE FUNCTION public.purge_voice_command_logs_tick(p_retention_days integer DEFAULT 30, p_limit integer DEFAULT 1000)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $fn$
BEGIN
  PERFORM set_config('role', 'service_role', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  RETURN public.purge_voice_command_logs(p_retention_days, p_limit);
END;
$fn$;

REVOKE ALL ON FUNCTION public.purge_voice_command_logs_tick(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_voice_command_logs_tick(integer, integer) TO service_role;

COMMENT ON FUNCTION public.purge_voice_command_logs_tick(integer, integer) IS
  'Tick do expurgo de logs de comando de voz (058, 2026-12-10): declara o '
  'contexto de serviço e chama public.purge_voice_command_logs(), que exige '
  'service_role.';

-- ============================================================================
-- 3) Aponta os dois jobs para os wrappers
-- ============================================================================
DO $$
DECLARE
  v_alvo text;
  v_jobid bigint;
  v_command text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron ausente (replay local): wrappers criados, jobs nao alterados.';
    RETURN;
  END IF;

  FOR v_alvo, v_command IN
    SELECT * FROM (VALUES
      ('lgpd-purge-talkx-dados', 'SELECT public.purge_talkx_expired_data_tick(1000);'),
      ('lgpd-purge-voice-logs',  'SELECT public.purge_voice_command_logs_tick(30, 1000);')
    ) AS t(nome, cmd)
  LOOP
    SELECT jobid INTO v_jobid FROM cron.job WHERE jobname = v_alvo;

    IF v_jobid IS NULL THEN
      RAISE NOTICE 'job % ausente: nada a alterar', v_alvo;
    ELSE
      PERFORM cron.alter_job(v_jobid, command => v_command);
      RAISE NOTICE 'job % (jobid %) aponta para o wrapper', v_alvo, v_jobid;
    END IF;
  END LOOP;
END $$;
