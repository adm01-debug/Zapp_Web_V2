-- =====================================================================
-- Desfazer do 20261231132000_lote_politicas_acesso_ao_dado.sql
--
-- Volta cada politica que o lote trocou para o texto anterior. Politicas
-- que o lote apenas criou (sem versao anterior na main) sao removidas.
-- Nenhuma funcao, tabela, coluna ou dado e tocado.
-- =====================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

-- 1) authenticated sem papel nao le: volta a liberar para qualquer autenticado
DO $$
DECLARE
  v_tabela text;
BEGIN
  FOREACH v_tabela IN ARRAY ARRAY[
    'audio_memes','auto_close_config','away_messages','business_hours',
    'channel_routing_rules','chatbot_flows','csat_auto_config','custom_emojis',
    'products','queue_goals','queue_skill_requirements','queues',
    'sales_pipeline_stages','sla_configurations','stickers',
    'whatsapp_connection_queues','whatsapp_flows','whatsapp_groups',
    'whatsapp_templates','agent_presence','ai_model_prices','departments',
    'department_invites','number_reputation','playbooks','talkx_settings'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Authenticated users can read audio memes" ON public.%I', v_tabela);
  END LOOP;
END $$;

DROP POLICY IF EXISTS "Authenticated users can read audio memes" ON public.audio_memes;
DROP POLICY IF EXISTS "Authenticated users can view auto-close config" ON public.auto_close_config;
DROP POLICY IF EXISTS "Authenticated users can view away messages" ON public.away_messages;
DROP POLICY IF EXISTS "Authenticated users can view business hours" ON public.business_hours;
DROP POLICY IF EXISTS "Authenticated can view routing rules" ON public.channel_routing_rules;
DROP POLICY IF EXISTS "Authenticated can view chatbot flows" ON public.chatbot_flows;
DROP POLICY IF EXISTS "Authenticated can view csat config" ON public.csat_auto_config;
DROP POLICY IF EXISTS "Authenticated users can view custom emojis" ON public.custom_emojis;
DROP POLICY IF EXISTS "Authenticated users can view products" ON public.products;
DROP POLICY IF EXISTS "Authenticated users can view queue goals" ON public.queue_goals;
DROP POLICY IF EXISTS "Authenticated can view queue skills" ON public.queue_skill_requirements;
DROP POLICY IF EXISTS "Authenticated users can view queues" ON public.queues;
DROP POLICY IF EXISTS "Authenticated can view pipeline stages" ON public.sales_pipeline_stages;
DROP POLICY IF EXISTS "Authenticated users can view SLA configurations" ON public.sla_configurations;
DROP POLICY IF EXISTS "Authenticated users can view stickers" ON public.stickers;
DROP POLICY IF EXISTS "Authenticated can view connection queues" ON public.whatsapp_connection_queues;
DROP POLICY IF EXISTS "Authenticated can view whatsapp flows" ON public.whatsapp_flows;
DROP POLICY IF EXISTS "Authenticated users can view whatsapp groups" ON public.whatsapp_groups;
DROP POLICY IF EXISTS "Authenticated users can view templates" ON public.whatsapp_templates;
DROP POLICY IF EXISTS "Authenticated can read all presence" ON public.agent_presence;
DROP POLICY IF EXISTS authenticated_read_ai_model_prices ON public.ai_model_prices;
DROP POLICY IF EXISTS departments_select ON public.departments;
DROP POLICY IF EXISTS dept_invites_select_authenticated ON public.department_invites;
DROP POLICY IF EXISTS "Authenticated can view reputation" ON public.number_reputation;
DROP POLICY IF EXISTS "Authenticated can view playbooks" ON public.playbooks;
DROP POLICY IF EXISTS authenticated_read_talkx_settings ON public.talkx_settings;

-- (politicas anteriores da main: mesma liberacao, mesmo nome nas tabelas de catalogo)
CREATE POLICY "Authenticated users can read audio memes" ON public.audio_memes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can view auto-close config" ON public.auto_close_config FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can view away messages" ON public.away_messages FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can view business hours" ON public.business_hours FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can view routing rules" ON public.channel_routing_rules FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can view chatbot flows" ON public.chatbot_flows FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can view csat config" ON public.csat_auto_config FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can view custom emojis" ON public.custom_emojis FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can view products" ON public.products FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can view queue goals" ON public.queue_goals FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can view queue skills" ON public.queue_skill_requirements FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can view queues" ON public.queues FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can view pipeline stages" ON public.sales_pipeline_stages FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can view SLA configurations" ON public.sla_configurations FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can view stickers" ON public.stickers FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can view connection queues" ON public.whatsapp_connection_queues FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can view whatsapp flows" ON public.whatsapp_flows FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can view whatsapp groups" ON public.whatsapp_groups FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can view templates" ON public.whatsapp_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can read all presence" ON public.agent_presence FOR SELECT TO authenticated USING (true);
CREATE POLICY authenticated_read_ai_model_prices ON public.ai_model_prices FOR SELECT TO authenticated USING (true);
CREATE POLICY departments_select ON public.departments FOR SELECT TO authenticated USING (true);
CREATE POLICY dept_invites_select_authenticated ON public.department_invites FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can view reputation" ON public.number_reputation FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can view playbooks" ON public.playbooks FOR SELECT TO authenticated USING (true);
CREATE POLICY authenticated_read_talkx_settings ON public.talkx_settings FOR SELECT TO authenticated USING (true);

-- 2) mensagem de teste do monitoramento: o lote criou a policy; volta a nao existir
DROP POLICY IF EXISTS "Admins can delete monitoring test messages" ON public.messages;

