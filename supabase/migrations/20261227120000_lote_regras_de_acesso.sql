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

-- >>> PARTE PAPEL_PROPRIO
-- PR #4569: consulta de papel responde so sobre quem pergunta; e-mail so muda dentro da propria conta
-- (veio de 20261223130000_x358_oraculo_papeis_proprio_usuario.sql)
-- has_role, is_admin e is_admin_or_supervisor respondem sobre quem esta chamando; chamadas internas
-- (sem usuario na sessao) seguem iguais. A regra de alteracao de email_messages passa a valer tambem
-- para a linha nova.
CREATE OR REPLACE FUNCTION public.role_oracle_internal_ok(p_subject_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    CASE WHEN auth.uid() IS NULL THEN true
         ELSE p_subject_user_id = auth.uid()
    END;
$function$;

REVOKE ALL ON FUNCTION public.role_oracle_internal_ok(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.role_oracle_internal_ok(uuid) TO service_role;

COMMENT ON FUNCTION public.role_oracle_internal_ok(uuid) IS
'x358: decide se o chamador pode consultar o papel do sujeito. Interno (auth.uid() nulo) passa; chamada de aplicacao so sobre o proprio sujeito.';

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
      AND public.role_oracle_internal_ok(_user_id)
  )
$function$;

CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('admin', 'supervisor')
      AND public.role_oracle_internal_ok(_user_id)
  )
$function$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role = 'admin'::public.app_role
      AND public.role_oracle_internal_ok(_user_id)
  )
$function$;

REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_admin_or_supervisor(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Users can update messages of own accounts" ON public.email_messages;
CREATE POLICY "Users can update messages of own accounts"
  ON public.email_messages FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.gmail_accounts ga WHERE ga.id = gmail_account_id AND ga.user_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.gmail_accounts ga WHERE ga.id = gmail_account_id AND ga.user_id = auth.uid())
  );

DO $guard$
DECLARE
  v_missing text[] := ARRAY[]::text[];
BEGIN
  IF to_regprocedure('public.role_oracle_internal_ok(uuid)') IS NULL THEN
    v_missing := v_missing || 'role_oracle_internal_ok';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public' AND tablename = 'email_messages'
       AND policyname = 'Users can update messages of own accounts'
       AND cmd = 'UPDATE' AND with_check IS NOT NULL
  ) THEN
    v_missing := v_missing || 'email_messages_with_check';
  END IF;
  IF has_function_privilege('anon', 'public.role_oracle_internal_ok(uuid)', 'EXECUTE') THEN
    v_missing := v_missing || 'role_oracle_internal_ok_anon';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.has_role(uuid, public.app_role)', 'EXECUTE') THEN
    v_missing := v_missing || 'has_role_authenticated';
  END IF;
  IF array_length(v_missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'x358_objetos_ausentes: %', array_to_string(v_missing, ', ');
  END IF;
END;
$guard$;

-- <<< PARTE PAPEL_PROPRIO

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
  'Formato aceito para caminho de midia de saida nos buckets internos: <contact_uuid>/<arquivo>, sem ., .., % nem ?. Usado pelo enqueue_outbound_message e pelas policies de storage.objects.';

REVOKE ALL ON FUNCTION public.is_canonical_outbound_media_locator(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_canonical_outbound_media_locator(text) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.enqueue_outbound_message(
  p_contact_id uuid,
  p_client_message_id uuid,
  p_content text,
  p_message_type text DEFAULT 'text',
  p_media_url text DEFAULT NULL,
  p_reply_to_id uuid DEFAULT NULL,
  p_whatsapp_connection_id uuid DEFAULT NULL,
  p_caption text DEFAULT NULL
) RETURNS public.messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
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
    v_media_path := regexp_replace(
      p_media_url,
      '^https://[^/]+/storage/v1/(object|render/image)/(public|sign|authenticated)/(whatsapp-media|audio-messages)/',
      ''
    );
    IF public.is_canonical_outbound_media_locator(v_media_path) IS NOT TRUE THEN
      RAISE EXCEPTION 'invalid_outbound_media_url' USING ERRCODE = '22023';
    END IF;
    v_media_owner := split_part(v_media_path, '/', 1);
    IF v_media_owner <> p_contact_id::text
       AND public.is_contact_visible_to_user(v_media_owner::uuid, auth.uid()) IS NOT TRUE THEN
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
  IF p_whatsapp_connection_id IS NOT NULL THEN
    SELECT connection.id INTO v_connection_id
    FROM public.whatsapp_connections AS connection
    WHERE connection.id = p_whatsapp_connection_id
      AND connection.status = 'connected'
      AND NULLIF(connection.instance_id, '') IS NOT NULL;
    IF v_connection_id IS NULL THEN
      RAISE EXCEPTION 'selected_whatsapp_connection_unavailable' USING ERRCODE = '22023';
    END IF;
  ELSIF v_assigned_connection_id IS NOT NULL THEN
    SELECT connection.id INTO v_connection_id
    FROM public.whatsapp_connections AS connection
    WHERE connection.id = v_assigned_connection_id
      AND connection.status = 'connected'
      AND NULLIF(connection.instance_id, '') IS NOT NULL;
  END IF;
  IF v_connection_id IS NULL THEN
    SELECT connection.id INTO v_connection_id
    FROM public.whatsapp_connections AS connection
    WHERE connection.status = 'connected'
      AND NULLIF(connection.instance_id, '') IS NOT NULL
    ORDER BY connection.updated_at DESC, connection.id
    LIMIT 1;
  END IF;
  IF v_connection_id IS NULL THEN
    RAISE EXCEPTION 'no_connected_whatsapp_connection' USING ERRCODE = '22023';
  END IF;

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

-- <<< PARTE CONTA_DESATIVADA
