CREATE OR REPLACE FUNCTION public.release_conversation(p_contact_id uuid, p_connection_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile uuid;
BEGIN
  SELECT id INTO v_profile FROM public.profiles WHERE user_id = auth.uid();
  IF v_profile IS NULL THEN
    RAISE EXCEPTION 'release_conversation: perfil não encontrado' USING ERRCODE = '42501';
  END IF;

  UPDATE public.conversation_ownership
     SET held_until = now(), updated_at = now()
   WHERE contact_id = p_contact_id
     AND whatsapp_connection_id = p_connection_id
     AND owner_kind = 'agent';

  RETURN FOUND;
END;
$function$
