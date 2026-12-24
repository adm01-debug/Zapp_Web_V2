-- Integration gateway v1 — porta de entrada do Zapp Web V2 para os sistemas internos da Promo.
-- Decisão do dono (Manual do Ecossistema v1.7, linha 148): toda comunicação por WhatsApp — cliente,
-- fornecedor, transportadora e INTERNA ENTRE COLABORADORES — passa pelo Zapp Web V2. Até aqui nenhum
-- sistema conseguia mandar mensagem pelo Zapp: a API pública está desligada (410) e cada sistema
-- falava direto com a Evolution.
--
-- Esta migration cria o lado de banco dessa porta: identidade técnica do cliente de integração
-- (profiles.kind = 'integration'), credencial por chave (integration_clients), registro idempotente
-- do pedido (integration_message_requests) e as RPCs de enfileiramento para COLABORADOR (contato) e
-- para GRUPO DE TRABALHO (whatsapp_groups), reusando a fila canônica claim/complete/fail do inbox.
--
-- Rollback (na ordem):
--   drop trigger if exists trg_integration_track_message_status on public.messages;
--   drop function if exists public.integration_request_track_message_status();
--   drop function if exists public.integration_authorize_key(text);
--   drop function if exists public.integration_revoke_client(uuid);
--   drop function if exists public.integration_create_client(text,text,uuid,text,text,uuid,uuid,text,integer,text[]);
--   drop function if exists public.integration_register_agent_profile(uuid,text);
--   drop function if exists public.enqueue_integration_group_outbound_message(uuid,uuid,uuid,text,text,text);
--   drop function if exists public.enqueue_integration_outbound_message(uuid,uuid,uuid,text,text,text);
--   drop function if exists public.integration_find_or_create_contact(uuid,text,text);
--   drop function if exists public.integration_phone_variants(text);
--   drop view if exists public.integration_clients_safe;
--   drop table if exists public.integration_message_requests;
--   drop table if exists public.integration_clients;
--   alter table public.profiles drop constraint if exists profiles_kind_chk;
--   alter table public.profiles drop column if exists kind;
--
-- Sem BEGIN/COMMIT: o gateway aplica a migration numa única transação; qualquer erro desfaz tudo.

-- 1) Identidade técnica ------------------------------------------------------
-- O perfil do cliente de integração aparece como autor das mensagens no inbox e passa na checagem
-- "existing.agent_id === profile.id" do message-delivery. `kind` permite filtrá-lo das listas de
-- atendentes (distribuição, presença, ranking, seletor de transferência).
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS kind text;
UPDATE public.profiles SET kind = 'human' WHERE kind IS NULL;
ALTER TABLE public.profiles ALTER COLUMN kind SET DEFAULT 'human';
ALTER TABLE public.profiles ALTER COLUMN kind SET NOT NULL;

DO $do$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'profiles_kind_chk' AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_kind_chk CHECK (kind IN ('human', 'integration'));
  END IF;
END;
$do$;

COMMENT ON COLUMN public.profiles.kind IS
  'human = colaborador que atende; integration = identidade técnica de um sistema cliente do gateway. Perfis integration nunca entram em distribuição, presença, ranking ou seletor de transferência.';

-- 2) Clientes de integração (credencial por sistema) ------------------------
CREATE TABLE IF NOT EXISTS public.integration_clients (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  key_prefix text NOT NULL,
  key_hash text UNIQUE,
  agent_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  allowed_channels text[] NOT NULL DEFAULT ARRAY['whatsapp']::text[],
  default_whatsapp_connection_id uuid REFERENCES public.whatsapp_connections(id) ON DELETE SET NULL,
  default_queue_id uuid REFERENCES public.queues(id) ON DELETE SET NULL,
  contact_tag text,
  rate_limit_per_minute integer NOT NULL DEFAULT 60,
  is_active boolean NOT NULL DEFAULT true,
  revoked_at timestamp with time zone,
  last_used_at timestamp with time zone,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT integration_clients_slug_chk CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,48}$'),
  CONSTRAINT integration_clients_name_chk CHECK (length(btrim(name)) BETWEEN 2 AND 120),
  CONSTRAINT integration_clients_key_prefix_chk CHECK (key_prefix ~ '^zk_(live|test)_[A-Za-z0-9]{2,8}$'),
  CONSTRAINT integration_clients_key_hash_chk CHECK (key_hash IS NULL OR key_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT integration_clients_channels_chk CHECK (
    array_length(allowed_channels, 1) >= 1
    AND allowed_channels <@ ARRAY['whatsapp', 'sms']::text[]
  ),
  CONSTRAINT integration_clients_rate_chk CHECK (rate_limit_per_minute BETWEEN 1 AND 600),
  CONSTRAINT integration_clients_tag_chk CHECK (
    contact_tag IS NULL OR length(btrim(contact_tag)) BETWEEN 1 AND 40
  ),
  CONSTRAINT integration_clients_revoked_chk CHECK (revoked_at IS NULL OR is_active = false)
);

