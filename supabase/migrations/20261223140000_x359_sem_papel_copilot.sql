-- authenticated_sem_papel_nao_le_complemento
-- Rollback: devolve as 7 politicas de SELECT de public.copilot_* ao USING (true).
-- Rollback (SQL executavel, na ordem):
--   DROP POLICY IF EXISTS copilot_outcomes_select ON public.copilot_outcomes;
--   CREATE POLICY copilot_outcomes_select ON public.copilot_outcomes FOR SELECT TO authenticated USING (true);
--   DROP POLICY IF EXISTS copilot_objection_catalog_select ON public.copilot_objection_catalog;
--   CREATE POLICY copilot_objection_catalog_select ON public.copilot_objection_catalog FOR SELECT TO authenticated USING (true);
--   DROP POLICY IF EXISTS copilot_usage_select ON public.copilot_usage;
--   CREATE POLICY copilot_usage_select ON public.copilot_usage FOR SELECT TO authenticated USING (true);
--   DROP POLICY IF EXISTS copilot_seller_settings_select ON public.copilot_seller_settings;
--   CREATE POLICY copilot_seller_settings_select ON public.copilot_seller_settings FOR SELECT TO authenticated USING (true);
--   DROP POLICY IF EXISTS copilot_help_requests_select ON public.copilot_help_requests;
--   CREATE POLICY copilot_help_requests_select ON public.copilot_help_requests FOR SELECT TO authenticated USING (true);
--   DROP POLICY IF EXISTS copilot_learning_moments_select ON public.copilot_learning_moments;
--   CREATE POLICY copilot_learning_moments_select ON public.copilot_learning_moments FOR SELECT TO authenticated USING (true);
--   DROP POLICY IF EXISTS copilot_conversation_scores_select ON public.copilot_conversation_scores;
--   CREATE POLICY copilot_conversation_scores_select ON public.copilot_conversation_scores FOR SELECT TO authenticated USING (true);
--
-- authenticated_sem_papel_nao_le_complemento
--
-- COMPLEMENTO do gate de 20261012151545_authenticated_sem_papel_nao_le.sql. As 7 tabelas
-- public.copilot_* nasceram depois daquele levantamento (20261030145126 / 20261031100000 /
-- 20261209160000) e repetiram o mesmo defeito: SELECT "TO authenticated USING (true)" numa tabela
-- com dados de vendedor (copilot_seller_settings, copilot_usage, copilot_conversation_scores).
-- Aqui a leitura passa a exigir papel de app, pelo mesmo helper public.user_has_any_app_role()
-- criado na migration do gate (esta migration depende dela: aplicar depois).
--
-- FICAM ABERTAS, de proposito (registrado, nao esquecimento):
--   public.talkx_suppression_reasons — catalogo global de motivos de supressao, sem dado de
--     usuario nem de operacao; o proprio hardening (20261112172000) reafirmou USING (true).
--   public.changelog_entries — notas de versao visiveis a qualquer pessoa logada, por design.
--   public.plans — catalogo comercial de planos, mostrado na tela de assinatura.
--
-- ESCOPO: exatamente 7 politicas SELECT de public.copilot_* com qual = true e papel authenticated.
-- Nenhum GRANT/papel de tabela muda aqui.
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

