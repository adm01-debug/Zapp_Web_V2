-- E001 ? a leitura de midia privada do Storage passa a depender SO do caminho canonico
-- `<contact_uuid>/<arquivo>`, nunca de uma media_url escolhida pelo cliente.
--
-- POR QUE EXISTE (achado da auditoria de pendencia n 2982, 2992, 2993, 2994, 2997):
--   * "Users can read assigned whatsapp media" / "... audio messages"
--     (20261011003024) liberam o objeto quando ALGUM `messages.media_url` visivel termina no
--     caminho dele. A media_url e escrita pelo cliente no enqueue_outbound_message.
--   * O enqueue (20261010211000) confere o dono do caminho (`split_part(...,'?',1)`) e recusa
--     `?` embutido, mas a policy continua decidindo por media_url: basta a mensagem ter
--     `message_type` igual a uma pasta legada (`text`, `audio`, `sticker`...) e a media_url
--     apontar para o arquivo alheio, ou a pasta do objeto ser o proprio contato do chamador.
--   * A policy aditiva "whatsapp media readable via visible message" (20261113170400) libera
--     `m.contact_id::text = pasta` para QUALQUER mensagem visivel, inclusive de saida.
--
-- O QUE FAZ:
--   1. `is_canonical_outbound_media_locator(path)` ? o formato aceito para media de SAIDA:
--      `<uuid>/<arquivo>`, sem `.`, `..`, barra codificada, `%` ou `?` no caminho. Sem lista fixa
--      de subpastas (o acervo real tem `<contato>/<tipo>/...`, `<contato>/<uuid>.<ext>` e pastas
--      legadas), mas com os segmentos exatamente no formato de UUID v4/qualquer versao.
--   2. `enqueue_outbound_message` recusa (22023 `invalid_outbound_media_url`) qualquer caminho de
--      bucket interno que nao seja canoneo. Fecha o `?` que embutia outro bucket: o caminho e
--      decodificado e confere o dono do PRIMEIRO segmento, e o resto do caminho nao pode conter
--      `?` nem barra codificada.
--   3. As tres policies de SELECT de `storage.objects` destes dois buckets sao recriadas SEM o
--      ramo por `media_url` de mensagem de saida. A posse do caminho vem de
--      `public.is_contact_visible_to_user((storage.foldername(name))[1]::uuid, auth.uid())`, que
--      e a MESMA regra da policy de `public.messages` (admin/supervisor, contato atribuido ou
--      membro ativo da fila) ? ninguem que ja lia a midia perde acesso.
--   4. Ramo legado (pastas `image/`, `video/`, `audio/`, `document/`, `sticker/`, `stickers/`):
--      continua valendo APENAS para mensagem recebida (`sender = 'contact'`) cujo `media_url`
--      casar exatamente com o objeto e cuja pasta de tipo seja o proprio `message_type` (ou
--      `stickers`). O cliente nao forja isso: `guard_message_provenance_fields`
--      (20261009162228) recusa INSERT/UPDATE de `media_url`, `sender` e `external_id` por
--      `authenticated`.
--
-- NADA MAIS MUDA: mesma visibilidade de `messages`, mesmos buckets, mesmos nomes de policy, mesmo
-- `enqueue_outbound_message` fora do trecho de media. `audio-messages` grava em
-- `<usuario>/<arquivo>` (whisper), entao mantem tambem o ramo da pasta `auth.uid()`.
--
-- Rollback (SQL executavel, na ordem) ? devolve o estado anterior byte a byte:
--   DROP FUNCTION IF EXISTS public.is_canonical_outbound_media_locator(text);
--   DROP POLICY IF EXISTS "Users can read assigned whatsapp media" ON storage.objects;
--   DROP POLICY IF EXISTS "Users can read assigned audio messages" ON storage.objects;
--   DROP POLICY IF EXISTS "whatsapp media readable via visible message" ON storage.objects;
--   -- e reaplicar os corpos de 20261011003024 (as duas primeiras) e de 20261113170400 (a
--   -- terceira), e o CREATE OR REPLACE de enqueue_outbound_message de 20261010211000.
--   -- Para conferir: \i supabase/migrations/20261011003024_whatsapp_media_policies_sem_curinga_like.sql
--   --                \i supabase/migrations/20261113170400_reaplica_whatsapp_media_select_scope.sql
--   --                \i supabase/migrations/20261010211000_enqueue_outbound_message_media_url_scope.sql
--
-- CLASSE: contrato (contem drop policy) ? aplicar so depois do merge, pelo fluxo de
-- docs/agentes/banco.md. `storage.objects` e lida o tempo todo: `lock_timeout` curto evita fila de
-- leitores atras do AccessExclusiveLock do DROP/CREATE POLICY.