DO $do$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgname = 'update_integration_clients_updated_at'
      AND tgrelid = 'public.integration_clients'::regclass
  ) THEN
    CREATE TRIGGER update_integration_clients_updated_at
      BEFORE UPDATE ON public.integration_clients
      FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
  END IF;
END;
$do$;

-- 3) Pedidos idempotentes do cliente ---------------------------------------
CREATE TABLE IF NOT EXISTS public.integration_message_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id uuid NOT NULL REFERENCES public.integration_clients(id) ON DELETE CASCADE,
  idempotency_key uuid NOT NULL,
  request_hash text NOT NULL,
  destination_kind text NOT NULL DEFAULT 'contact',
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  whatsapp_group_id uuid REFERENCES public.whatsapp_groups(id) ON DELETE SET NULL,
  channel_requested text NOT NULL DEFAULT 'whatsapp',
  channel_used text,
  message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'accepted',
  error_code text,
  reference_type text,
  reference_id text,
  reference_url text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT integration_message_requests_idem_uq UNIQUE (client_id, idempotency_key),
  CONSTRAINT integration_message_requests_hash_chk CHECK (request_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT integration_message_requests_destination_chk CHECK (destination_kind IN ('contact', 'group')),
  CONSTRAINT integration_message_requests_channel_chk CHECK (channel_requested IN ('whatsapp', 'auto')),
  CONSTRAINT integration_message_requests_channel_used_chk CHECK (
    channel_used IS NULL OR channel_used IN ('whatsapp')
  ),
  CONSTRAINT integration_message_requests_status_chk CHECK (
    status IN ('accepted', 'sent', 'delivered', 'read', 'failed')
  ),
  CONSTRAINT integration_message_requests_target_chk CHECK (
    (destination_kind = 'contact' AND contact_id IS NOT NULL AND whatsapp_group_id IS NULL)
    OR (destination_kind = 'group' AND whatsapp_group_id IS NOT NULL AND contact_id IS NULL)
  ),
  CONSTRAINT integration_message_requests_metadata_chk CHECK (pg_column_size(metadata) <= 5120),
  CONSTRAINT integration_message_requests_reference_chk CHECK (
    (reference_id IS NULL OR length(reference_id) <= 100)
    AND (reference_url IS NULL OR reference_url ~ '^https://')
  )
);

CREATE INDEX IF NOT EXISTS integration_message_requests_client_created_idx
  ON public.integration_message_requests (client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS integration_message_requests_message_idx
  ON public.integration_message_requests (message_id)
  WHERE message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS integration_message_requests_reference_idx
  ON public.integration_message_requests (reference_type, reference_id)
  WHERE reference_type IS NOT NULL;

DO $do$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgname = 'update_integration_message_requests_updated_at'
      AND tgrelid = 'public.integration_message_requests'::regclass
  ) THEN
    CREATE TRIGGER update_integration_message_requests_updated_at
      BEFORE UPDATE ON public.integration_message_requests
      FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
  END IF;
END;
$do$;

-- 4) RLS e leitura segura ---------------------------------------------------
ALTER TABLE public.integration_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_clients FORCE ROW LEVEL SECURITY;
ALTER TABLE public.integration_message_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_message_requests FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read integration clients" ON public.integration_clients;
CREATE POLICY "Admins read integration clients"
  ON public.integration_clients FOR SELECT
  USING (public.is_admin_or_supervisor(auth.uid()) IS TRUE);

