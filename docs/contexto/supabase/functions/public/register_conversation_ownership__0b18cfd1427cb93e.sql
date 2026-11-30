CREATE OR REPLACE FUNCTION public.register_conversation_ownership(p_contact_id uuid, p_connection_id uuid, p_minutes integer DEFAULT 30)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_profile uuid;
  v_until timestamptz;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'register_conversation_ownership: usuário não autenticado' USING ERRCODE = '42501';
  END IF;
  IF p_minutes IS NULL OR p_minutes <= 0 OR p_minutes > 720 THEN
    RAISE EXCEPTION 'register_conversation_ownership: p_minutes deve estar entre 1 e 720' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_profile FROM public.profiles WHERE user_id = v_user;
  IF v_profile IS NULL THEN
    RAISE EXCEPTION 'register_conversation_ownership: perfil não encontrado' USING ERRCODE = '42501';
  END IF;
  -- Só quem enxerga o contato pode assumir a conversa dele.
  IF NOT public.is_contact_visible_to_user(p_contact_id, v_user) THEN
    RAISE EXCEPTION 'register_conversation_ownership: contato fora do escopo do usuário' USING ERRCODE = '42501';
  END IF;

  v_until := now() + make_interval(mins => p_minutes);

  INSERT INTO public.conversation_ownership
    (contact_id, whatsapp_connection_id, owner_kind, owner_user_id, held_until, updated_at)
  VALUES (p_contact_id, p_connection_id, 'agent', v_profile, v_until, now())
  ON CONFLICT (contact_id, whatsapp_connection_id) DO UPDATE
    SET owner_kind = 'agent',
        owner_user_id = EXCLUDED.owner_user_id,
        held_until = EXCLUDED.held_until,
        updated_at = now();

  RETURN v_until;
END;
$function$
