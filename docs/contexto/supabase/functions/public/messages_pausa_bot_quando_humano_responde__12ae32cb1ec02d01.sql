CREATE OR REPLACE FUNCTION public.messages_pausa_bot_quando_humano_responde()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  -- Sem usuário na sessão = bot, ausência, automação ou webhook: não é humano.
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;
  -- Só vale a mensagem que o próprio usuário da sessão assina.
  IF NEW.agent_id IS DISTINCT FROM public.get_profile_id_for_user(v_uid) THEN
    RETURN NEW;
  END IF;

  PERFORM public.hold_conversation(NEW.contact_id, 30);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'messages_pausa_bot_quando_humano_responde: posse não registrada (%): %',
    SQLSTATE, SQLERRM;
  RETURN NEW;
END;
$function$
