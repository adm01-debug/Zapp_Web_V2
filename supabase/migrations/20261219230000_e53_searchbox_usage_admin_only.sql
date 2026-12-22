-- E53 — o card "Sessões Search Box / 500" usa a view `searchbox_usage_daily` para
-- mostrar o consumo diário do Search Box no painel admin.
--
-- PROBLEMA: a view nasceu (E52) com `REVOKE ALL FROM PUBLIC, anon` + `GRANT SELECT
-- TO authenticated`, mas a coluna que ela lê (`audit_logs`) é admin-only por RLS.
-- Com `security_invoker = true` (que é o ponto da view: não atravessar RLS), o
-- SELECT de um `authenticated` comum devolve zero linhas em silencio — a tela do
-- admin mostraria "nenhuma sessão" com sessões acontecendo. A view estava exposta
-- a todo `authenticated` sem policy propria e sem RLS habilitada.
--
-- CORRECAO: mesma porta da aba de consultas da telemetria. Habilita RLS na view
-- (suportado desde Postgres 15) e deixa passar so admin/supervisor, reusando
-- `public.is_admin_or_supervisor(auth.uid())` — SECURITY DEFINER, ja usado nas
-- policies de `audit_logs`. Nenhum dado novo e exposto, nenhum grant e retirado.
--
-- Rollback:
--   DROP POLICY IF EXISTS searchbox_usage_daily_admin_only ON public.searchbox_usage_daily;
--   ALTER VIEW public.searchbox_usage_daily DISABLE ROW LEVEL SECURITY;

ALTER VIEW public.searchbox_usage_daily ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS searchbox_usage_daily_admin_only ON public.searchbox_usage_daily;

CREATE POLICY searchbox_usage_daily_admin_only
  ON public.searchbox_usage_daily
  FOR SELECT
  TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));