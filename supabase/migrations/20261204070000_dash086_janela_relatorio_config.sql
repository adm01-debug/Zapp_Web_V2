-- DASH-086 — o relatório agendado passa a usar as MESMAS RPCs do Dashboard
-- (`dashboard_kpi`, `dashboard_contact_counts`, `dashboard_leaderboard`,
-- `sentiment_trend`), em vez de recalcular os números por conta própria com
-- leitura sem paginação, janela fixa de 7 dias e defaults `|| 50`/`|| 3`.
--
-- As RPCs não são SECURITY DEFINER: decidem o que o chamador enxerga pelo
-- `auth.uid()` (staff vê a operação inteira; agente vê só o que é dele). O
-- `service_role` não tem usuário e o KPI voltaria zerado. Por isso a Edge
-- monta um cliente com escopo do DONO da config em `owner_user_id` — coluna
-- derivada (nunca informada pela UI), preenchida por trigger.

ALTER TABLE public.scheduled_report_configs
  ADD COLUMN IF NOT EXISTS owner_user_id uuid;

CREATE OR REPLACE FUNCTION public.scheduled_report_configs_set_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  SELECT p.user_id INTO NEW.owner_user_id
  FROM public.profiles p
  WHERE p.id = NEW.created_by
  LIMIT 1;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.scheduled_report_configs_set_owner() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_scheduled_report_configs_owner ON public.scheduled_report_configs;
CREATE TRIGGER trg_scheduled_report_configs_owner
  BEFORE INSERT OR UPDATE OF created_by ON public.scheduled_report_configs
  FOR EACH ROW EXECUTE FUNCTION public.scheduled_report_configs_set_owner();

-- Backfill das configs existentes.
UPDATE public.scheduled_report_configs c
   SET owner_user_id = p.user_id
  FROM public.profiles p
 WHERE p.id = c.created_by
   AND c.owner_user_id IS DISTINCT FROM p.user_id;

COMMENT ON COLUMN public.scheduled_report_configs.owner_user_id IS
  'DASH-086: usuário (auth.users.id) dono da config; a Edge usa o escopo dele nas RPCs do Dashboard. Derivado de created_by por trigger.';
