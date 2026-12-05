-- PAR-078, parte 2 — o cron run_queue_rebalance continua falhando em 100% das
-- execuções mesmo entrando como service_role (20261129210100):
--
--   ERROR: permission denied for function resolve_contact_guard_actor
--
-- Causa: 20260930460000 fez REVOKE ALL ... FROM PUBLIC, anon, authenticated,
-- service_role nessa função interna. Com o job rodando como service_role, o gatilho
-- prevent_contact_assignee_hijack (SECURITY DEFINER, dono postgres) chega na guarda
-- sem EXECUTE e o rebalanceamento nunca completa.
--
-- Correção: devolve só o EXECUTE de service_role (sessão de backend, sem JWT). O
-- caminho de usuário (authenticated/anon) continua revogado; quem é service_role não
-- ganha nada novo, porque a guarda retorna NULL para ele de qualquer forma.
--
-- rollback:
--   REVOKE EXECUTE ON FUNCTION public.resolve_contact_guard_actor() FROM service_role;

GRANT EXECUTE ON FUNCTION public.resolve_contact_guard_actor() TO service_role