DROP POLICY IF EXISTS "Admins read integration requests" ON public.integration_message_requests;
CREATE POLICY "Admins read integration requests"
  ON public.integration_message_requests FOR SELECT
  USING (
    public.is_admin_or_supervisor(auth.uid()) IS TRUE
    OR (
      contact_id IS NOT NULL
      AND public.is_contact_visible_to_user(contact_id, auth.uid()) IS TRUE
    )
  );

-- Nenhuma política de escrita: só RPC SECURITY DEFINER / service_role escrevem.
DROP VIEW IF EXISTS public.integration_clients_safe;
CREATE VIEW public.integration_clients_safe
WITH (security_invoker = true) AS
SELECT
  c.id, c.slug, c.name, c.key_prefix, c.agent_profile_id, c.allowed_channels,
  c.default_whatsapp_connection_id, c.default_queue_id, c.contact_tag,
  c.rate_limit_per_minute, c.is_active, c.revoked_at, c.last_used_at,
  c.created_by, c.created_at, c.updated_at
FROM public.integration_clients AS c;

REVOKE ALL ON public.integration_clients FROM anon;
REVOKE ALL ON public.integration_message_requests FROM anon;
GRANT SELECT ON public.integration_clients_safe TO authenticated;
GRANT SELECT ON public.integration_message_requests TO authenticated;
GRANT ALL ON public.integration_clients TO service_role;
GRANT ALL ON public.integration_message_requests TO service_role;

COMMENT ON TABLE public.integration_clients IS
  'Credencial e política de um sistema interno da Promo autorizado a enviar mensagem pelo Zapp Web V2 (chave zk_live_*, hash com pepper, identidade técnica própria).';
COMMENT ON TABLE public.integration_message_requests IS
  'Registro idempotente de cada pedido de envio recebido pelo gateway (Idempotency-Key + hash do corpo), com destino, canal e status final.';

-- 5) Helpers ---------------------------------------------------------------
-- Variante canônica do telefone (E.164 brasileiro) + variante sem o DDI 55,
-- para casar contatos legados cadastrados sem o prefixo do país.
CREATE OR REPLACE FUNCTION public.integration_phone_variants(p_phone text)
RETURNS text[]
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_digits text := regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g');
BEGIN
  IF v_digits = '' THEN
    RETURN ARRAY[]::text[];
  END IF;
  IF length(v_digits) IN (10, 11) THEN
    v_digits := '55' || v_digits;
  END IF;
  IF length(v_digits) NOT BETWEEN 12 AND 15 THEN
    RETURN ARRAY[]::text[];
  END IF;
  IF left(v_digits, 2) = '55' AND length(v_digits) >= 12 THEN
    RETURN ARRAY[v_digits, right(v_digits, length(v_digits) - 2)];
  END IF;
  RETURN ARRAY[v_digits];
END;
$function$;

