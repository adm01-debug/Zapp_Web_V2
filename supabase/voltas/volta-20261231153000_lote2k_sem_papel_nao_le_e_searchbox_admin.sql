-- Desfazer de supabase/migrations/20261231153000_lote2k_sem_papel_nao_le_e_searchbox_admin.sql
-- Devolve as 23 policies de leitura com USING (true) e tira a policy do searchbox.
BEGIN;
SET LOCAL lock_timeout = '5s';

DROP POLICY IF EXISTS "Authenticated users can read audio memes" ON public.audio_memes;
CREATE POLICY "Authenticated users can read audio memes" ON public.audio_memes FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can view auto-close config" ON public.auto_close_config;
CREATE POLICY "Authenticated users can view auto-close config" ON public.auto_close_config FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can view away messages" ON public.away_messages;
CREATE POLICY "Authenticated users can view away messages" ON public.away_messages FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can view business hours" ON public.business_hours;
CREATE POLICY "Authenticated users can view business hours" ON public.business_hours FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated can view routing rules" ON public.channel_routing_rules;
CREATE POLICY "Authenticated can view routing rules" ON public.channel_routing_rules FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated can view chatbot flows" ON public.chatbot_flows;
CREATE POLICY "Authenticated can view chatbot flows" ON public.chatbot_flows FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated can view csat config" ON public.csat_auto_config;
CREATE POLICY "Authenticated can view csat config" ON public.csat_auto_config FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can view custom emojis" ON public.custom_emojis;
CREATE POLICY "Authenticated users can view custom emojis" ON public.custom_emojis FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can view products" ON public.products;
CREATE POLICY "Authenticated users can view products" ON public.products FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can view queue goals" ON public.queue_goals;
CREATE POLICY "Authenticated users can view queue goals" ON public.queue_goals FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated can view queue skills" ON public.queue_skill_requirements;
CREATE POLICY "Authenticated can view queue skills" ON public.queue_skill_requirements FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can view queues" ON public.queues;
CREATE POLICY "Authenticated users can view queues" ON public.queues FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated can view pipeline stages" ON public.sales_pipeline_stages;
CREATE POLICY "Authenticated can view pipeline stages" ON public.sales_pipeline_stages FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can view SLA configurations" ON public.sla_configurations;
CREATE POLICY "Authenticated users can view SLA configurations" ON public.sla_configurations FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can view stickers" ON public.stickers;
CREATE POLICY "Authenticated users can view stickers" ON public.stickers FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated can view connection queues" ON public.whatsapp_connection_queues;
CREATE POLICY "Authenticated can view connection queues" ON public.whatsapp_connection_queues FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated can view whatsapp flows" ON public.whatsapp_flows;
CREATE POLICY "Authenticated can view whatsapp flows" ON public.whatsapp_flows FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can view whatsapp groups" ON public.whatsapp_groups;
CREATE POLICY "Authenticated users can view whatsapp groups" ON public.whatsapp_groups FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can view templates" ON public.whatsapp_templates;
CREATE POLICY "Authenticated users can view templates" ON public.whatsapp_templates FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated can read all presence" ON public.agent_presence;
CREATE POLICY "Authenticated can read all presence" ON public.agent_presence FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS authenticated_read_ai_model_prices ON public.ai_model_prices;
CREATE POLICY authenticated_read_ai_model_prices ON public.ai_model_prices FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS departments_select ON public.departments;
CREATE POLICY departments_select ON public.departments FOR SELECT TO authenticated USING (true);
-- A 2K trocou dept_invites_select_authenticated por USING (user_has_any_app_role());
-- o estado anterior desta tabela (20261114121000_department_invites_restringe_select)
-- e a policy de admin, NAO USING (true) aberto. O desfazer volta para ela.
DROP POLICY IF EXISTS dept_invites_select_authenticated ON public.department_invites;
DROP POLICY IF EXISTS "dept_invites_select_admin" ON public.department_invites;
CREATE POLICY "dept_invites_select_admin" ON public.department_invites
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "Authenticated can view reputation" ON public.number_reputation;
CREATE POLICY "Authenticated can view reputation" ON public.number_reputation FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated can view playbooks" ON public.playbooks;
CREATE POLICY "Authenticated can view playbooks" ON public.playbooks FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS authenticated_read_talkx_settings ON public.talkx_settings;
CREATE POLICY authenticated_read_talkx_settings ON public.talkx_settings FOR SELECT TO authenticated USING (true);
-- searchbox_usage_daily e uma VIEW (relkind='v', medido em producao): a view nao
-- tem RLS (Postgres recusa ENABLE ROW LEVEL SECURITY em view) e o estado anterior
-- tem `security_invoker = true`, sem security_barrier. O grant anterior e
-- SELECT para authenticated (o 2K tirou esse mesmo grant da authenticated e o deu
-- ao service_role); service_role ja era do estado anterior, nao se toca.
ALTER VIEW public.searchbox_usage_daily SET (security_invoker = true);
ALTER VIEW public.searchbox_usage_daily RESET (security_barrier);
GRANT SELECT ON public.searchbox_usage_daily TO authenticated;

DROP FUNCTION IF EXISTS public.user_has_any_app_role();
COMMIT;
