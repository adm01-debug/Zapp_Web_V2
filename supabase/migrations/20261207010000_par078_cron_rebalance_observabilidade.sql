-- PAR-078: observabilidade do rebalanceamento automatico de fila.
--
-- Causa: o painel de reatribuicao (src/components/inbox/AgentReassignmentPanel.tsx)
-- afirma ao usuario "Automatico: a cada 5 minutos", mas nada prova que o job
-- pg_cron "run_queue_rebalance" esta mesmo executando. O painel de
-- observabilidade (admin_cron_jobs_permitidos) tambem nao lista esse job, entao
-- quando ele falhou 288/288 em 24h com "authentication_required" o problema
-- ficou invisivel.
--
-- Correcao: RPC de leitura das execucoes, no mesmo contrato do helper irmao
-- public.talkx_engine_cron_runs (trava de papel no corpo, nao na ACL), com
-- search_path fixo e EXECUTE so para authenticated e service_role.
--
-- Nota (07/12/2026): a correcao do PROPRIO job (o tick que falhava com
-- authentication_required) vem na 20261204240000_run_queue_rebalance_tick
-- (PR #3726), que troca o comando por um wrapper SECURITY INVOKER e declara o
-- contexto de service_role ANTES de entrar na funcao SECURITY DEFINER. Uma
-- tentativa anterior (20261129210100) fazia `EXECUTE 'SET LOCAL ROLE ...'` dentro
-- de bloco DO e por isso NAO funcionaria: run_queue_rebalance() e SECURITY
-- DEFINER e o Postgres recusa com "cannot set parameter role within
-- security-definer function". Aquela migration foi removida sem ter sido
-- aplicada em producao. Esta aqui so observa o resultado.

CREATE OR REPLACE FUNCTION public.queue_rebalance_cron_runs(p_limit integer DEFAULT 20)
RETURNS TABLE(
  runid bigint,
  jobid bigint,
  status text,
  return_message text,
  start_time timestamptz,
  end_time timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_jobid bigint;
  v_limit integer;
BEGIN
  IF NOT (public.is_admin_or_supervisor(auth.uid()) OR COALESCE(auth.role(), '') = 'service_role') THEN
    RAISE EXCEPTION 'admin_required' USING ERRCODE = '42501';
  END IF;

  v_limit := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 200);

  IF to_regclass('cron.job') IS NOT NULL THEN
    EXECUTE 'SELECT jobid FROM cron.job WHERE jobname = ''run_queue_rebalance'' LIMIT 1' INTO v_jobid;
  END IF;
  IF v_jobid IS NULL OR to_regclass('cron.job_run_details') IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY EXECUTE format(
    'SELECT runid, jobid, status, return_message, start_time, end_time
       FROM cron.job_run_details
      WHERE jobid = %L
      ORDER BY start_time DESC NULLS LAST, runid DESC
      LIMIT %s',
    v_jobid, v_limit
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.queue_rebalance_cron_runs(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.queue_rebalance_cron_runs(integer) TO authenticated, service_role;

-- O job passa a aparecer no painel de observabilidade de cron.
CREATE OR REPLACE FUNCTION public.admin_cron_jobs_permitidos()
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog
AS $function$
  SELECT ARRAY[
    'ai-jobs-tick-1min',
    'avatars-refresh',
    'connection-health-check',
    'expire-stale-agent-presence',
    'gmail-incremental-sync',
    'multiplix-send-trigger',
    'run_queue_rebalance',
    'searchbox-budget-alert',
    'talkx-scheduler-1min',
    'tasks-notify-due'
  ]::text[];
$function$;