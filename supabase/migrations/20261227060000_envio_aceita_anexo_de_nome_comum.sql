-- Envio de anexo deixa de recusar arquivo de nome comum.
--
-- CAUSA
-- enqueue_outbound_message recusava o ponto disfarcado com LIKE '%2e%2e%' e LIKE '%2e/'. No LIKE o "%"
-- e curinga: a regra recusava todo caminho com "2e" duas vezes, o que acontece ao acaso nos codigos
-- dos contatos e dos arquivos. Quem envia recebe 22023 (invalid_outbound_media_url) e a mensagem nao sai.
--
-- O QUE MUDA
-- So essas duas comparacoes. O resto do corpo e o da 20261113130000, que e o que esta no banco.
-- Continuam recusados: "..", o ponto disfarcado (%2e, %2E, %252e...), a barra invertida, o caminho vazio
-- e a pasta de contato fora do alcance de quem envia.
--
-- Idempotente. Nao toca em nenhuma linha de tabela.
--
-- ROLLBACK: recriar a funcao com o corpo da 20261113130000 (volta a recusar os nomes com "2e" duas vezes).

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

  -- SEC-DEFINER_GRANTS_STORAGE-01: a URL de midia e controlada pelo cliente. Se apontar para
  -- um bucket interno, o caminho do objeto tem de estar na pasta deste contato (ou de um
  -- contato do proprio chamador). Sem isso, a mensagem carregaria a URL do objeto de outra
  -- conversa e a policy de leitura do Storage liberaria a midia alheia.
  -- Fail-closed: qualquer URL que mencione um bucket interno tem de estar no formato canonico
  -- acima (object|render/image + public|sign|authenticated). Formas alternativas do Storage
  -- (ex.: /object/download/, /object/upload/, variante de sign fora do padrao) cairiam fora do
  -- IF abaixo e passariam sem escopo -- por isso sao recusadas aqui com 22023.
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
    IF v_media_path = ''
       OR v_media_path LIKE '%..%'
       -- Ponto disfarcado em qualquer camada (%2e, %252e...). Regex porque no LIKE o "%" e curinga.
       OR v_media_path ~* '%(25)*2e'
       OR position(chr(92) IN v_media_path) > 0 THEN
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
  -- A conexao resolvida e gravada na mensagem enfileirada (lease deterministico).
  -- 20261113130000 (P0-1): resolucao unica da conexao de envio. Sem fallback
  -- silencioso quando a conexao do contato/grupo caiu, e a fixture de E2E
  -- (instance_id 'E2E_FIXTURE') nunca e escolhida. Ver o helper abaixo.
  v_connection_id := public.resolve_outbound_whatsapp_connection(
    p_whatsapp_connection_id, v_assigned_connection_id
  );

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

DO $confere$
DECLARE
  v_corpo text := pg_get_functiondef('public.enqueue_outbound_message(uuid,uuid,text,text,text,uuid,uuid,text)'::regprocedure);
BEGIN
  IF position('LIKE ''%2e' IN v_corpo) > 0 OR position('%(25)*2e' IN v_corpo) = 0 THEN
    RAISE EXCEPTION 'enqueue_outbound_message: conferencia do caminho da midia nao foi trocada';
  END IF;
  IF has_function_privilege('anon', 'public.enqueue_outbound_message(uuid,uuid,text,text,text,uuid,uuid,text)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.enqueue_outbound_message(uuid,uuid,text,text,text,uuid,uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'enqueue_outbound_message: permissoes inesperadas';
  END IF;
END;
$confere$;
