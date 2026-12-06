-- PAR-078 — o cron run_queue_rebalance falhava em 100% das execuções em produção
-- (288/288 nas 24h anteriores a 2026-12-01, cron.job_run_details):
--
--   ERROR: authentication_required
--   resolve_contact_guard_actor() <- prevent_contact_assignee_hijack()
--   <- UPDATE contacts SET assigned_to ... <- reassign_overloaded_agents()
--   <- run_queue_rebalance()
--
-- Causa: a guarda dos contatos só aceita backend sem usuário quando (a) o JWT e o
-- papel PostgreSQL são service_role, ou (b) a sessão é de superusuário. No Supabase
-- Cloud o papel `postgres` (dono dos jobs do pg_cron) NÃO é superusuário
-- (pg_roles.rolsuper = false), então o ramo (b) nunca vale lá; o replay/CI roda como
-- superusuário e por isso não pegou.
--
-- Correção: o comando do job entra pelo ramo (a), que já existe na guarda — sem
-- afrouxar a guarda. `SET LOCAL ROLE` vale só para a transação do bloco DO; quem não
-- é membro de service_role recebe "permission denied to set role".
-- Não muda função, tabela, policy nem grant: só o comando do job.
--
-- rollback:
--   SELECT cron.unschedule('run_queue_rebalance');
--   SELECT cron.schedule('run_queue_rebalance', '*/5 * * * *', $cron$SELECT public.run_queue_rebalance();$cron$);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('run_queue_rebalance')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'run_queue_rebalance');
    PERFORM cron.schedule(
      'run_queue_rebalance',
      '*/5 * * * *',
      $cron$DO $job$ BEGIN EXECUTE 'SET LOCAL ROLE service_role'; PERFORM pg_catalog.set_config('request.jwt.claims', '{"role":"service_role"}', true); PERFORM public.run_queue_rebalance(); END $job$;$cron$
    );
  ELSE
    RAISE NOTICE 'pg_cron ausente: run_queue_rebalance() fica sem agendamento.';
  END IF;
END;
$$;
