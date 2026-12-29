CREATE OR REPLACE FUNCTION public.copilot_conversa_aberta(p_contact_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid     uuid := auth.uid();
  v_sessao  record;
  v_dono    uuid;
  v_ultima  timestamptz;
BEGIN
  IF v_uid IS NULL OR public.is_contact_visible_to_user(p_contact_id, v_uid) IS NOT TRUE THEN
    RAISE EXCEPTION 'sem_acesso_ao_contato' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.feature_flags
              WHERE key = 'ai.capability.copilot_live' AND enabled = false)
     OR EXISTS (SELECT 1 FROM public.copilot_seller_settings s
                 WHERE s.seller_id = v_uid AND s.opted_in = false) THEN
    RETURN 'desligado';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.copilot_sessions WHERE conversation_id = p_contact_id) THEN
    -- Mesmas condicoes do gatilho de mensagem: cliente, com dono, nao excluido.
    SELECT p.user_id INTO v_dono
      FROM public.contacts c JOIN public.profiles p ON p.id = c.assigned_to
     WHERE c.id = p_contact_id AND c.deleted_at IS NULL
       AND NOT coalesce(c.is_lid_legacy, false)
       AND coalesce(c.contact_type, 'cliente') = 'cliente'
       AND NOT EXISTS (SELECT 1 FROM public.copilot_seller_settings s
                        WHERE s.seller_id = p.user_id AND s.opted_in = false);
    SELECT max(m.created_at) INTO v_ultima
      FROM public.messages m WHERE m.contact_id = p_contact_id AND m.sender = 'contact';
    IF v_dono IS NULL OR v_ultima IS NULL THEN
      RETURN 'sem_sessao';
    END IF;
    INSERT INTO public.copilot_sessions (conversation_id, contact_id, profile_id, last_contact_message_at)
    VALUES (p_contact_id, p_contact_id, v_dono, v_ultima)
    ON CONFLICT (conversation_id) DO NOTHING;
  END IF;

  UPDATE public.copilot_sessions
     SET aberta_por = v_uid, aberta_em = now()
   WHERE conversation_id = p_contact_id
  RETURNING id, profile_id, last_contact_message_at, last_processed_message_at INTO v_sessao;
  IF NOT FOUND THEN
    RETURN 'sem_sessao';
  END IF;
  IF v_sessao.last_contact_message_at IS NULL
     OR v_sessao.last_contact_message_at <= coalesce(v_sessao.last_processed_message_at, '-infinity') THEN
    RETURN 'em_dia';
  END IF;

  -- Reabrir varias vezes nao empilha pedido: um por conversa enquanto houver outro esperando.
  IF EXISTS (SELECT 1 FROM public.ai_jobs j
              WHERE j.kind = 'copilot.tick' AND j.status IN ('queued', 'running')
                AND j.payload ->> 'contact_id' = p_contact_id::text) THEN
    RETURN 'ja_pedida';
  END IF;
  INSERT INTO public.ai_jobs (idempotency_key, kind, function_name, user_id, payload, priority, available_at, max_attempts)
  VALUES (
    'copilot.tick:' || p_contact_id::text || ':' || floor(extract(epoch FROM now()) / 4)::bigint::text,
    'copilot.tick', 'copilot-live', v_uid,
    jsonb_build_object('session_id', v_sessao.id, 'contact_id', p_contact_id, 'profile_id', v_sessao.profile_id,
                       'aberta_por', v_uid),
    50, now(), 3)
  ON CONFLICT (idempotency_key) DO NOTHING;
  RETURN 'pedida';
END;
$function$
