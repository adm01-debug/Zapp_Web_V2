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
-- leitura. Quem tem papel (admin, supervisor, atendente) e conta ativa le exatamente o que lia.
CREATE OR REPLACE FUNCTION public.user_has_any_app_role()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.user_roles AS papel
      JOIN public.profiles AS perfil ON perfil.user_id = papel.user_id
     WHERE papel.user_id = auth.uid()
       AND perfil.is_active IS TRUE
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

-- Modelos do Talk X (com versoes e variantes), teste A/B de campanha e alertas de crise.
DROP POLICY IF EXISTS talkx_templates_select ON public.talkx_templates;
CREATE POLICY talkx_templates_select ON public.talkx_templates
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS talkx_template_versions_select ON public.talkx_template_versions;
CREATE POLICY talkx_template_versions_select ON public.talkx_template_versions
  FOR SELECT TO authenticated USING (public.user_has_any_app_role()
    AND EXISTS (SELECT 1 FROM public.talkx_templates AS template WHERE template.id = talkx_template_versions.template_id));

DROP POLICY IF EXISTS talkx_template_variants_select ON public.talkx_template_variants;
CREATE POLICY talkx_template_variants_select ON public.talkx_template_variants
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated can view AB variants" ON public.campaign_ab_variants;
CREATE POLICY "Authenticated can view AB variants" ON public.campaign_ab_variants
  FOR SELECT TO authenticated USING (public.user_has_any_app_role());

DROP POLICY IF EXISTS "Authenticated can view crisis alerts" ON public.crisis_room_alerts;
CREATE POLICY "Authenticated can view crisis alerts" ON public.crisis_room_alerts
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

-- >>> PARTE MIDIA_PRIVADA
-- PR #4543: midia privada: acesso pelo contato dono do arquivo
-- (veio de 20261223120000_e001_locator_de_midia_canonico.sql)
-- O acesso a arquivo dos dois espacos privados de midia segue o contato dono: pela pasta do contato
-- ou, no acervo antigo (pasta por tipo), pela mensagem que o app ja mostra. enqueue_outbound_message
-- aceita so caminho de arquivo no formato do app. Cobre tambem a PR #4403: no acervo antigo, midia
-- de mensagem apagada deixa de abrir. Ajuste do lote: 911 midias enviadas pela empresa ate outubro
-- de 2026 estao no acervo antigo e continuam abrindo para quem atende o contato.

