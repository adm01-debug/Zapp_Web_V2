-- Mensagem de cliente que o Zapp não recebeu volta para a conversa a partir da cópia do outro canal,
-- na data original e sem disparar nada: nem automação, nem robô, nem reabertura de conversa, nem
-- evento para outro sistema. Só acrescenta linhas; não altera nem apaga mensagem existente.
--
-- Os quatro gatilhos que agem quando chega mensagem de cliente continuam iguais para toda mensagem
-- normal. A diferença é uma condição a mais: eles se calam quando a própria transação declara que
-- está gravando mensagem recuperada, e só a função abaixo declara isso.

CREATE OR REPLACE TRIGGER trg_cliente_respondeu_outbox
  AFTER INSERT ON public.messages FOR EACH ROW
  WHEN (current_setting('app.mensagem_recuperada', true) IS DISTINCT FROM 'sim')
  EXECUTE FUNCTION public.cliente_respondeu_outbox_enfileirar();

CREATE OR REPLACE TRIGGER trg_conversation_reopen_on_inbound
  AFTER INSERT ON public.messages FOR EACH ROW
  WHEN (new.sender = 'contact'::text AND new.contact_id IS NOT NULL AND new.is_deleted IS NOT TRUE
        AND current_setting('app.mensagem_recuperada', true) IS DISTINCT FROM 'sim')
  EXECUTE FUNCTION public.handle_inbound_message_reopen();

CREATE OR REPLACE TRIGGER trg_copilot_tick_on_contact_message
  AFTER INSERT ON public.messages FOR EACH ROW
  WHEN (new.sender = 'contact'::text AND current_setting('app.mensagem_recuperada', true) IS DISTINCT FROM 'sim')
  EXECUTE FUNCTION public.enqueue_copilot_tick_on_contact_message();

CREATE OR REPLACE TRIGGER trg_run_automations_on_inbound
  AFTER INSERT ON public.messages FOR EACH ROW
  WHEN (current_setting('app.mensagem_recuperada', true) IS DISTINCT FROM 'sim')
  EXECUTE FUNCTION public.trg_run_automations_on_inbound();

CREATE OR REPLACE FUNCTION public.import_recovered_message(
  p_connection_id uuid,
  p_phone text,
  p_name text,
  p_content text,
  p_message_type text,
  p_created_at timestamptz,
  p_source text,
  p_source_id text
)
RETURNS TABLE(contact_id uuid, message_id uuid, outcome text)
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_external_id text := p_source || ':' || p_source_id;
  v_contact_id uuid;
  v_message_id uuid;
BEGIN
  IF coalesce(p_source, '') !~ '^[a-z0-9_-]{1,30}$' OR coalesce(p_source_id, '') !~ '^[A-Za-z0-9_-]{1,80}$' THEN
    RAISE EXCEPTION 'import_recovered_message: origem invalida' USING ERRCODE = '22023';
  END IF;
  IF p_message_type IS NULL OR p_message_type NOT IN ('text', 'image', 'audio', 'video', 'document') OR btrim(coalesce(p_content, '')) = '' THEN
    RAISE EXCEPTION 'import_recovered_message: tipo ou conteudo invalido' USING ERRCODE = '22023';
  END IF;
  IF length(v_clean) NOT BETWEEN 8 AND 15 OR p_created_at IS NULL OR p_created_at > now() THEN
    RAISE EXCEPTION 'import_recovered_message: telefone ou data invalidos' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.whatsapp_connections w WHERE w.id = p_connection_id) THEN
    RAISE EXCEPTION 'import_recovered_message: conexao inexistente' USING ERRCODE = '22023';
  END IF;

  -- Mesma trava da entrada normal: contato novo não nasce duas vezes.
  PERFORM pg_advisory_xact_lock(hashtext('ingest_inbound_message:' || CASE
    WHEN v_clean LIKE '55%' AND length(v_clean) = 13 AND substr(v_clean, 5, 1) = '9'
      THEN substr(v_clean, 1, 4) || substr(v_clean, 6)
    ELSE v_clean END));
  PERFORM set_config('app.mensagem_recuperada', 'sim', true);

  SELECT m.contact_id, m.id INTO v_contact_id, v_message_id
  FROM public.messages m WHERE m.external_id = v_external_id;
  IF v_message_id IS NOT NULL THEN
    PERFORM set_config('app.mensagem_recuperada', '', true);
    RETURN QUERY SELECT v_contact_id, v_message_id, 'ja_importada'::text;
    RETURN;
  END IF;

  -- Contato existente fica como está; só nasce quem nunca chegou ao Zapp.
  SELECT c.id INTO v_contact_id
  FROM public.contacts c
  WHERE c.phone = ANY(public.phone_variants(p_phone))
  ORDER BY (c.whatsapp_connection_id IS NOT DISTINCT FROM p_connection_id) DESC, c.created_at
  LIMIT 1;

  IF v_contact_id IS NOT NULL AND p_message_type = 'text' THEN
    -- A mesma mensagem com outro horário: a cópia às vezes marca a chegada, não o envio.
    SELECT m.id INTO v_message_id
    FROM public.messages m
    WHERE m.contact_id = v_contact_id AND m.sender = 'contact'
      AND m.created_at BETWEEN p_created_at - interval '30 minutes' AND p_created_at + interval '30 minutes'
      AND regexp_replace(lower(m.content), '\s+', '', 'g') = regexp_replace(lower(p_content), '\s+', '', 'g')
    LIMIT 1;
    IF v_message_id IS NOT NULL THEN
      PERFORM set_config('app.mensagem_recuperada', '', true);
      RETURN QUERY SELECT v_contact_id, v_message_id, 'ja_existe'::text;
      RETURN;
    END IF;
  END IF;

  IF v_contact_id IS NULL THEN
    INSERT INTO public.contacts AS c (phone, name, whatsapp_connection_id)
    VALUES (v_clean, coalesce(nullif(btrim(p_name), ''), v_clean), p_connection_id)
    RETURNING c.id INTO v_contact_id;
  END IF;

  -- Entra como lida: é registro do que passou, não aviso de mensagem nova.
  INSERT INTO public.messages AS m (
    contact_id, whatsapp_connection_id, content, message_type, sender, external_id, status, is_read, created_at, media_meta
  ) VALUES (
    v_contact_id, p_connection_id, p_content, p_message_type, 'contact', v_external_id, 'received', true, p_created_at,
    jsonb_build_object('recuperacao', jsonb_build_object(
      'status', 'mensagem_recuperada', 'origem', p_source, 'origem_id', p_source_id, 'em', now()))
  ) RETURNING m.id INTO v_message_id;

  PERFORM set_config('app.mensagem_recuperada', '', true);
  RETURN QUERY SELECT v_contact_id, v_message_id, 'recuperada'::text;
END;
$function$;

COMMENT ON FUNCTION public.import_recovered_message(uuid, text, text, text, text, timestamptz, text, text) IS
  'Grava, na data original e sem disparar gatilho de mensagem nova, a mensagem de cliente que faltava. Repetir a mesma origem não duplica. Só service_role.';

REVOKE ALL ON FUNCTION public.import_recovered_message(uuid, text, text, text, text, timestamptz, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.import_recovered_message(uuid, text, text, text, text, timestamptz, text, text) TO service_role;
