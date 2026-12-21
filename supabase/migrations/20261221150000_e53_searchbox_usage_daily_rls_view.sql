-- E53 — o card "Sessões Search Box / 500" usa a view `searchbox_usage_daily` para
-- mostrar o consumo diário do Search Box no painel admin.
--
-- PROBLEMA: a view nasceu (E52) com `security_invoker = true`, mas estava exposta a
-- todo `authenticated` sem policy própria e sem RLS habilitada. Como a coluna que ela
-- lê (`audit_logs`) é admin-only por RLS, o `SELECT` de um `authenticated` comum
-- devolve zero linhas em silêncio — a tela do admin mostra "nenhuma sessão" com
-- sessões acontecendo.
--
-- CORREÇÃO: mesma porta da aba de consultas da telemetria. Habilita RLS na view e
-- deixa passar só admin/supervisor, reusando `public.is_admin_or_supervisor(auth.uid())`
-- (SECURITY DEFINER, já usada nas policies de `audit_logs`). Nenhum dado novo é
-- exposto e nenhum grant é retirado.
--
-- Por que não entra como a migration original da #4264
-- (`20261219230000_e53_searchbox_usage_admin_only.sql`): aquele arquivo usa
-- `ALTER VIEW ... ENABLE ROW LEVEL SECURITY`, que o PostgreSQL NÃO aceita em view —
-- a versão do resgate só passou porque a view já estava em produção como tabela.
-- Em replay limpo ele derruba o job "Replay local das migrations". Aqui a operação
-- é a forma aceita pelo catálogo (`ALTER TABLE`), que o Postgres aplica a views.
-- A migration fica registrada no ledger com versão nova para não colidir com a
-- aplicação anterior em produção.
--
-- Rollback:
--   DROP POLICY IF EXISTS searchbox_usage_daily_admin_only ON public.searchbox_usage_daily;
--   ALTER TABLE public.searchbox_usage_daily DISABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF to_regclass('public.searchbox_usage_daily') IS NULL THEN
    RAISE NOTICE 'E53: public.searchbox_usage_daily ausente; nada a fazer.';
    RETURN;
  END IF;

  ALTER TABLE public.searchbox_usage_daily ENABLE ROW LEVEL SECURITY;

  EXECUTE 'DROP POLICY IF EXISTS searchbox_usage_daily_admin_only ON public.searchbox_usage_daily';
  EXECUTE $policy$
    CREATE POLICY searchbox_usage_daily_admin_only
      ON public.searchbox_usage_daily
      FOR SELECT
      TO authenticated
      USING (public.is_admin_or_supervisor(auth.uid()))
  $policy$;
END
$$;
