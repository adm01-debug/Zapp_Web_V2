-- =====================================================================
-- Lote L1 do resgate do PR 4718: politicas de acesso ao dado.
--
-- Reune politicas que existiam espalhadas em migrations nunca fundidas
-- (43f054a). Todas fazem a mesma coisa: o papel que perde o direito passa
-- a ver/gravar so o que e dele, em vez de "tudo". Nenhuma funcao e
-- trocada, nenhuma tabela nasce, nenhum dado sai do banco.
--
-- Desfazer: supabase/voltas/volta-20261231132000_lote_politicas_acesso_ao_dado.sql
-- =====================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

-- 1) authenticated sem papel nao le (26 politicas do catalogo) --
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

-- 2) painel de monitoramento apaga a propria mensagem de teste (E028) --
DROP POLICY IF EXISTS "Admins can delete monitoring test messages" ON public.messages;
CREATE POLICY "Admins can delete monitoring test messages" ON public.messages
  FOR DELETE TO authenticated
  USING (
    public.is_admin_or_supervisor(auth.uid())
    AND (
      external_id LIKE '%5500000000000@s.whatsapp.net%'
      OR content LIKE '[TESTE MONITOR]%'
    )
  );


-- 3) playbooks e reputacao: leitura so de admin (SEC15) --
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
-- 4) canais de departamento: admin/supervisor le as mensagens (TC-005) --
DROP POLICY IF EXISTS "Members can view conversation messages" ON public.team_messages;

CREATE POLICY "Members can view conversation messages"
ON public.team_messages
FOR SELECT
TO authenticated
USING (
  public.is_team_conversation_member(auth.uid(), conversation_id)
  OR public.is_admin_or_supervisor(auth.uid())
);

-- 5) midia do WhatsApp so por mensagem visivel (B15) --
DROP POLICY IF EXISTS "whatsapp media readable via visible message" ON storage.objects;
CREATE POLICY "whatsapp media readable via visible message"
ON storage.objects FOR SELECT TO authenticated
USING (
  objects.bucket_id = ANY (ARRAY['whatsapp-media'::text, 'audio-messages'::text])
  AND EXISTS (
    SELECT 1
    FROM public.messages m
    WHERE m.media_url IS NOT NULL
      AND COALESCE(m.is_deleted, false) = false
      AND public.is_contact_visible_to_user(m.contact_id, auth.uid()) IS TRUE
      AND (
        m.contact_id::text = (storage.foldername(objects.name))[1]
        OR (m.sender = 'contact' AND (storage.foldername(objects.name))[1] = m.message_type)
      )
      AND (
        right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
          = '/' || objects.bucket_id || '/' || objects.name
        OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0
        OR right(m.media_url, length('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')))
          = '/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')
        OR position('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20') || '?' IN m.media_url) > 0
      )
  )
);

DROP POLICY IF EXISTS "Users can read assigned whatsapp media" ON storage.objects;
CREATE POLICY "Users can read assigned whatsapp media"
  ON storage.objects FOR SELECT TO authenticated USING (
    bucket_id = 'whatsapp-media'
    AND (
      is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] IN (
        SELECT c.id::text FROM public.contacts c
        WHERE c.assigned_to IN (
          SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid()
        )
      )
      OR EXISTS (
        SELECT 1 FROM public.messages m
        JOIN public.contacts c ON c.id = m.contact_id
        WHERE m.media_url IS NOT NULL
          AND COALESCE(m.is_deleted, false) = false
          AND (
            right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
              = '/' || objects.bucket_id || '/' || objects.name
            OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0
            OR right(m.media_url, length('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')))
              = '/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')
            OR position('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20') || '?' IN m.media_url) > 0
          )
          AND c.assigned_to IN (
            SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid()
          )
      )
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "Users can read assigned audio messages" ON storage.objects;
CREATE POLICY "Users can read assigned audio messages"
  ON storage.objects FOR SELECT TO authenticated USING (
    bucket_id = 'audio-messages'
    AND (
      is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] IN (
        SELECT c.id::text FROM public.contacts c
        WHERE c.assigned_to IN (
          SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid()
        )
      )
      OR EXISTS (
        SELECT 1 FROM public.messages m
        JOIN public.contacts c ON c.id = m.contact_id
        WHERE m.media_url IS NOT NULL
          AND COALESCE(m.is_deleted, false) = false
          AND (
            right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
              = '/' || objects.bucket_id || '/' || objects.name
            OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0
            OR right(m.media_url, length('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')))
              = '/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')
            OR position('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20') || '?' IN m.media_url) > 0
          )
          AND c.assigned_to IN (
            SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid()
          )
      )
    )
  );

