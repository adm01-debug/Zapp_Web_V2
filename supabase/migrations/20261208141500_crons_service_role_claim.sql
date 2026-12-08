-- CRONS · três jobs do pg_cron falhavam em 100% das execuções por falta de contexto
-- de serviço. Medido em produção (cron.job_run_details, janela de 2 dias em
-- 2026-12-08):
--
--   sla-monitor-alerts-2min         214 falhas /   0 sucessos
--     ERROR: sessao_nao_autenticada
--     CONTEXT: record_sla_alert(...) usa auth.uid()/auth.role()
--   automations-time-inactive-15min  29 falhas /   0 sucessos
--     ERROR: run_automation_time_inactive: acesso restrito ao service_role
--   followup-sequences-15min         28 falhas /   0 sucessos
--     ERROR: run_followup_sequences: acesso restrito ao service_role
--
-- CAUSA. As três funções são SECURITY DEFINER e recusam quem não tem JWT nem
-- declara o papel de serviço. O pg_cron roda os jobs como `postgres`, sem JWT, e
-- `auth.role()` lê `request.jwt.claim.role` — que ninguém preenchia. Em Supabase
-- Cloud `postgres` também não é superusuário (rolsuper = false), então o ramo de
-- superusuário das guardas nunca vale lá. O replay local/CI roda como
-- superusuário e por isso nunca pegou.
--
-- CORREÇÃO. Wrappers SECURITY INVOKER que declaram o contexto de serviço antes de
-- entrar nas SECURITY DEFINER, exatamente o padrão já em produção em
-- `run_queue_rebalance_tick` (migration 20261204240000, medido: job 43 com 576
-- execuções e zero falhas em 2 dias). `set_config('role', ...)` é proibido DENTRO
-- de SECURITY DEFINER, daí o wrapper INVOKER. Quem não é membro de service_role
-- recebe "permission denied to set role": o wrapper não abre caminho de escalada.
--
-- As três funções originais, suas guardas, os grants e as policies NÃO mudam.
-- `cron.alter_job` preserva dono e agenda de cada job.
--
-- RISCO OPERACIONAL MEDIDO ANTES DE LIGAR (consulta em 2026-12-08):
--   followup_executions                       = 0 linhas
--   automações time_inactive ativas           = 0
--   conversas sem 1ª resposta nas últimas 24h = 0
--   sla_alert_events abertos                  = 0
-- Ou seja, a primeira rodada depois desta migration não dispara nada: as
-- funcionalidades voltam a funcionar quando houver dado real.
--
-- rollback:
--   DO $r$ DECLARE v bigint; BEGIN
--     FOR v IN SELECT jobid FROM cron.job
--               WHERE jobname IN ('sla-monitor-alerts-2min',
--                                 'automations-time-inactive-15min',
--                                 'followup-sequences-15min') LOOP
--       PERFORM cron.alter_job(v, command => CASE
--         WHEN v = (SELECT jobid FROM cron.job WHERE jobname='sla-monitor-alerts-2min')
--           THEN 'SELECT public.check_sla_alert_events();'
--         WHEN v = (SELECT jobid FROM cron.job WHERE jobname='automations-time-inactive-15min')
--           THEN 'SELECT public.run_automation_time_inactive();'
--         ELSE 'SELECT public.run_followup_sequences(100);' END);
--     END LOOP;
--   END $r$;
--   DROP FUNCTION IF EXISTS public.check_sla_alert_events_tick();
--   DROP FUNCTION IF EXISTS public.run_automation_time_inactive_tick();
--   DROP FUNCTION IF EXISTS public.run_followup_sequences_tick(integer);

-- ============================================================================
-- 1) Alertas de SLA gravados no servidor
-- ============================================================================
CREATE OR REPLACE FUNCTION public.check_sla_alert_events_tick()
RETURNS integer
LANGUAGE plpgsql
-- SECURITY INVOKER de propósito: set_config('role', ...) é proibido dentro de
-- SECURITY DEFINER.
SET search_path = public, pg_temp
AS $fn$
BEGIN
  PERFORM set_config('role', 'service_role', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  RETURN public.check_sla_alert_events();
END;
$fn$;

REVOKE ALL ON FUNCTION public.check_sla_alert_events_tick() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_sla_alert_events_tick() TO service_role;

COMMENT ON FUNCTION public.check_sla_alert_events_tick() IS
  'Tick do monitor de SLA no servidor (2026-12-08): declara o contexto de serviço '
  '(role + request.jwt.claim.role = service_role, locais à transação) e chama '
  'public.check_sla_alert_events(). Existe porque o pg_cron roda como postgres, sem '
  'JWT, e record_sla_alert recusa sessão sem auth.uid()/service_role.';

-- ============================================================================
-- 2) Automações por tempo de inatividade
-- ============================================================================
CREATE OR REPLACE FUNCTION public.run_automation_time_inactive_tick()
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $fn$
BEGIN
  PERFORM set_config('role', 'service_role', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  RETURN public.run_automation_time_inactive();
END;
$fn$;

REVOKE ALL ON FUNCTION public.run_automation_time_inactive_tick() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_automation_time_inactive_tick() TO service_role;

COMMENT ON FUNCTION public.run_automation_time_inactive_tick() IS
  'Tick das automações de tempo de inatividade (2026-12-08): declara o contexto de '
  'serviço e chama public.run_automation_time_inactive(), que exige service_role.';

-- ============================================================================
-- 3) Sequências de follow-up
-- ============================================================================
CREATE OR REPLACE FUNCTION public.run_followup_sequences_tick(p_limit integer DEFAULT 100)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $fn$
BEGIN
  PERFORM set_config('role', 'service_role', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  RETURN public.run_followup_sequences(greatest(1, least(coalesce(p_limit, 100), 1000)));
END;
$fn$;

REVOKE ALL ON FUNCTION public.run_followup_sequences_tick(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_followup_sequences_tick(integer) TO service_role;

COMMENT ON FUNCTION public.run_followup_sequences_tick(integer) IS
  'Tick das sequências de follow-up (2026-12-08): declara o contexto de serviço e '
  'chama public.run_followup_sequences(), que exige service_role. p_limit é limitado '
  'a 1..1000 para um erro de configuração não virar enxurrada de envios.';

-- ============================================================================
-- 4) Aponta os três jobs para os wrappers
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
      ('sla-monitor-alerts-2min',         'SELECT public.check_sla_alert_events_tick();'),
      ('automations-time-inactive-15min', 'SELECT public.run_automation_time_inactive_tick();'),
      ('followup-sequences-15min',        'SELECT public.run_followup_sequences_tick(100);')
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