CREATE OR REPLACE FUNCTION public.is_canonical_outbound_media_locator(p_path text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $function$
  SELECT p_path IS NOT NULL
     AND length(p_path) BETWEEN 3 AND 4096
     AND split_part(p_path, '/', 1)
           ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
     AND position('/' IN p_path) > 0
     AND split_part(p_path, '/', 2) <> ''
     AND position('?' IN p_path) = 0
     AND position('%' IN p_path) = 0
     AND NOT EXISTS (
       SELECT 1
       FROM unnest(string_to_array(lower(p_path), '/')) AS segmento
       WHERE segmento IN ('.', '..')
          OR segmento ~ '%2e'
          OR position(chr(92) IN segmento) > 0
     );
$function$;

COMMENT ON FUNCTION public.is_canonical_outbound_media_locator(text) IS
  'Formato aceito para caminho de midia de saida nos buckets internos: <contact_uuid>/<arquivo>, sem ., .., % nem ?. Usado pelas policies de storage.objects.';

REVOKE ALL ON FUNCTION public.is_canonical_outbound_media_locator(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_canonical_outbound_media_locator(text) TO authenticated, service_role;
-- Envio: o corpo e o que esta em producao em 27/12/2026 (a conexao continua escolhida por
-- resolve_outbound_whatsapp_connection); muda so a conferencia do caminho da midia.
CREATE OR REPLACE FUNCTION public.enqueue_outbound_message(p_contact_id uuid, p_client_message_id uuid, p_content text, p_message_type text DEFAULT 'text'::text, p_media_url text DEFAULT NULL::text, p_reply_to_id uuid DEFAULT NULL::uuid, p_whatsapp_connection_id uuid DEFAULT NULL::uuid, p_caption text DEFAULT NULL::text)
 RETURNS public.messages
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_profile_id uuid;
  v_connection_id uuid;
  v_assigned_connection_id uuid;
  v_reply_contact_id uuid;
  v_media_path text;
  v_media_owner text;
  v_message public.messages%ROWTYPE;
  v_message_type text := COALESCE(NULLIF(p_message_type, ''), 'text');
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501';
  END IF;
  IF public.user_has_permission(auth.uid(), 'send_messages') IS NOT TRUE THEN
    RAISE EXCEPTION 'send_messages_permission_required' USING ERRCODE = '42501';
  END IF;
  IF p_contact_id IS NULL OR p_client_message_id IS NULL
     OR p_content IS NULL OR length(p_content) > 65536
     OR v_message_type NOT IN ('text', 'image', 'audio', 'video', 'document', 'sticker', 'location')
     OR length(COALESCE(p_media_url, '')) > 4096
     OR length(COALESCE(p_caption, '')) > 65536
     OR (p_media_url IS NOT NULL AND p_media_url !~ '^https://')
     OR (v_message_type NOT IN ('text', 'location') AND p_media_url IS NULL)
     OR (v_message_type = 'location' AND p_media_url IS NOT NULL) THEN
    RAISE EXCEPTION 'invalid_outbound_message' USING ERRCODE = '22023';
  END IF;
  IF p_media_url IS NOT NULL
     AND (p_media_url LIKE '%/whatsapp-media/%' OR p_media_url LIKE '%/audio-messages/%')
     AND p_media_url !~ '^https://[^/]+/storage/v1/(object|render/image)/(public|sign|authenticated)/(whatsapp-media|audio-messages)/' THEN
    RAISE EXCEPTION 'invalid_outbound_media_url' USING ERRCODE = '22023';
  END IF;
  IF p_media_url IS NOT NULL
     AND p_media_url ~ '^https://[^/]+/storage/v1/(object|render/image)/(public|sign|authenticated)/(whatsapp-media|audio-messages)/' THEN
    v_media_path := split_part(
      regexp_replace(
        p_media_url,
        '^https://[^/]+/storage/v1/(object|render/image)/(public|sign|authenticated)/(whatsapp-media|audio-messages)/',
        ''
      ),
      '?', 1
    );
    -- Caminho disfarcado. Nenhum dos 15.593 enderecos guardados em 27/12/2026 usa "%" ou "//".
    IF v_media_path = ''
       OR split_part(v_media_path, '/', 2) = ''
       OR v_media_path LIKE '%..%'
       OR v_media_path LIKE '%//%'
       OR position('%' IN v_media_path) > 0
       OR position(chr(92) IN v_media_path) > 0
       OR v_media_path ~ '(^|/)\.(/|$)' THEN
      RAISE EXCEPTION 'invalid_outbound_media_url' USING ERRCODE = '22023';
    END IF;
    v_media_owner := split_part(v_media_path, '/', 1);
    IF v_media_owner <> p_contact_id::text
       AND NOT (
         v_media_owner ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
         AND public.is_contact_visible_to_user(v_media_owner::uuid, auth.uid()) IS TRUE
       ) THEN
      RAISE EXCEPTION 'media_url_out_of_contact_scope' USING ERRCODE = '42501';
    END IF;
  END IF;
  SELECT contact.whatsapp_connection_id INTO v_assigned_connection_id
  FROM public.contacts AS contact
  WHERE contact.id = p_contact_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'message_contact_not_authorized' USING ERRCODE = '42501';
  END IF;
  v_connection_id := public.resolve_outbound_whatsapp_connection(
    p_whatsapp_connection_id, v_assigned_connection_id
  );
  IF public.is_admin_or_supervisor(auth.uid()) IS NOT TRUE
     AND v_connection_id IS DISTINCT FROM v_assigned_connection_id
     AND EXISTS (
       SELECT 1 FROM public.whatsapp_connection_queues AS link
       WHERE link.whatsapp_connection_id = v_connection_id
     )
     AND NOT EXISTS (
       SELECT 1
       FROM public.whatsapp_connection_queues AS link
       JOIN public.queue_members AS member ON member.queue_id = link.queue_id
       JOIN public.profiles AS caller_profile ON caller_profile.id = member.profile_id
       WHERE link.whatsapp_connection_id = v_connection_id
         AND caller_profile.user_id = auth.uid()
         AND COALESCE(member.is_active, true)
     ) THEN
    RAISE EXCEPTION 'whatsapp_connection_out_of_scope' USING ERRCODE = '42501';
  END IF;
  SELECT profile.id INTO v_profile_id
  FROM public.profiles AS profile
  WHERE profile.user_id = auth.uid() AND profile.is_active = true
  LIMIT 1
  FOR SHARE;
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'active_profile_not_found' USING ERRCODE = '42501';
  END IF;
  IF public.is_contact_visible_to_user(p_contact_id, auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'message_contact_not_authorized' USING ERRCODE = '42501';
  END IF;
  IF p_reply_to_id IS NOT NULL THEN
    SELECT reply.contact_id INTO v_reply_contact_id
    FROM public.messages AS reply WHERE reply.id = p_reply_to_id;
    IF NOT FOUND OR v_reply_contact_id IS DISTINCT FROM p_contact_id THEN
      RAISE EXCEPTION 'reply_message_contact_mismatch' USING ERRCODE = '22023';
    END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(
    hashtextextended(p_contact_id::text || ':' || p_client_message_id::text, 0)
  );
  INSERT INTO public.messages (
    contact_id, client_message_id, whatsapp_connection_id, agent_id,
    sender, content, message_type, media_url, caption, reply_to_id,
    is_read, status, external_id, status_updated_at
  ) VALUES (
    p_contact_id, p_client_message_id, v_connection_id, v_profile_id,
    'agent', p_content, v_message_type, p_media_url, p_caption, p_reply_to_id,
    true, 'sending', NULL, statement_timestamp()
  )
  ON CONFLICT (contact_id, client_message_id)
    WHERE client_message_id IS NOT NULL
  DO NOTHING RETURNING * INTO v_message;
  IF v_message.id IS NULL THEN
    SELECT * INTO v_message
    FROM public.messages AS message
    WHERE message.contact_id = p_contact_id
      AND message.client_message_id = p_client_message_id;
    IF v_message.id IS NULL
       OR v_message.agent_id IS DISTINCT FROM v_profile_id
       OR v_message.sender IS DISTINCT FROM 'agent'
       OR v_message.content IS DISTINCT FROM p_content
       OR v_message.message_type IS DISTINCT FROM v_message_type
       OR v_message.media_url IS DISTINCT FROM p_media_url
       OR v_message.caption IS DISTINCT FROM p_caption
       OR v_message.reply_to_id IS DISTINCT FROM p_reply_to_id
       OR v_message.whatsapp_connection_id IS DISTINCT FROM v_connection_id THEN
      RAISE EXCEPTION 'client_message_id_reused_with_different_payload'
        USING ERRCODE = '23505';
    END IF;
  END IF;
  RETURN v_message;
END;
$function$;

REVOKE ALL ON FUNCTION public.enqueue_outbound_message(
  uuid, uuid, text, text, text, uuid, uuid, text
) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.enqueue_outbound_message(
  uuid, uuid, text, text, text, uuid, uuid, text
) TO authenticated;

DROP POLICY IF EXISTS "Users can read assigned whatsapp media" ON storage.objects;
CREATE POLICY "Users can read assigned whatsapp media"
  ON storage.objects FOR SELECT TO authenticated USING (
    bucket_id = 'whatsapp-media'
    AND (
      is_admin_or_supervisor(auth.uid())
      OR
      (
        public.is_canonical_outbound_media_locator(objects.name)
        AND public.is_contact_visible_to_user((storage.foldername(objects.name))[1]::uuid, auth.uid()) IS TRUE
      )
      OR EXISTS (
        SELECT 1
        FROM public.messages m
        WHERE m.media_url IS NOT NULL
          AND (m.sender = 'contact' OR m.created_at < timestamptz '2026-11-01 00:00:00+00')
          AND COALESCE(m.is_deleted, false) = false
          AND public.is_contact_visible_to_user(m.contact_id, auth.uid()) IS TRUE
          AND (
            right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
              = '/' || objects.bucket_id || '/' || objects.name
            OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0
            OR right(m.media_url, length('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')))
              = '/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')
            OR position('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20') || '?' IN m.media_url) > 0
          )
      )
    )
  );

