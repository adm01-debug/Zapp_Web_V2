-- E53 — o card "Sessões Search Box / 500" usa o consumo diário do Search Box no painel admin.
--
-- A view `public.searchbox_usage_daily` nasceu (E52) com `security_invoker = true` e
-- `GRANT SELECT TO authenticated`. Quem não é admin cai na RLS de `audit_logs`
-- (admin-only) e recebe zero linhas em silêncio: a tela mostraria "nenhuma sessão"
-- em vez de dizer que não tem permissão.
--
-- A primeira versão desta migration tentava `ALTER VIEW ... ENABLE ROW LEVEL SECURITY`,
-- que o PostgreSQL não suporta (RLS só existe em tabelas) — o replay local recusa:
-- "ALTER action ENABLE ROW SECURITY cannot be performed on relation ...".
--
-- CORREÇÃO (porta suportada): a view vira detalhe interno — nenhum cliente lê a view
-- diretamente. O painel chama `public.searchbox_usage_admin()`, função SECURITY DEFINER
-- que só atende admin/supervisor e lança 42501 para qualquer outro autenticado. As
-- funções internas do cron (`notify_searchbox_budget`, `searchbox_budget_alert_tick`)
-- rodam como dono e continuam lendo a view.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.searchbox_usage_admin();
--   REVOKE ALL ON public.searchbox_usage_daily FROM PUBLIC, anon;
--   GRANT SELECT ON public.searchbox_usage_daily TO authenticated;

REVOKE ALL ON public.searchbox_usage_daily FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.searchbox_usage_admin()
RETURNS TABLE (
  dia date,
  sessoes integer,
  degradacoes integer,
  ultimo_evento_em timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'permission denied for searchbox_usage_daily' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT v.dia, v.sessoes, v.degradacoes, v.ultimo_evento_em
  FROM public.searchbox_usage_daily v
  ORDER BY v.dia DESC;
END;
$$;

COMMENT ON FUNCTION public.searchbox_usage_admin() IS
  'E53: consumo diario do Searchbox para o painel admin. SECURITY DEFINER, admin/supervisor apenas; 42501 para os demais.';

REVOKE ALL ON FUNCTION public.searchbox_usage_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.searchbox_usage_admin() TO authenticated;
