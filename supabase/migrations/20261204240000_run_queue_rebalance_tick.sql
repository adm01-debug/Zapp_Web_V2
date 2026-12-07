-- 20261204240000_run_queue_rebalance_tick
-- O job 'run_queue_rebalance' (jobid 43, */5) falhou 1.534 vezes entre 29/11 08:40
-- e 05/12 23:25 com:
--   ERROR:  authentication_required
--   CONTEXT: PL/pgSQL function resolve_contact_guard_actor() line 41 at RAISE
--            PL/pgSQL function prevent_contact_assignee_hijack() line 3
-- (medido em producao, leitura: cron.job_run_details).
--
-- CAUSA. public.resolve_contact_guard_actor() so libera quem tem JWT, OU papel
-- service_role (claim E papel de banco), OU SESSION_USER superusuario. O pg_cron
-- roda este job como 'postgres', e em Supabase postgres NAO e superusuario
-- (select rolsuper from pg_roles where rolname='postgres' -> false) e nao tem JWT.
-- Entao, toda vez que reassign_absent_agents() realmente tem algo para reatribuir,
-- o trigger prevent_contact_assignee_hijack dispara, o guard recusa e a rodada
-- INTEIRA falha. As falhas pararam em 05/12 porque deixou de haver atendente
-- ausente com conversa — nao porque o defeito foi corrigido. Ele esta latente.
--
-- POR QUE NAO DA PARA DECLARAR O CONTEXTO DENTRO DE run_queue_rebalance: ela e
-- SECURITY DEFINER, e o Postgres recusa:
--   ERROR: cannot set parameter "role" within security-definer function
-- (reproduzido em Postgres 16 descartavel nesta sessao).
--
-- CORRECAO. Um wrapper SECURITY INVOKER declara o contexto de servico ANTES de
-- entrar na funcao SECURITY DEFINER, e o job passa a chamar o wrapper. Provado no
-- mesmo Postgres descartavel, com a cadeia guard + trigger reproduzida:
--   usuario nao-superuser sem JWT, chamada direta -> ERROR authentication_required
--   mesmo usuario, via wrapper INVOKER            -> 1 linha reatribuida
--   papel que NAO e membro de service_role        -> ERROR permission denied to
--                                                    set role "service_role"
-- Ou seja, o wrapper nao abre caminho de escalada: quem nao pode assumir
-- service_role nao passa por ele. Em producao, pg_has_role('postgres',
-- 'service_role','MEMBER') = true e o mesmo para authenticated/anon = false.
--
-- O guard, o trigger e run_queue_rebalance NAO mudam. cron.alter_job (em vez de
-- unschedule+schedule) preserva o dono e a agenda do job.
--
-- rollback:
--   DO $r$ DECLARE v bigint; BEGIN
--     SELECT jobid INTO v FROM cron.job WHERE jobname = 'run_queue_rebalance';
--     IF v IS NOT NULL THEN
--       PERFORM cron.alter_job(v, command => 'SELECT public.run_queue_rebalance();');
--     END IF;
--   END $r$;
--   DROP FUNCTION IF EXISTS public.run_queue_rebalance_tick();

CREATE OR REPLACE FUNCTION public.run_queue_rebalance_tick()
RETURNS jsonb
LANGUAGE plpgsql
-- SECURITY INVOKER de proposito: set_config('role', ...) e proibido dentro de
-- SECURITY DEFINER. Quem chama precisa poder assumir service_role por si.
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM set_config('role', 'service_role', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  RETURN public.run_queue_rebalance();
END;
$$;

REVOKE ALL ON FUNCTION public.run_queue_rebalance_tick() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_queue_rebalance_tick() TO service_role;

COMMENT ON FUNCTION public.run_queue_rebalance_tick() IS
  'Tick do rebalanceamento de filas (2026-12-07): declara o contexto de servico '
  '(role + request.jwt.claim.role = service_role, locais a transacao) e chama '
  'public.run_queue_rebalance(). Existe porque o guard resolve_contact_guard_actor '
  'recusa o pg_cron (postgres nao e superusuario e nao tem JWT) e set_config(''role'') '
  'e proibido dentro de SECURITY DEFINER. SECURITY INVOKER: quem nao pode assumir '
  'service_role recebe "permission denied to set role".';

DO $$
DECLARE
  v_jobid bigint;
BEGIN
  SELECT jobid INTO v_jobid FROM cron.job WHERE jobname = 'run_queue_rebalance';

  IF v_jobid IS NULL THEN
    RAISE EXCEPTION 'run_queue_rebalance: job nao encontrado no pg_cron';
  END IF;

  PERFORM cron.alter_job(v_jobid, command => 'SELECT public.run_queue_rebalance_tick();');
END $$;