DROP POLICY IF EXISTS "Users can read assigned audio messages" ON storage.objects;
CREATE POLICY "Users can read assigned audio messages"
  ON storage.objects FOR SELECT TO authenticated USING (
    bucket_id = 'audio-messages'
    AND (
      is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(objects.name))[1] = auth.uid()::text
      OR (
        public.is_canonical_outbound_media_locator(objects.name)
        AND public.is_contact_visible_to_user((storage.foldername(objects.name))[1]::uuid, auth.uid()) IS TRUE
      )
      OR EXISTS (
        SELECT 1
        FROM public.messages m
        WHERE m.media_url IS NOT NULL
          AND (m.sender = 'contact' OR m.created_at < timestamptz '2026-11-01 00:00:00+00')
          AND COALESCE(m.is_deleted, false) = false
          AND public.is_contact_visible_to_user(m.contact_id, auth.uid()) IS TRUE
          AND (
            right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
              = '/' || objects.bucket_id || '/' || objects.name
            OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0
            OR right(m.media_url, length('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')))
              = '/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')
            OR position('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20') || '?' IN m.media_url) > 0
          )
      )
    )
  );

DROP POLICY IF EXISTS "whatsapp media readable via visible message" ON storage.objects;
CREATE POLICY "whatsapp media readable via visible message"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    objects.bucket_id = ANY (ARRAY['whatsapp-media'::text, 'audio-messages'::text])
    AND (
      (
        public.is_canonical_outbound_media_locator(objects.name)
        AND public.is_contact_visible_to_user((storage.foldername(objects.name))[1]::uuid, auth.uid()) IS TRUE
      )
      OR EXISTS (
        SELECT 1
        FROM public.messages m
        WHERE m.media_url IS NOT NULL
          AND (m.sender = 'contact' OR m.created_at < timestamptz '2026-11-01 00:00:00+00')
          AND COALESCE(m.is_deleted, false) = false
          AND public.is_contact_visible_to_user(m.contact_id, auth.uid()) IS TRUE
          AND (
            right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
              = '/' || objects.bucket_id || '/' || objects.name
            OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0
            OR right(m.media_url, length('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')))
              = '/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')
            OR position('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20') || '?' IN m.media_url) > 0
          )
      )
    )
  );

COMMENT ON POLICY "Users can read assigned whatsapp media" ON storage.objects IS
  'posse pelo caminho canonico <contact_uuid>/<arquivo>, nunca por media_url de mensagem de saida.';
COMMENT ON POLICY "Users can read assigned audio messages" ON storage.objects IS
  'posse pelo caminho canonico <contact_uuid>/<arquivo> ou pasta do proprio usuario (whisper); nunca por media_url de saida.';
COMMENT ON POLICY "whatsapp media readable via visible message" ON storage.objects IS
  'aditiva dos dois buckets; so caminho canonico e acervo legado de midia recebida.';

-- <<< PARTE MIDIA_PRIVADA