-- 3) playbooks e reputacao: volta a liberar para qualquer autenticado
DROP POLICY IF EXISTS "Admins can view playbooks" ON public.playbooks;
CREATE POLICY "Authenticated can view playbooks" ON public.playbooks FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins can view reputation" ON public.number_reputation;
CREATE POLICY "Authenticated can view reputation" ON public.number_reputation FOR SELECT TO authenticated USING (true);

-- 4) mensagens do canal de equipe: volta a exigir vinculo (admin deixa de ler)
DROP POLICY IF EXISTS "Members can view conversation messages" ON public.team_messages;
CREATE POLICY "Members can view conversation messages" ON public.team_messages
FOR SELECT TO authenticated
USING (public.is_team_conversation_member(auth.uid(), conversation_id));

-- 5) midia do WhatsApp: voltam as tres politicas anteriores
DROP POLICY IF EXISTS "whatsapp media readable via visible message" ON storage.objects;
DROP POLICY IF EXISTS "Users can read assigned whatsapp media" ON storage.objects;
DROP POLICY IF EXISTS "Users can read assigned audio messages" ON storage.objects;
CREATE POLICY "WhatsApp media readable by authenticated" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id IN ('whatsapp-media','audio-messages'));
CREATE POLICY "Users can read assigned whatsapp media" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'whatsapp-media');
CREATE POLICY "Users can read assigned audio messages" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'audio-messages');

-- 6) copilot: volta a liberar para qualquer autenticado
DO $$
DECLARE
  v_reg record;
BEGIN
  FOR v_reg IN
    SELECT * FROM (VALUES
      ('copilot_outcomes_select','copilot_outcomes'),
      ('copilot_objection_catalog_select','copilot_objection_catalog'),
      ('copilot_usage_select','copilot_usage'),
      ('copilot_seller_settings_select','copilot_seller_settings'),
      ('copilot_help_requests_select','copilot_help_requests'),
      ('copilot_learning_moments_select','copilot_learning_moments'),
      ('copilot_conversation_scores_select','copilot_conversation_scores')
    ) AS t(pol, tab)
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_reg.pol, v_reg.tab);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (true)', v_reg.pol, v_reg.tab);
  END LOOP;
END $$;

-- 7) figurinhas: volta a liberacao total da tabela e dos buckets
DROP POLICY IF EXISTS "stickers shared or own read" ON public.stickers;
DROP POLICY IF EXISTS "stickers owner write" ON public.stickers;
CREATE POLICY "Authenticated users can view stickers" ON public.stickers FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert stickers" ON public.stickers FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update stickers" ON public.stickers FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated users can delete stickers" ON public.stickers FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "stickers read shared folder or own" ON storage.objects;
DROP POLICY IF EXISTS "stickers owner upload" ON storage.objects;
DROP POLICY IF EXISTS "stickers owner update" ON storage.objects;
CREATE POLICY "Anyone can view stickers" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'stickers');
CREATE POLICY "Auth upload stickers owned" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'stickers' AND (is_admin_or_supervisor(auth.uid()) OR (storage.foldername(name))[1] = auth.uid()::text));
CREATE POLICY "Users can update own stickers" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'stickers' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'stickers' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "custom-emojis read own" ON storage.objects;
DROP POLICY IF EXISTS "custom-emojis owner upload" ON storage.objects;
DROP POLICY IF EXISTS "custom-emojis owner update" ON storage.objects;
CREATE POLICY "Public read for custom emojis" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'custom-emojis');
CREATE POLICY "Auth upload custom emojis owned" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'custom-emojis' AND (is_admin_or_supervisor(auth.uid()) OR (storage.foldername(name))[1] = auth.uid()::text));
CREATE POLICY "Users can update own custom emojis" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'custom-emojis' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'custom-emojis' AND (storage.foldername(name))[1] = auth.uid()::text);

-- o indice idx_stickers_owner_id fica: so ajuda, nao muda comportamento
COMMIT;