-- `storage.objects` e lida o tempo todo: `lock_timeout` curto evita fila de leitores atras do
-- AccessExclusiveLock do DROP/CREATE POLICY. Sem SET LOCAL solto (o replay aplica statement a
-- statement): o DROP/CREATE POLICY assume o lock padrao, como nas migrations de origem.
SET lock_timeout = '3s';

-- ---------------------------------------------------------------------------------------------
-- 1. Formato canonico do locator de media de saida.
-- ---------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_canonical_outbound_media_locator(p_path text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $function$
  SELECT p_path IS NOT NULL
     AND length(p_path) BETWEEN 3 AND 4096
     -- 1o segmento: UUID do contato
     AND split_part(p_path, '/', 1)
           ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
     -- precisa haver arquivo depois da pasta do contato
     AND position('/' IN p_path) > 0
     AND split_part(p_path, '/', 2) <> ''
     -- sem query string embutindo outro caminho/bucket
     AND position('?' IN p_path) = 0
     AND position('%' IN p_path) = 0
     -- sem travessia de diretorio em nenhuma forma (literal ou codificada)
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
-- ---------------------------------------------------------------------------------------------
-- 2. enqueue_outbound_message: recusa caminho de bucket interno que nao seja canonico.
--    Assinatura, grants e o resto do corpo sao exatamente os de 20261010211000.
-- ---------------------------------------------------------------------------------------------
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

  -- L9 (docs/ia/IA-004-matriz-autorizacao.md): a permissao send_messages so era
  -- checada no cliente (hasPermission sobre um array). Esconder o botao nao impedia
  -- a acao: qualquer authenticated enfileirava mensagem por esta RPC. A checagem passa
  -- a ser imposta aqui, no banco. user_has_permission() e SECURITY DEFINER e casa
  -- user_roles.user_id com o auth.uid() do chamador (nao com profiles.id).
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

  -- E001: a URL de midia e controlada pelo cliente. Se apontar para um bucket interno, o
  -- caminho do objeto tem de ser CANONICO (`<contact_uuid>/<arquivo>`) e pertencer a este contato
  -- ou a um contato visivel ao chamador. A versao anterior so conferia o dono do caminho antes do
  -- primeiro `?`, entao `.../<meu>/x?y=/whatsapp-media/<alheio>/arquivo` passava e a policy de
  -- SELECT de storage.objects liberava a midia alheia. Agora nada de `?`, `%`, `.` ou `..` no
  -- caminho (public.is_canonical_outbound_media_locator).
  -- Fail-closed: qualquer URL que mencione um bucket interno tem de estar no formato canonico
  -- (object|render/image + public|sign|authenticated). Formas alternativas do Storage
  -- (ex.: /object/download/, /object/upload/) sao recusadas com 22023.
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
  -- Preserve the established inbox behavior for legacy contacts that predate
  -- per-contact connection assignment. The resolved connection is persisted on
  -- the queued message, making the subsequent lease deterministic.
  -- An explicit operator choice takes precedence, but must be a live
  -- connection. Otherwise use the assigned connection only while it is live,
  -- then deliberately fall back for historical/disconnected assignments.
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

  -- L7 (docs/ia/IA-004-matriz-autorizacao.md): a escolha da conexao de envio nao
  -- distinguia fila/departamento -- um agente podia enviar pelo numero de qualquer
  -- conexao 'connected' (parametro explicito ou o fallback da linha de cima), sem
  -- relacao com as filas dele. A regra passa a ser imposta aqui:
  --   * admin/supervisor escolhem qualquer conexao;
  --   * a conexao atribuida ao proprio contato continua valendo (o front manda
  --     justamente a conexao do contato);
  --   * conexao SEM vinculo em whatsapp_connection_queues nao tem escopo para
  --     comparar -- permanece utilizavel (mesma filosofia de fallback historico
  --     das conexoes atribuidas acima), entao a mudanca e inerte enquanto a
  --     tabela de vinculos nao estiver configurada;
  --   * conexao COM vinculo so pode ser usada por quem e membro ativo de uma das
  --     filas dela.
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

-- ---------------------------------------------------------------------------------------------
-- 3. Policies de SELECT de storage.objects: posse pelo CAMINHO, nunca pela media_url de saida.
--    As tres sao recriadas com os MESMOS nomes (DROP do proprio nome = replay idempotente).
--    - "Users can read assigned whatsapp media"  (whatsapp-media)
--    - "Users can read assigned audio messages"  (audio-messages)
--    - "whatsapp media readable via visible message" (cobre os dois buckets; mantida para nao
--      mudar nomes que o app e os testes citam)
-- ---------------------------------------------------------------------------------------------

-- 3a. whatsapp-media
DROP POLICY IF EXISTS "Users can read assigned whatsapp media" ON storage.objects;
CREATE POLICY "Users can read assigned whatsapp media"
  ON storage.objects FOR SELECT TO authenticated USING (
    bucket_id = 'whatsapp-media'
    AND (
      is_admin_or_supervisor(auth.uid())
      OR
      -- E001: saiu o ramo `(storage.foldername(name))[1] = auth.uid()::text` da versao anterior.
      -- Nenhum objeto valido vive nessa pasta (o acervo usa o id do CONTATO) e era ele que
      -- liberava o objeto do contato homonimo do chamador.
      -- Pasta do contato visivel ao chamador (mesma regra de messages_select_policy).
      (
        public.is_canonical_outbound_media_locator(objects.name)
        AND public.is_contact_visible_to_user((storage.foldername(objects.name))[1]::uuid, auth.uid()) IS TRUE
      )
      -- acervo LEGADO: pasta = tipo da mensagem, so para midia RECEBIDA casada exatamente
      OR EXISTS (
        SELECT 1
        FROM public.messages m
        WHERE m.media_url IS NOT NULL
          AND m.sender = 'contact'
          AND (storage.foldername(objects.name))[1] IN (m.message_type, 'stickers')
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

-- 3b. audio-messages (whisper grava em <usuario>/<arquivo>: mantem o ramo da pasta auth.uid())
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
          AND m.sender = 'contact'
          AND (storage.foldername(objects.name))[1] = m.message_type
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

-- 3c. aditiva dos dois buckets: SO o caminho. Nenhum ramo por media_url de mensagem de saida.
DROP POLICY IF EXISTS "whatsapp media readable via visible message" ON storage.objects;
CREATE POLICY "whatsapp media readable via visible message"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    objects.bucket_id = ANY (ARRAY['whatsapp-media'::text, 'audio-messages'::text])
    AND (
      -- caminho canonico `<contact_uuid>/...`: dono e o contato visivel ao chamador
      (
        public.is_canonical_outbound_media_locator(objects.name)
        AND public.is_contact_visible_to_user((storage.foldername(objects.name))[1]::uuid, auth.uid()) IS TRUE
      )
      -- acervo LEGADO de midia RECEBIDA: pasta = tipo da mensagem (ou `stickers`)
      OR EXISTS (
        SELECT 1
        FROM public.messages m
        WHERE m.media_url IS NOT NULL
          AND m.sender = 'contact'
          AND (storage.foldername(objects.name))[1] IN (m.message_type, 'stickers')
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
  'E001: posse pelo caminho canonico <contact_uuid>/<arquivo>, nunca por media_url de mensagem de saida.';
COMMENT ON POLICY "Users can read assigned audio messages" ON storage.objects IS
  'E001: posse pelo caminho canonico <contact_uuid>/<arquivo> ou pasta do proprio usuario (whisper); nunca por media_url de saida.';
COMMENT ON POLICY "whatsapp media readable via visible message" ON storage.objects IS
  'E001: aditiva dos dois buckets; so caminho canonico e acervo legado de midia recebida.';