-- >>> PARTE CONTA_DESATIVADA
-- PR #4546: conta desativada nao entra; e-mail do perfil muda pelo administrador
-- (veio de 20261223140000_e003_conta_desativada_ban_e_email.sql)
-- Desativar o perfil bloqueia o login da conta e reativar libera, na mesma gravacao. O e-mail do
-- perfil passa a ser alterado por administrador ou supervisor.
CREATE OR REPLACE FUNCTION public.trg_ban_auth_user_on_profile_active()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    IF NEW.is_active IS FALSE THEN
      UPDATE auth.users
         SET banned_until = now() + interval '100 years'
       WHERE id = NEW.user_id
         AND (banned_until IS NULL OR banned_until < now() + interval '100 years');
    ELSE
      UPDATE auth.users
         SET banned_until = NULL
       WHERE id = NEW.user_id
         AND banned_until IS NOT NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ban_auth_user_on_profile_active ON public.profiles;
CREATE TRIGGER trg_ban_auth_user_on_profile_active
  AFTER UPDATE OF is_active ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_ban_auth_user_on_profile_active();

CREATE OR REPLACE FUNCTION public.trg_block_self_profile_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    IF auth.uid() IS NOT NULL AND NOT public.is_admin_or_supervisor(auth.uid()) THEN
      RAISE EXCEPTION 'email do perfil so pode ser alterado por administrador'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_block_self_profile_email ON public.profiles;
CREATE TRIGGER trg_block_self_profile_email
  BEFORE UPDATE OF email ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_block_self_profile_email();

REVOKE ALL ON FUNCTION public.trg_ban_auth_user_on_profile_active() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_block_self_profile_email() FROM PUBLIC, anon, authenticated;

-- Ajuste do lote (achado no ensaio sobre a estrutura real): a politica que protege os campos do
-- perfil consultava a propria tabela profiles, e o Postgres recusa toda alteracao de perfil feita
-- pelo app com "infinite recursion detected in policy" (trocar a foto, editar pessoa, ativar e
-- desativar conta). A regra e a mesma; a comparacao passa para uma funcao.
CREATE OR REPLACE FUNCTION public.perfil_mantem_campos_protegidos(
  p_role text, p_access_level text, p_permissions jsonb, p_is_active boolean
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
     WHERE p.user_id = auth.uid()
       AND p.role IS NOT DISTINCT FROM p_role
       AND p.access_level IS NOT DISTINCT FROM p_access_level
       AND p.permissions IS NOT DISTINCT FROM p_permissions
       AND p.is_active IS NOT DISTINCT FROM p_is_active
  );
$$;

