-- LOTE DE BANCO 3: regras de acesso.
--
-- Um arquivo so, dividido em partes marcadas (">>> PARTE X" / "<<< PARTE X"): cada parte vem de
-- uma PR. Junto porque o caminho oficial de aplicacao (.github/workflows/db-migrate.yml) aceita uma
-- versao pendente por vez. Teste de cada parte: scripts/db-audit/parte-da-migration.sh.
--
-- Nao apaga linha de nenhuma tabela. Reaplicavel (ensaiado duas vezes sobre a estrutura real).
-- Rollback: a volta completa e ensaiada fica com o coordenador (estado anterior das funcoes,
-- politicas, permissoes e gatilhos tocados).
SET LOCAL lock_timeout = '5s';

-- >>> PARTE LEITURA_COM_PAPEL
-- PR #4570: leitura das tabelas de configuracao exige papel no app
-- (veio de 20261012151545_authenticated_sem_papel_nao_le.sql, 20261223140000_x359_sem_papel_copilot.sql)
-- As tabelas de configuracao e as do Copiloto passam a exigir papel atribuido em user_roles para
-- leitura. Quem tem papel (admin, supervisor, atendente) le exatamente o que lia.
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

REVOKE ALL ON FUNCTION public.user_has_any_app_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_has_any_app_role() TO authenticated;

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

DROP POLICY IF EXISTS "copilot_outcomes_select" ON public.copilot_outcomes;
CREATE POLICY "copilot_outcomes_select" ON public.copilot_outcomes
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "copilot_objection_catalog_select" ON public.copilot_objection_catalog;
CREATE POLICY "copilot_objection_catalog_select" ON public.copilot_objection_catalog
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "copilot_usage_select" ON public.copilot_usage;
CREATE POLICY "copilot_usage_select" ON public.copilot_usage
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "copilot_seller_settings_select" ON public.copilot_seller_settings;
CREATE POLICY "copilot_seller_settings_select" ON public.copilot_seller_settings
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "copilot_help_requests_select" ON public.copilot_help_requests;
CREATE POLICY "copilot_help_requests_select" ON public.copilot_help_requests
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "copilot_learning_moments_select" ON public.copilot_learning_moments;
CREATE POLICY "copilot_learning_moments_select" ON public.copilot_learning_moments
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "copilot_conversation_scores_select" ON public.copilot_conversation_scores;
CREATE POLICY "copilot_conversation_scores_select" ON public.copilot_conversation_scores
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

-- <<< PARTE LEITURA_COM_PAPEL

-- >>> PARTE PLAYBOOKS
-- PR #4389: leitura de playbooks e reputacao do numero para admin e supervisor
-- (veio de 20261217013000_sec15_playbooks_reputation_leitura_admin.sql)
-- Playbooks e reputacao do numero passam a ser lidos por admin e supervisor, o mesmo criterio que ja
-- vale para alterar. Fica depois de LEITURA_COM_PAPEL, que cuida das demais tabelas.
DROP POLICY IF EXISTS "Authenticated can view playbooks" ON public.playbooks;

DROP POLICY IF EXISTS "Admins can view playbooks" ON public.playbooks;

CREATE POLICY "Admins can view playbooks"
  ON public.playbooks
  FOR SELECT
  TO authenticated
  USING (public.is_admin_or_supervisor((SELECT auth.uid())));

DROP POLICY IF EXISTS "Authenticated can view reputation" ON public.number_reputation;

DROP POLICY IF EXISTS "Admins can view reputation" ON public.number_reputation;

CREATE POLICY "Admins can view reputation"
  ON public.number_reputation
  FOR SELECT
  TO authenticated
  USING (public.is_admin_or_supervisor((SELECT auth.uid())));

-- <<< PARTE PLAYBOOKS

-- >>> PARTE GMAIL_COLUNAS
-- PR #4547: colunas da conta Gmail lidas pelo app
-- (veio de 20261223160000_e004_gmail_tokens_por_coluna.sql)
-- O app le somente as colunas que usa da conta Gmail (as mesmas de get_own_gmail_accounts); as
-- demais ficam para as funcoes de servidor.
REVOKE SELECT ON public.gmail_accounts FROM anon;
REVOKE SELECT ON public.gmail_accounts FROM authenticated;

GRANT SELECT (
  id,
  user_id,
  email_address,
  is_active,
  sync_status,
  last_sync_at,
  last_error,
  token_expires_at,
  created_at,
  updated_at
) ON public.gmail_accounts TO authenticated;

COMMENT ON COLUMN public.gmail_accounts.access_token_encrypted IS
  'Cifrado; so service_role le. O papel authenticated nunca tem SELECT nesta coluna (E004, migration 20261223160000).';
COMMENT ON COLUMN public.gmail_accounts.refresh_token_encrypted IS
  'Cifrado; so service_role le. O papel authenticated nunca tem SELECT nesta coluna (E004, migration 20261223160000).';

-- <<< PARTE GMAIL_COLUNAS
