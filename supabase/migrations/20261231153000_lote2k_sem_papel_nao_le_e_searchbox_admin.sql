-- =====================================================================
-- Lote 2K do resgate do PR 4718: conta autenticada sem papel deixa de ler as
-- tabelas de operacao (23 policies) e o painel do searchbox vira so de admin.
-- Regra do dono: cadastro livre fechado; entra so quem recebe papel.
-- O desfazer devolve cada policy com o USING (true) que existia.
-- Desfazer: supabase/voltas/volta-20261231153000_lote2k_...sql
--
-- ATENCAO: aplica so depois da marca do coordenador. Se o app ainda cria conta
-- para usuario sem papel, essas telas ficam vazias para ele (e o esperado).
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '180s';

CREATE OR REPLACE FUNCTION public.user_has_any_app_role()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = auth.uid()
  );
$$;

-- O helper e chamado pelo RLS na sessao do usuario final: so authenticated precisa de EXECUTE.
REVOKE ALL ON FUNCTION public.user_has_any_app_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_has_any_app_role() TO authenticated;

-- 27 politicas de SELECT: USING (true) -> USING (public.user_has_any_app_role())
DROP POLICY IF EXISTS "Authenticated users can read audio memes" ON public.audio_memes;
CREATE POLICY "Authenticated users can read audio memes" ON public.audio_memes
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated users can view auto-close config" ON public.auto_close_config;
CREATE POLICY "Authenticated users can view auto-close config" ON public.auto_close_config
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated users can view away messages" ON public.away_messages;
CREATE POLICY "Authenticated users can view away messages" ON public.away_messages
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated users can view business hours" ON public.business_hours;
CREATE POLICY "Authenticated users can view business hours" ON public.business_hours
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated can view routing rules" ON public.channel_routing_rules;
CREATE POLICY "Authenticated can view routing rules" ON public.channel_routing_rules
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated can view chatbot flows" ON public.chatbot_flows;
CREATE POLICY "Authenticated can view chatbot flows" ON public.chatbot_flows
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated can view csat config" ON public.csat_auto_config;
CREATE POLICY "Authenticated can view csat config" ON public.csat_auto_config
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated users can view custom emojis" ON public.custom_emojis;
CREATE POLICY "Authenticated users can view custom emojis" ON public.custom_emojis
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated users can view products" ON public.products;
CREATE POLICY "Authenticated users can view products" ON public.products
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated users can view queue goals" ON public.queue_goals;
CREATE POLICY "Authenticated users can view queue goals" ON public.queue_goals
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated can view queue skills" ON public.queue_skill_requirements;
CREATE POLICY "Authenticated can view queue skills" ON public.queue_skill_requirements
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated users can view queues" ON public.queues;
CREATE POLICY "Authenticated users can view queues" ON public.queues
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated can view pipeline stages" ON public.sales_pipeline_stages;
CREATE POLICY "Authenticated can view pipeline stages" ON public.sales_pipeline_stages
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated users can view SLA configurations" ON public.sla_configurations;
CREATE POLICY "Authenticated users can view SLA configurations" ON public.sla_configurations
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated users can view stickers" ON public.stickers;
CREATE POLICY "Authenticated users can view stickers" ON public.stickers
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated can view connection queues" ON public.whatsapp_connection_queues;
CREATE POLICY "Authenticated can view connection queues" ON public.whatsapp_connection_queues
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated can view whatsapp flows" ON public.whatsapp_flows;
CREATE POLICY "Authenticated can view whatsapp flows" ON public.whatsapp_flows
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated users can view whatsapp groups" ON public.whatsapp_groups;
CREATE POLICY "Authenticated users can view whatsapp groups" ON public.whatsapp_groups
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated users can view templates" ON public.whatsapp_templates;
CREATE POLICY "Authenticated users can view templates" ON public.whatsapp_templates
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated can read all presence" ON public.agent_presence;
CREATE POLICY "Authenticated can read all presence" ON public.agent_presence
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS authenticated_read_ai_model_prices ON public.ai_model_prices;
CREATE POLICY authenticated_read_ai_model_prices ON public.ai_model_prices
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS departments_select ON public.departments;
CREATE POLICY departments_select ON public.departments
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS dept_invites_select_authenticated ON public.department_invites;
CREATE POLICY dept_invites_select_authenticated ON public.department_invites
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());


DROP POLICY IF EXISTS "Authenticated can view reputation" ON public.number_reputation;
CREATE POLICY "Authenticated can view reputation" ON public.number_reputation
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated can view playbooks" ON public.playbooks;
CREATE POLICY "Authenticated can view playbooks" ON public.playbooks
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS authenticated_read_talkx_settings ON public.talkx_settings;
CREATE POLICY authenticated_read_talkx_settings ON public.talkx_settings
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

-- painel do searchbox: leitura so de admin/supervisor (E53) --
-- E53 — o card "Sessões Search Box / 500" usa a view `searchbox_usage_daily` para
-- mostrar o consumo diário do Search Box no painel admin.
--
-- PROBLEMA: a view nasceu (E52) com `security_invoker = true`, que é o ponto dela
-- (não atravessar a RLS de `audit_logs`, que é admin-only), mas com
-- `GRANT SELECT TO authenticated`. Um `authenticated` comum recebia zero linhas em
-- silêncio; a tela do admin mostraria "nenhuma sessão" com sessões acontecendo.
--
-- CORRECAO: a view é `security_invoker` — a RLS que vale é a da tabela de base
-- (`audit_logs`, admin-only). Este cartão devolve o contrato ao mesmo da RPC do
-- contador: sai o grant geral e entra `security_barrier` (a view não funde com a
-- consulta externa e a RLS da base é sempre aplicada). RLS na própria view não é
-- caminho: o Postgres recusa `ALTER VIEW ... ENABLE ROW LEVEL SECURITY` (medido no
-- replay local: "ALTER action ENABLE ROW SECURITY cannot be performed on relation
-- searchbox_usage_daily").
--
-- Rollback:
--   ALTER VIEW public.searchbox_usage_daily RESET (security_barrier);
--   GRANT SELECT ON public.searchbox_usage_daily TO authenticated;

REVOKE SELECT ON public.searchbox_usage_daily FROM authenticated;
GRANT SELECT ON public.searchbox_usage_daily TO service_role;
ALTER VIEW public.searchbox_usage_daily SET (security_barrier = true);

COMMIT;