REVOKE ALL ON FUNCTION public.perfil_mantem_campos_protegidos(text, text, jsonb, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.perfil_mantem_campos_protegidos(text, text, jsonb, boolean) TO authenticated;

DROP POLICY IF EXISTS "Block sensitive field changes by non-admins" ON public.profiles;
CREATE POLICY "Block sensitive field changes by non-admins" ON public.profiles
  AS RESTRICTIVE FOR UPDATE TO authenticated
  WITH CHECK (
    public.is_admin_or_supervisor((SELECT auth.uid()))
    OR public.perfil_mantem_campos_protegidos(role, access_level, permissions, is_active)
  );

-- <<< PARTE CONTA_DESATIVADA

-- >>> PARTE REGRAS_DE_REDE
-- PR #4606: faixa de IP, escrita das regras so por administrador e espera progressiva no login
-- (veio de 20261224000000_x366_regras_de_rede.sql)
-- As listas de IP aceitam faixa (CIDR) e IPv6 e recusam endereco mal escrito. Alterar as listas
-- passa a ser so do administrador; supervisor continua lendo. A espera depois de senhas erradas
-- cresce ate 15 minutos e so recomeca apos 60 minutos sem erro. Ajuste do lote: record_failed_login
-- continua so para o servidor, como em producao, e endereco que o servidor nao conseguiu ler e
-- tratado como hoje (sem lista), em vez de recusar o pedido.
create or replace function public.is_valid_inet_cidr(p_value text)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare
  v_host inet;
begin
  if p_value is null then
    return false;
  end if;
  if pg_catalog.length(p_value) < 1 or pg_catalog.length(p_value) > 64 then
    return false;
  end if;
  if pg_catalog.length(p_value) <> pg_catalog.length(pg_catalog.btrim(p_value)) then
    return false;
  end if;
  if pg_catalog.split_part(p_value, '/', 3) <> '' then
    return false;
  end if;

  v_host := pg_catalog.split_part(p_value, '/', 1)::inet;
  if pg_catalog.strpos(p_value, '/') = 0 then
    return true;
  end if;
  -- Prefixo 0 e "a internet inteira": bloquearia ou liberaria todos de uma vez.
  if pg_catalog.masklen((p_value)::inet) = 0 then
    return false;
  end if;

  return (p_value)::inet::text = pg_catalog.network((p_value)::inet)::text;
exception when others then
  return false;
end
$$;

comment on function public.is_valid_inet_cidr(text) is
  'E033: aceita IPv4/IPv6 puro ou em CIDR com prefixo coerente e valor canônico (10.0.0.0/8 sim, 10.0.0.1/8 não). Prefixo /0 recusado (pegaria todos). Espaco nas pontas recusado para nao esconder erro de digitacao.';

revoke all on function public.is_valid_inet_cidr(text) from public, anon;
grant execute on function public.is_valid_inet_cidr(text) to authenticated, service_role;

do $pre$
declare
  v_invalidas text;
begin
  select pg_catalog.string_agg(t.label || '=' || t.valor, ', ')
    into v_invalidas
    from (
      select 'ip_whitelist' as label, ip_address as valor
        from public.ip_whitelist
       where not public.is_valid_inet_cidr(ip_address)
      union all
      select 'blocked_ips', ip_address
        from public.blocked_ips
       where not public.is_valid_inet_cidr(ip_address)
      limit 20
    ) t;

  if v_invalidas is not null then
    raise exception 'E033: linhas existentes fora do formato (corrija antes): %', v_invalidas
      using errcode = '23514';
  end if;
end
$pre$;

alter table public.ip_whitelist
  drop constraint if exists ip_whitelist_ip_address_formato;
alter table public.ip_whitelist
  add constraint ip_whitelist_ip_address_formato
  check (public.is_valid_inet_cidr(ip_address));

alter table public.blocked_ips
  drop constraint if exists blocked_ips_ip_address_formato;
alter table public.blocked_ips
  add constraint blocked_ips_ip_address_formato
  check (public.is_valid_inet_cidr(ip_address));

create or replace function public.resolve_network_policy(
  p_ip text,
  p_country_code text,
  p_city text DEFAULT NULL,
  p_endpoint text DEFAULT NULL,
  p_default_max_requests integer DEFAULT NULL,
  p_default_window_seconds integer DEFAULT NULL
)
returns table (
  allowed boolean,
  reason text,
  rate_limit_max_requests integer,
  rate_limit_window_seconds integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_geo_mode text;
  v_city_enabled boolean;
  v_country text;
  v_city_key text;
  v_ip inet;
  v_ip_whitelisted boolean;
  v_ip_blocked boolean;
  v_max integer;
  v_window integer;
  v_geo_setting_id uuid;
begin
  if p_ip is null or btrim(p_ip) = '' then
    raise exception 'resolve_network_policy: p_ip obrigatorio' using errcode = '22023';
  end if;
  if p_endpoint is null or btrim(p_endpoint) = '' then
    raise exception 'resolve_network_policy: p_endpoint obrigatorio' using errcode = '22023';
  end if;
  if p_default_max_requests is null or p_default_max_requests < 1 then
    raise exception 'resolve_network_policy: p_default_max_requests invalido' using errcode = '22023';
  end if;
  if p_default_window_seconds is null or p_default_window_seconds < 1 then
    raise exception 'resolve_network_policy: p_default_window_seconds invalido' using errcode = '22023';
  end if;

  begin
    v_ip := btrim(split_part(btrim(p_ip), '%', 1))::inet;
  exception when others then
    v_ip := null;
    if btrim(p_ip) ~ '^[0-9]{1,3}(\.[0-9]{1,3}){3}:[0-9]{1,5}$' then
      begin
        v_ip := split_part(btrim(p_ip), ':', 1)::inet;
      exception when others then
        v_ip := null;
      end;
    end if;
    if v_ip is null then
      raise warning 'resolve_network_policy: endereco nao reconhecido, sem lista de IP';
    end if;
  end;

  v_country := nullif(upper(btrim(coalesce(p_country_code, ''))), '');
  v_city_key := public.normalize_city_name(p_city);

  select rc.max_requests, rc.window_seconds
    into v_max, v_window
    from public.rate_limit_configs rc
   where rc.is_active
     and (
       rc.endpoint_pattern = p_endpoint
       or p_endpoint like
         replace(replace(replace(replace(rc.endpoint_pattern, '\', '\\'), '%', '\%'), '_', '\_'), '*', '%')
         escape '\'
     )
   order by
     (rc.endpoint_pattern = p_endpoint) desc,
     length(rc.endpoint_pattern) desc,
     rc.updated_at desc nulls last,
     rc.id asc
   limit 1;

  if v_max is null then
    v_max := p_default_max_requests;
    v_window := p_default_window_seconds;
  end if;

  begin
    select exists (
      select 1 from public.ip_whitelist w
       where v_ip <<= w.ip_address::inet
    ) into v_ip_whitelisted;
  exception when others then
    raise warning 'resolve_network_policy: ip_whitelist com valor ilegivel, ignorado';
    v_ip_whitelisted := false;
  end;

  if not v_ip_whitelisted then
    begin
      select exists (
        select 1 from public.blocked_ips b
         where v_ip <<= b.ip_address::inet
           and (b.expires_at is null or b.expires_at > now())
      ) into v_ip_blocked;
    exception when others then
      raise warning 'resolve_network_policy: blocked_ips com valor ilegivel, ignorado';
      v_ip_blocked := false;
    end;

    if v_ip_blocked then
      return query select false, 'ip_blocked'::text, v_max, v_window;
      return;
    end if;
  end if;

  select s.id, s.mode, s.city_whitelist_enabled into v_geo_setting_id, v_geo_mode, v_city_enabled
    from public.geo_blocking_settings s
   order by s.updated_at desc nulls last, s.created_at desc nulls last, s.id asc
   limit 1;

  if v_geo_mode is null or v_geo_mode = 'disabled' then
    null;
  elsif v_geo_mode = 'whitelist' then
    if v_country is null or not exists (
      select 1 from public.allowed_countries where country_code = v_country
    ) then
      return query select false, 'country_blocked'::text, v_max, v_window;
      return;
    end if;
  elsif v_geo_mode = 'blacklist' then
    if v_country is null or exists (
      select 1 from public.blocked_countries where country_code = v_country
    ) then
      return query select false, 'country_blocked'::text, v_max, v_window;
      return;
    end if;
  else
    return query select false, 'country_blocked'::text, v_max, v_window;
    return;
  end if;

  if coalesce(v_city_enabled, false) then
    if v_city_key is null or not exists (
      select 1 from public.city_whitelist w
       where w.city_key = v_city_key and w.is_active
    ) then
      return query select false, 'city_blocked'::text, v_max, v_window;
      return;
    end if;
  end if;

  return query select true, null::text, v_max, v_window;
end;
$$;

revoke all on function public.resolve_network_policy(text, text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.resolve_network_policy(text, text, text, text, integer, integer) to service_role;

comment on function public.resolve_network_policy(text, text, text, text, integer, integer) is
  'R2-AUTH-022 (27.1) + cidade + faixa: fronteira canônica de decisão de política de rede. Decide IP (whitelist/blocked_ips por inet <<=, com CIDR e IPv6; whitelist isenta só bloqueio), país (geo_blocking_settings, falha fechada), cidade (city_whitelist_enabled + city_whitelist, falha fechada, nasce desligado) e rate limit efetivo. Chamada por Edge Functions com service_role.';

drop policy if exists "Admins can manage IP whitelist" on public.ip_whitelist;
create policy "Admins can manage IP whitelist" on public.ip_whitelist
  for all to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

drop policy if exists "Admins can manage geo settings" on public.geo_blocking_settings;
create policy "Admins can manage geo settings" on public.geo_blocking_settings
  for all to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

drop policy if exists "Security can view IP whitelist" on public.ip_whitelist;
create policy "Security can view IP whitelist" on public.ip_whitelist
  for select to authenticated
  using (public.is_admin_or_supervisor(auth.uid()));

create or replace function public.record_failed_login(p_email text, p_ip_address text DEFAULT NULL::text, p_user_agent text DEFAULT NULL::text)
returns table(is_locked boolean, locked_until timestamp with time zone, attempts integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_new_count     INTEGER;
  v_locked_until  TIMESTAMP WITH TIME ZONE;
  v_last_attempt  TIMESTAMP WITH TIME ZONE;
  v_janela        INTERVAL  := INTERVAL '60 minutes';
  v_max_attempts  INTEGER   := 5;
  v_teto_minutos  INTEGER   := 15;
begin
  SELECT la.attempt_count, la.locked_until, la.last_attempt_at
  INTO v_new_count, v_locked_until, v_last_attempt
  FROM public.login_attempts la
  WHERE la.email = LOWER(BTRIM(p_email))
  FOR UPDATE;

  IF v_new_count IS NULL THEN
    INSERT INTO public.login_attempts (email, ip_address, user_agent, attempt_count,
                                       last_attempt_at, updated_at)
    VALUES (LOWER(BTRIM(p_email)), p_ip_address, p_user_agent, 1, now(), now());
    v_new_count := 1;
  ELSE
    IF v_last_attempt < now() - v_janela THEN
      v_new_count := 1;
    ELSE
      v_new_count := LEAST(v_new_count + 1, 10000);
    END IF;

    UPDATE public.login_attempts
    SET attempt_count   = v_new_count,
        last_attempt_at = now(),
        locked_until    = v_locked_until,
        ip_address      = COALESCE(p_ip_address, ip_address),
        user_agent      = COALESCE(p_user_agent, user_agent),
        updated_at      = now()
    WHERE email = LOWER(BTRIM(p_email));
  END IF;

  IF v_new_count >= v_max_attempts
     AND (v_locked_until IS NULL
          OR v_locked_until <= now()
          OR v_locked_until < now() + (LEAST(
               POWER(2, LEAST(v_new_count - v_max_attempts, 10))::INTEGER,
               v_teto_minutos
             ) * INTERVAL '1 minute')) THEN
    v_locked_until := now() + (
      LEAST(
        POWER(2, LEAST(v_new_count - v_max_attempts, 10))::INTEGER,
        v_teto_minutos
      ) * INTERVAL '1 minute'
    );
    UPDATE public.login_attempts
    SET locked_until = v_locked_until,
        updated_at   = now()
    WHERE email = LOWER(BTRIM(p_email));
  END IF;

  RETURN QUERY SELECT
    (v_locked_until IS NOT NULL AND v_locked_until > now()),
    v_locked_until,
    v_new_count;
END;
$function$;

revoke all on function public.record_failed_login(text, text, text) from public, anon, authenticated;
grant execute on function public.record_failed_login(text, text, text) to service_role;

comment on function public.record_failed_login(text, text, text) is
  'ADR-006 + E033: trava progressiva. Escalada 2^(n-5) minutos limitada a 15 min por bloqueio; a contagem so volta a zero apos 60 min sem falha, entao quem ja atacou nao recupera as 5 tentativas de graca quando o bloqueio vence.';

do $pos$
declare
  v_falta text;
begin
  select pg_catalog.string_agg(f.nome, ', ') into v_falta
    from (values
      ('is_valid_inet_cidr', has_function_privilege('authenticated', 'public.is_valid_inet_cidr(text)', 'execute')),
      ('resolve_network_policy', has_function_privilege('service_role', 'public.resolve_network_policy(text,text,text,text,integer,integer)', 'execute')),
      ('resolve_network_policy_sem_authenticated', not has_function_privilege('authenticated', 'public.resolve_network_policy(text,text,text,text,integer,integer)', 'execute')),
      ('record_failed_login', has_function_privilege('service_role', 'public.record_failed_login(text,text,text)', 'execute')),
      ('record_failed_login_so_servidor', not has_function_privilege('anon', 'public.record_failed_login(text,text,text)', 'execute')
        and not has_function_privilege('authenticated', 'public.record_failed_login(text,text,text)', 'execute')),
      ('check_ip_whitelist', exists (select 1 from pg_constraint where conname = 'ip_whitelist_ip_address_formato' and conrelid = 'public.ip_whitelist'::regclass)),
      ('check_blocked_ips', exists (select 1 from pg_constraint where conname = 'blocked_ips_ip_address_formato' and conrelid = 'public.blocked_ips'::regclass)),
      ('policy_whitelist_admin', exists (select 1 from pg_policies where tablename = 'ip_whitelist' and cmd = 'ALL' and qual like '%is_admin(%' and qual not like '%is_admin_or_supervisor%')),
      ('policy_whitelist_leitura', exists (select 1 from pg_policies where tablename = 'ip_whitelist' and cmd = 'SELECT' and qual like '%is_admin_or_supervisor%')),
      ('policy_geo_admin', exists (select 1 from pg_policies where tablename = 'geo_blocking_settings' and cmd = 'ALL' and qual like '%is_admin(%' and qual not like '%is_admin_or_supervisor%'))
    ) as f(nome, ok)
   where not f.ok;

  if v_falta is not null then
    raise exception 'E033: pos-condicao falhou: %', v_falta using errcode = '55000';
  end if;
end
$pos$;

-- <<< PARTE REGRAS_DE_REDE

-- >>> PARTE ENDERECO_DE_IA
-- PR #4571: endereco de provedor de IA com nome em formato permitido
-- (veio de 20261223150000_x360_endpoint_host_formato_permitido.sql)
-- O endereco do provedor de IA precisa ter nome de dominio em formato permitido, a mesma regra de
-- validateAiProviderEndpoint nas funcoes de servidor.
CREATE OR REPLACE FUNCTION public.ai_provider_endpoint_is_safe(endpoint text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    endpoint IS NULL
    OR (
      endpoint ~ '^https://'
      AND position('@' in endpoint) = 0
      AND position(chr(92) in endpoint) = 0
      AND endpoint ~ '^[\x21-\x7E]+$'
      AND endpoint !~ '^https://#'
      AND (
        CASE
          WHEN split_part(split_part(split_part(substr(endpoint, 9), '/', 1), '?', 1), '#', 1) ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
            THEN true
          WHEN split_part(split_part(split_part(substr(endpoint, 9), '/', 1), '?', 1), '#', 1) ~ '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]*[a-z0-9])?:443$'
            THEN true
          ELSE false
        END
      )
      AND split_part(split_part(split_part(substr(endpoint, 9), '/', 1), '?', 1), '#', 1) !~ '^[0-9]'
      AND endpoint !~ '^https://\['
      AND endpoint !~* '^https://([^/]*\.)?(localhost|local|internal|lan|home|corp|intranet)([:/]|$)'
    );
$$;

COMMENT ON FUNCTION public.ai_provider_endpoint_is_safe(text) IS
  'IA-EGRESS-001/E027: endpoint de provedor com host em formato permitido (lista positiva ASCII sobre o texto cru). Espelha validateAiProviderEndpoint em supabase/functions/_shared/ai-provider-egress.ts.';

-- <<< PARTE ENDERECO_DE_IA

-- >>> PARTE RESERVA_DE_IA
-- PR #4554: reserva do limite de IA so vale viva e do mesmo dono
-- (veio de 20261224130000_e011_orcamento_ia_reserva_reaproveitavel.sql)
-- A reserva do limite de uso de IA so e reaproveitada enquanto estiver viva e for da mesma pessoa;
-- encerrada ou vencida, conta como nova. Mesma assinatura e mesma permissao (so servidor).
create or replace function public.ai_budget_reserve(
  p_idempotency_key text,
  p_user_id uuid,
  p_function_name text,
  p_estimated_tokens integer,
  p_limit_tokens integer,
  p_ttl_ms integer
)
returns table (id uuid, allowed boolean, used_tokens integer, limit_tokens integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_status text;
  v_expires_at timestamptz;
  v_owner uuid;
  v_viva boolean;
  v_used integer;
begin
  if p_idempotency_key is null or btrim(p_idempotency_key) = '' then
    raise exception 'ai_budget_reserve: p_idempotency_key obrigatorio' using errcode = '22023';
  end if;
  if p_function_name is null or btrim(p_function_name) = '' then
    raise exception 'ai_budget_reserve: p_function_name obrigatorio' using errcode = '22023';
  end if;
  if p_estimated_tokens is null or p_estimated_tokens < 0 then
    raise exception 'ai_budget_reserve: p_estimated_tokens invalido' using errcode = '22023';
  end if;
  if p_limit_tokens is null or p_limit_tokens < 0 then
    raise exception 'ai_budget_reserve: p_limit_tokens invalido' using errcode = '22023';
  end if;
  if p_ttl_ms is null or p_ttl_ms <= 0 then
    raise exception 'ai_budget_reserve: p_ttl_ms invalido' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext(coalesce(p_user_id::text, 'anon')));

  select r.id, r.status, r.expires_at, r.user_id
    into v_id, v_status, v_expires_at, v_owner
    from public.ai_budget_reservations as r
   where r.idempotency_key = p_idempotency_key;

  if v_id is not null then
    if v_owner is distinct from p_user_id then
      select coalesce(sum(r.reserved_tokens), 0) into v_used
        from public.ai_budget_reservations as r
       where r.user_id is not distinct from p_user_id
         and r.status = 'reserved'
         and r.expires_at > now();
      return query select null::uuid, false, v_used, p_limit_tokens;
      return;
    end if;

    v_viva := v_status = 'reserved' and v_expires_at > now();

    if v_viva then
      update public.ai_budget_reservations as r
         set expires_at = now() + make_interval(secs => p_ttl_ms::double precision / 1000.0),
             function_name = p_function_name,
             updated_at = now()
       where r.id = v_id;

      select coalesce(sum(r.reserved_tokens), 0) into v_used
        from public.ai_budget_reservations as r
       where r.user_id is not distinct from p_user_id
         and r.status = 'reserved'
         and r.expires_at > now();
      return query select v_id, true, v_used, p_limit_tokens;
      return;
    end if;
  end if;

  select coalesce(sum(r.reserved_tokens), 0) into v_used
    from public.ai_budget_reservations as r
   where r.user_id is not distinct from p_user_id
     and r.status = 'reserved'
     and r.expires_at > now();

  if v_used + p_estimated_tokens > p_limit_tokens then
    return query select null::uuid, false, v_used, p_limit_tokens;
    return;
  end if;

  if v_id is not null then
    update public.ai_budget_reservations as r
       set status = 'reserved',
           reserved_tokens = p_estimated_tokens,
           function_name = p_function_name,
           expires_at = now() + make_interval(secs => p_ttl_ms::double precision / 1000.0),
           updated_at = now()
     where r.id = v_id;
    return query select v_id, true, v_used + p_estimated_tokens, p_limit_tokens;
    return;
  end if;

  insert into public.ai_budget_reservations as r
    (idempotency_key, user_id, function_name, reserved_tokens, status, expires_at)
  values
    (p_idempotency_key, p_user_id, p_function_name, p_estimated_tokens, 'reserved',
     now() + make_interval(secs => p_ttl_ms::double precision / 1000.0))
  returning r.id into v_id;

  return query select v_id, true, v_used + p_estimated_tokens, p_limit_tokens;
end;
$$;

revoke all on function public.ai_budget_reserve(text, uuid, text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.ai_budget_reserve(text, uuid, text, integer, integer, integer) to service_role;

comment on function public.ai_budget_reserve(text, uuid, text, integer, integer, integer) is
  'IA-044/E011: reserva atomica por dono (advisory lock) e idempotente por p_idempotency_key. Reaproveita so reserva VIVA do MESMO dono; chave morta (settled/released/expired/vencida) conta como nova reserva e reativa a linha; chave de outro dono nega.';

-- <<< PARTE RESERVA_DE_IA

-- >>> PARTE PAPEL_PROPRIO
-- PR #4569: consulta de papel responde sobre quem pergunta
-- (veio de 20261223130000_x358_oraculo_papeis_proprio_usuario.sql)
-- has_role, is_admin e is_admin_or_supervisor respondem sobre quem esta chamando; o servidor segue
-- consultando qualquer pessoa. O banco oficial ja tem exatamente estes corpos (conferidos em
-- 26/12/2026), mas nenhuma migration do repositorio os trazia: esta parte registra e nao muda nada la.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT CASE
    WHEN auth.role() = 'authenticated' AND _user_id IS DISTINCT FROM auth.uid() THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role = _role
    )
  END;
$function$;

REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT CASE
    WHEN auth.role() = 'authenticated' AND _user_id IS DISTINCT FROM auth.uid() THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role = 'admin'::public.app_role
    )
  END;
$function$;

REVOKE ALL ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT CASE
    WHEN auth.role() = 'authenticated' AND _user_id IS DISTINCT FROM auth.uid() THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role IN ('admin'::public.app_role, 'supervisor'::public.app_role)
    )
  END;
$function$;

REVOKE ALL ON FUNCTION public.is_admin_or_supervisor(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) TO authenticated, service_role;

-- <<< PARTE PAPEL_PROPRIO