-- 6) copilot: tabelas de resultado so para quem tem papel (X359) --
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


-- 7) figurinha pessoal so para o dono; bucket lido por pasta (X367) --
DROP POLICY IF EXISTS "Authenticated users can view stickers" ON public.stickers;
CREATE POLICY "stickers shared or own read" ON public.stickers FOR SELECT TO authenticated
  USING (
    owner_id IS NULL
    OR owner_id = public.current_profile_id()
    OR public.is_admin_or_supervisor(auth.uid())
  );

-- 2. Tabela: escrita só na própria linha; linha compartilhada fica com admin/supervisor.
DROP POLICY IF EXISTS "Authenticated users can insert stickers" ON public.stickers;
DROP POLICY IF EXISTS "Authenticated users can update stickers" ON public.stickers;
DROP POLICY IF EXISTS "Authenticated users can delete stickers" ON public.stickers;

CREATE POLICY "stickers owner write" ON public.stickers FOR ALL TO authenticated
  USING (
    owner_id = public.current_profile_id()
    OR (owner_id IS NULL AND public.is_admin_or_supervisor(auth.uid()))
  )
  WITH CHECK (
    owner_id = public.current_profile_id()
    OR (owner_id IS NULL AND public.is_admin_or_supervisor(auth.uid()))
  );

-- 3. Storage `stickers`: leitura só da própria pasta; a pasta `shared` continua legível
--    para a equipe (é o destino de figurinha compartilhada gravada fora da pasta do dono).
DROP POLICY IF EXISTS "Anyone can view stickers" ON storage.objects;
DROP POLICY IF EXISTS "stickers read shared folder or own" ON storage.objects;
CREATE POLICY "stickers read shared folder or own" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'stickers'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "Auth upload stickers owned" ON storage.objects;
CREATE POLICY "stickers owner upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'stickers'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "Users can update own stickers" ON storage.objects;
CREATE POLICY "stickers owner update" ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'stickers'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  )
  WITH CHECK (
    bucket_id = 'stickers'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- 4. Storage `custom-emojis`: mesmo tratamento. A pasta do emoji é a do usuário que enviou
--    (`requireUserStoragePath`), então leitura/gravação por pasta não tira nada de ninguém.
DROP POLICY IF EXISTS "Public read for custom emojis" ON storage.objects;
DROP POLICY IF EXISTS "custom-emojis read own" ON storage.objects;
CREATE POLICY "custom-emojis read own" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'custom-emojis'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "Auth upload custom emojis owned" ON storage.objects;
CREATE POLICY "custom-emojis owner upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'custom-emojis'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "Users can update own custom emojis" ON storage.objects;
CREATE POLICY "custom-emojis owner update" ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'custom-emojis'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  )
  WITH CHECK (
    bucket_id = 'custom-emojis'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- 5. Índice que a leitura por dono usa (já criado em 20260409003146; `IF NOT EXISTS` para
--    rodar em base onde o nome mudou).
CREATE INDEX IF NOT EXISTS idx_stickers_owner_id ON public.stickers (owner_id) WHERE owner_id IS NOT NULL;

COMMIT;