REVOKE ALL ON FUNCTION public.integration_phone_variants(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.integration_phone_variants(text) TO service_role;

-- 6) Identidade técnica: perfil do cliente de integração --------------------
CREATE OR REPLACE FUNCTION public.integration_register_agent_profile(
  p_user_id uuid,
  p_name text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_profile_id uuid;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL
     OR NOT EXISTS (SELECT 1 FROM auth.users AS u WHERE u.id = p_user_id) THEN
    RAISE EXCEPTION 'agent_user_not_found' USING ERRCODE = '22023';
  END IF;
  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION 'invalid_integration_client_name' USING ERRCODE = '22023';
  END IF;

  UPDATE public.profiles AS profile
  SET kind = 'integration',
      is_active = true,
      name = COALESCE(NULLIF(btrim(profile.name), ''), btrim(p_name))
  WHERE profile.user_id = p_user_id
  RETURNING profile.id INTO v_profile_id;

  IF v_profile_id IS NULL THEN
    INSERT INTO public.profiles (user_id, name, is_active, kind)
    VALUES (p_user_id, btrim(p_name), true, 'integration')
    RETURNING id INTO v_profile_id;
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (p_user_id, 'agent'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN v_profile_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.integration_register_agent_profile(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.integration_register_agent_profile(uuid, text) TO service_role;

-- 7) Criação/revogação de cliente (chamada pela edge integration-admin) -----
CREATE OR REPLACE FUNCTION public.integration_create_client(
  p_slug text,
  p_name text,
  p_agent_user_id uuid,
  p_key_prefix text,
  p_key_hash text DEFAULT NULL,
  p_default_whatsapp_connection_id uuid DEFAULT NULL,
  p_default_queue_id uuid DEFAULT NULL,
  p_contact_tag text DEFAULT NULL,
  p_rate_limit_per_minute integer DEFAULT 60,
  p_allowed_channels text[] DEFAULT ARRAY['whatsapp']::text[]
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_profile_id uuid;
  v_client_id uuid;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;

  v_profile_id := public.integration_register_agent_profile(p_agent_user_id, p_name);

  INSERT INTO public.integration_clients (
    slug, name, key_prefix, key_hash, agent_profile_id, allowed_channels,
    default_whatsapp_connection_id, default_queue_id, contact_tag,
    rate_limit_per_minute, created_by
  ) VALUES (
    lower(btrim(p_slug)), btrim(p_name), p_key_prefix, p_key_hash, v_profile_id,
    p_allowed_channels, p_default_whatsapp_connection_id, p_default_queue_id,
    NULLIF(btrim(COALESCE(p_contact_tag, '')), ''), p_rate_limit_per_minute, auth.uid()
  )
  RETURNING id INTO v_client_id;

  RETURN jsonb_build_object(
    'client_id', v_client_id,
    'agent_profile_id', v_profile_id,
    'slug', lower(btrim(p_slug))
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.integration_create_client(text, text, uuid, text, text, uuid, uuid, text, integer, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.integration_create_client(text, text, uuid, text, text, uuid, uuid, text, integer, text[]) TO service_role;

CREATE OR REPLACE FUNCTION public.integration_revoke_client(p_client_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  UPDATE public.integration_clients AS client
  SET is_active = false,
      revoked_at = COALESCE(client.revoked_at, statement_timestamp())
  WHERE client.id = p_client_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.integration_revoke_client(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.integration_revoke_client(uuid) TO service_role;

-- 8) Autenticação da chave (chamada pela edge integration-send) -------------
CREATE OR REPLACE FUNCTION public.integration_authorize_key(p_key_hash text)
RETURNS TABLE(
  client_id uuid,
  slug text,
  agent_user_id uuid,
  agent_profile_id uuid,
  allowed_channels text[],
  rate_limit_per_minute integer,
  default_whatsapp_connection_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF p_key_hash IS NULL OR p_key_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT client.id, client.slug, profile.user_id, client.agent_profile_id,
         client.allowed_channels, client.rate_limit_per_minute,
         client.default_whatsapp_connection_id
  FROM public.integration_clients AS client
  JOIN public.profiles AS profile ON profile.id = client.agent_profile_id
  WHERE client.key_hash = p_key_hash
    AND client.is_active = true
    AND client.revoked_at IS NULL
    AND profile.is_active = true;

  UPDATE public.integration_clients AS client
  SET last_used_at = statement_timestamp()
  WHERE client.key_hash = p_key_hash
    AND client.is_active = true
    AND (client.last_used_at IS NULL
      OR client.last_used_at < statement_timestamp() - interval '1 minute');
END;
$function$;

REVOKE ALL ON FUNCTION public.integration_authorize_key(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.integration_authorize_key(text) TO service_role;

-- 9.1) Cliente por slug -----------------------------------------------------
-- O canal antigo dos sistemas internos autentica com um Bearer unico de env
-- (`ZAPP_INTEGRATION_API_KEY`). Esse segredo nao tem hash no banco: quem o
-- compara e a edge. Esta funcao devolve o MESMO contexto de chave para o
-- cliente pre-registrado (slug `legacy-bearer`), para que o contrato antigo
-- continue funcionando enquanto os sistemas migram para a chave por cliente.
CREATE OR REPLACE FUNCTION public.integration_client_by_slug(p_slug text)
RETURNS TABLE(
  client_id uuid,
  slug text,
  agent_user_id uuid,
  agent_profile_id uuid,
  allowed_channels text[],
  rate_limit_per_minute integer,
  default_whatsapp_connection_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF p_slug IS NULL OR btrim(p_slug) = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT client.id, client.slug, profile.user_id, client.agent_profile_id,
         client.allowed_channels, client.rate_limit_per_minute,
         client.default_whatsapp_connection_id
  FROM public.integration_clients AS client
  JOIN public.profiles AS profile ON profile.id = client.agent_profile_id
  WHERE client.slug = lower(btrim(p_slug))
    AND client.is_active = true
    AND client.revoked_at IS NULL
    AND profile.is_active = true;

  UPDATE public.integration_clients AS client
  SET last_used_at = statement_timestamp()
  WHERE client.slug = lower(btrim(p_slug))
    AND client.is_active = true
    AND (client.last_used_at IS NULL
      OR client.last_used_at < statement_timestamp() - interval '1 minute');
END;
$function$;

REVOKE ALL ON FUNCTION public.integration_client_by_slug(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.integration_client_by_slug(text) TO service_role;

-- 9) Destino: contato do colaborador ---------------------------------------
CREATE OR REPLACE FUNCTION public.integration_find_or_create_contact(
  p_client_id uuid,
  p_phone text,
  p_name text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  client public.integration_clients%ROWTYPE;
  v_variants text[];
  v_contact_id uuid;
  v_consent text;
  v_connection_id uuid;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO client
  FROM public.integration_clients AS c
  WHERE c.id = p_client_id AND c.is_active = true AND c.revoked_at IS NULL
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'integration_client_inactive' USING ERRCODE = '42501';
  END IF;

  v_variants := public.integration_phone_variants(p_phone);
  IF COALESCE(array_length(v_variants, 1), 0) = 0 THEN
    RAISE EXCEPTION 'invalid_recipient_phone' USING ERRCODE = '22023';
  END IF;

  SELECT contact.id, contact.consent_status INTO v_contact_id, v_consent
  FROM public.contacts AS contact
  WHERE regexp_replace(contact.phone, '\D', '', 'g') = ANY(v_variants)
    AND contact.deleted_at IS NULL
  ORDER BY contact.created_at
  LIMIT 1
  FOR UPDATE;

  IF v_contact_id IS NOT NULL THEN
    IF v_consent = 'revoked' THEN
      RAISE EXCEPTION 'recipient_suppressed' USING ERRCODE = '42501';
    END IF;
    UPDATE public.contacts AS contact
    SET whatsapp_connection_id = COALESCE(contact.whatsapp_connection_id, client.default_whatsapp_connection_id)
    WHERE contact.id = v_contact_id
      AND contact.whatsapp_connection_id IS NULL
      AND client.default_whatsapp_connection_id IS NOT NULL;
    RETURN v_contact_id;
  END IF;

  v_connection_id := client.default_whatsapp_connection_id;

  INSERT INTO public.contacts (phone, name, whatsapp_connection_id, queue_id)
  VALUES (
    v_variants[1],
    COALESCE(NULLIF(btrim(COALESCE(p_name, '')), ''), v_variants[1]),
    v_connection_id,
    client.default_queue_id
  )
  ON CONFLICT (phone) DO NOTHING
  RETURNING id INTO v_contact_id;

  IF v_contact_id IS NULL THEN
    SELECT contact.id INTO v_contact_id
    FROM public.contacts AS contact
    WHERE regexp_replace(contact.phone, '\D', '', 'g') = ANY(v_variants)
      AND contact.deleted_at IS NULL
    ORDER BY contact.created_at
    LIMIT 1;
  END IF;

  IF v_contact_id IS NULL THEN
    RAISE EXCEPTION 'recipient_not_resolvable' USING ERRCODE = 'P0002';
  END IF;
  RETURN v_contact_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.integration_find_or_create_contact(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.integration_find_or_create_contact(uuid, text, text) TO service_role;

-- 10) Enfileiramento: contato ----------------------------------------------
-- Espelha o insert de enqueue_outbound_message (mesma fila, mesmas garantias), com
-- agent_id = identidade técnica do cliente e sem exigir auth.uid() de atendente.
CREATE OR REPLACE FUNCTION public.enqueue_integration_outbound_message(
  p_client_id uuid,
  p_contact_id uuid,
  p_client_message_id uuid,
  p_content text,
  p_message_type text DEFAULT 'text',
  p_media_url text DEFAULT NULL,
  p_caption text DEFAULT NULL
) RETURNS public.messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  client public.integration_clients%ROWTYPE;
  v_message_type text := COALESCE(NULLIF(p_message_type, ''), 'text');
  v_connection_id uuid;
  v_message public.messages%ROWTYPE;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO client
  FROM public.integration_clients AS c
  WHERE c.id = p_client_id AND c.is_active = true AND c.revoked_at IS NULL
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'integration_client_inactive' USING ERRCODE = '42501';
  END IF;

  IF p_contact_id IS NULL OR p_client_message_id IS NULL
     OR p_content IS NULL OR length(p_content) > 4096
     OR v_message_type NOT IN ('text', 'image', 'audio', 'video', 'document', 'sticker')
     OR length(COALESCE(p_media_url, '')) > 4096
     OR (p_media_url IS NOT NULL AND p_media_url !~ '^https://')
     OR (v_message_type <> 'text' AND p_media_url IS NULL) THEN
    RAISE EXCEPTION 'invalid_outbound_message' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.contacts AS contact WHERE contact.id = p_contact_id) THEN
    RAISE EXCEPTION 'message_contact_not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT connection.id INTO v_connection_id
  FROM public.whatsapp_connections AS connection
  WHERE connection.id = client.default_whatsapp_connection_id
    AND connection.status = 'connected'
    AND NULLIF(connection.instance_id, '') IS NOT NULL;
  IF v_connection_id IS NULL THEN
    SELECT connection.id INTO v_connection_id
    FROM public.contacts AS contact
    JOIN public.whatsapp_connections AS connection ON connection.id = contact.whatsapp_connection_id
    WHERE contact.id = p_contact_id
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

  PERFORM pg_advisory_xact_lock(
    hashtextextended('integration:' || p_client_id::text || ':' || p_client_message_id::text, 0)
  );

  INSERT INTO public.messages (
    contact_id, client_message_id, whatsapp_connection_id, agent_id,
    sender, content, message_type, media_url, caption, reply_to_id,
    is_read, status, external_id, status_updated_at, channel_type
  ) VALUES (
    p_contact_id, p_client_message_id, v_connection_id, client.agent_profile_id,
    'agent', p_content, v_message_type, p_media_url, NULLIF(p_caption, ''), NULL,
    true, 'sending', NULL, statement_timestamp(), 'whatsapp'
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
       OR v_message.agent_id IS DISTINCT FROM client.agent_profile_id
       OR v_message.sender IS DISTINCT FROM 'agent'
       OR v_message.content IS DISTINCT FROM p_content
       OR v_message.message_type IS DISTINCT FROM v_message_type
       OR v_message.media_url IS DISTINCT FROM p_media_url
       OR v_message.caption IS DISTINCT FROM NULLIF(p_caption, '') THEN
      RAISE EXCEPTION 'client_message_id_reused_with_different_payload'
        USING ERRCODE = '23505';
    END IF;
  END IF;

  RETURN v_message;
END;
$function$;

REVOKE ALL ON FUNCTION public.enqueue_integration_outbound_message(uuid, uuid, uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_integration_outbound_message(uuid, uuid, uuid, text, text, text, text) TO service_role;

-- 11) Enfileiramento: grupo de trabalho ------------------------------------
CREATE OR REPLACE FUNCTION public.enqueue_integration_group_outbound_message(
  p_client_id uuid,
  p_group_id uuid,
  p_client_message_id uuid,
  p_content text,
  p_message_type text DEFAULT 'text',
  p_media_url text DEFAULT NULL,
  p_caption text DEFAULT NULL
) RETURNS public.messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  client public.integration_clients%ROWTYPE;
  v_message_type text := COALESCE(NULLIF(p_message_type, ''), 'text');
  v_connection_id uuid;
  v_group_jid text;
  v_message public.messages%ROWTYPE;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO client
  FROM public.integration_clients AS c
  WHERE c.id = p_client_id AND c.is_active = true AND c.revoked_at IS NULL
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'integration_client_inactive' USING ERRCODE = '42501';
  END IF;

  IF p_group_id IS NULL OR p_client_message_id IS NULL
     OR p_content IS NULL OR length(p_content) > 4096
     OR v_message_type NOT IN ('text', 'image', 'audio', 'video', 'document', 'sticker')
     OR length(COALESCE(p_media_url, '')) > 4096
     OR (p_media_url IS NOT NULL AND p_media_url !~ '^https://')
     OR (v_message_type <> 'text' AND p_media_url IS NULL) THEN
    RAISE EXCEPTION 'invalid_outbound_message' USING ERRCODE = '22023';
  END IF;

  SELECT grp.group_id INTO v_group_jid
  FROM public.whatsapp_groups AS grp
  WHERE grp.id = p_group_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'message_group_not_authorized' USING ERRCODE = '42501';
  END IF;
  IF v_group_jid IS NULL OR v_group_jid !~ '^[0-9][0-9-]*@g[.]us$' THEN
    RAISE EXCEPTION 'message_group_not_deliverable' USING ERRCODE = '22023';
  END IF;

  SELECT connection.id INTO v_connection_id
  FROM public.whatsapp_connections AS connection
  WHERE connection.id = client.default_whatsapp_connection_id
    AND connection.status = 'connected'
    AND NULLIF(connection.instance_id, '') IS NOT NULL;
  IF v_connection_id IS NULL THEN
    SELECT connection.id INTO v_connection_id
    FROM public.whatsapp_groups AS grp
    JOIN public.whatsapp_connections AS connection ON connection.id = grp.whatsapp_connection_id
    WHERE grp.id = p_group_id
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

  PERFORM pg_advisory_xact_lock(
    hashtextextended('integration-group:' || p_client_id::text || ':' || p_client_message_id::text, 0)
  );

  INSERT INTO public.messages (
    contact_id, whatsapp_group_id, client_message_id, whatsapp_connection_id, agent_id,
    sender, content, message_type, media_url, caption, reply_to_id,
    is_read, status, external_id, status_updated_at, channel_type
  ) VALUES (
    NULL, p_group_id, p_client_message_id, v_connection_id, client.agent_profile_id,
    'agent', p_content, v_message_type, p_media_url, NULLIF(p_caption, ''), NULL,
    true, 'sending', NULL, statement_timestamp(), 'whatsapp'
  )
  ON CONFLICT (whatsapp_group_id, client_message_id)
    WHERE client_message_id IS NOT NULL AND whatsapp_group_id IS NOT NULL
  DO NOTHING RETURNING * INTO v_message;

  IF v_message.id IS NULL THEN
    SELECT * INTO v_message
    FROM public.messages AS message
    WHERE message.whatsapp_group_id = p_group_id
      AND message.client_message_id = p_client_message_id;
    IF v_message.id IS NULL
       OR v_message.agent_id IS DISTINCT FROM client.agent_profile_id
       OR v_message.sender IS DISTINCT FROM 'agent'
       OR v_message.content IS DISTINCT FROM p_content
       OR v_message.message_type IS DISTINCT FROM v_message_type
       OR v_message.media_url IS DISTINCT FROM p_media_url
       OR v_message.caption IS DISTINCT FROM NULLIF(p_caption, '') THEN
      RAISE EXCEPTION 'client_message_id_reused_with_different_payload'
        USING ERRCODE = '23505';
    END IF;
  END IF;

  RETURN v_message;
END;
$function$;

REVOKE ALL ON FUNCTION public.enqueue_integration_group_outbound_message(uuid, uuid, uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_integration_group_outbound_message(uuid, uuid, uuid, text, text, text, text) TO service_role;

-- 11.1) Ledger de idempotencia do pedido -----------------------------------
-- `integration_begin_request` e o UNICO lugar que decide se um pedido e novo.
-- Reuso da mesma Idempotency-Key com outro conteudo (request_hash diferente)
-- e conflito explicito; com o mesmo conteudo e replay idempotente.
CREATE OR REPLACE FUNCTION public.integration_begin_request(
  p_client_id uuid,
  p_idempotency_key uuid,
  p_request_hash text,
  p_destination_kind text,
  p_contact_id uuid DEFAULT NULL,
  p_whatsapp_group_id uuid DEFAULT NULL,
  p_channel_requested text DEFAULT 'whatsapp',
  p_reference_type text DEFAULT NULL,
  p_reference_id text DEFAULT NULL,
  p_reference_url text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_existing public.integration_message_requests%ROWTYPE;
  v_request_id uuid;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.integration_clients AS client
    WHERE client.id = p_client_id AND client.is_active = true AND client.revoked_at IS NULL
  ) THEN
    RAISE EXCEPTION 'integration_client_inactive' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.integration_message_requests (
    client_id, idempotency_key, request_hash, destination_kind, contact_id,
    whatsapp_group_id, channel_requested, reference_type, reference_id,
    reference_url, metadata, status
  ) VALUES (
    p_client_id, p_idempotency_key, p_request_hash, p_destination_kind, p_contact_id,
    p_whatsapp_group_id, p_channel_requested, p_reference_type, p_reference_id,
    p_reference_url, COALESCE(p_metadata, '{}'::jsonb), 'accepted'
  )
  ON CONFLICT (client_id, idempotency_key) DO NOTHING
  RETURNING id INTO v_request_id;

  IF v_request_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'request_id', v_request_id,
      'idempotent', false,
      'status', 'accepted',
      'message_id', NULL
    );
  END IF;

  SELECT * INTO v_existing
  FROM public.integration_message_requests AS request
  WHERE request.client_id = p_client_id
    AND request.idempotency_key = p_idempotency_key;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'idempotency_conflict' USING ERRCODE = '23505';
  END IF;
  IF v_existing.request_hash IS DISTINCT FROM p_request_hash THEN
    RAISE EXCEPTION 'idempotency_conflict' USING ERRCODE = '23505';
  END IF;

  RETURN jsonb_build_object(
    'request_id', v_existing.id,
    'idempotent', true,
    'status', v_existing.status,
    'message_id', v_existing.message_id,
    'error_code', v_existing.error_code
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.integration_begin_request(uuid, uuid, text, text, uuid, uuid, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.integration_begin_request(uuid, uuid, text, text, uuid, uuid, text, text, text, text, jsonb) TO service_role;

-- Grava o desfecho do pedido: mensagem enfileirada ou codigo de erro estavel.
CREATE OR REPLACE FUNCTION public.integration_finish_request(
  p_request_id uuid,
  p_message_id uuid DEFAULT NULL,
  p_error_code text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_status text;
  v_message_id uuid;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;

  v_status := CASE WHEN p_error_code IS NULL THEN 'accepted' ELSE 'failed' END;

  UPDATE public.integration_message_requests AS request
  SET message_id = COALESCE(p_message_id, request.message_id),
      error_code = p_error_code,
      channel_used = CASE WHEN p_error_code IS NULL THEN 'whatsapp' ELSE request.channel_used END,
      status = CASE WHEN request.status = 'accepted' THEN v_status ELSE request.status END,
      updated_at = statement_timestamp()
  WHERE request.id = p_request_id
  RETURNING request.status, request.message_id INTO v_status, v_message_id;

  RETURN jsonb_build_object('status', v_status, 'message_id', v_message_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.integration_finish_request(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.integration_finish_request(uuid, uuid, text) TO service_role;

-- 12) Status da mensagem de volta para o pedido ----------------------------
-- Só avança (accepted -> sent -> delivered -> read); 'failed' apenas enquanto o
-- pedido ainda não foi entregue. Repetir o mesmo status não muda nada.
CREATE OR REPLACE FUNCTION public.integration_request_track_message_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_status text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  v_status := CASE NEW.status
    WHEN 'sending' THEN 'accepted'
    WHEN 'sent' THEN 'sent'
    WHEN 'delivered' THEN 'delivered'
    WHEN 'read' THEN 'read'
    WHEN 'failed' THEN 'failed'
    ELSE NULL
  END;

  IF v_status IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE public.integration_message_requests AS request
  SET status = v_status,
      channel_used = COALESCE(request.channel_used, 'whatsapp'),
      updated_at = statement_timestamp()
  WHERE request.message_id = NEW.id
    AND (
      (v_status = 'failed' AND request.status IN ('accepted', 'sent'))
      OR (
        v_status <> 'failed'
        AND CASE request.status
          WHEN 'accepted' THEN 0
          WHEN 'sent' THEN 1
          WHEN 'delivered' THEN 2
          WHEN 'read' THEN 3
          ELSE 9
        END < CASE v_status
          WHEN 'sent' THEN 1
          WHEN 'delivered' THEN 2
          WHEN 'read' THEN 3
          ELSE 9
        END
      )
    );

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.integration_request_track_message_status() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_integration_track_message_status ON public.messages;
CREATE TRIGGER trg_integration_track_message_status
AFTER UPDATE OF status ON public.messages
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.integration_request_track_message_status();

COMMIT;