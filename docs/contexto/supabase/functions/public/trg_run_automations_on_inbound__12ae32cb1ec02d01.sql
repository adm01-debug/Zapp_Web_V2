CREATE OR REPLACE FUNCTION public.trg_run_automations_on_inbound()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Só mensagem de cliente e não apagada. `sender` do inbound é 'contact'.
  IF NEW.sender IS DISTINCT FROM 'contact' OR COALESCE(NEW.is_deleted, false) THEN
    RETURN NEW;
  END IF;

  PERFORM public.run_automations(
    'new_message',
    NEW.contact_id,
    NEW.content,
    'new_message:' || NEW.id::text,
    NEW.whatsapp_connection_id,
    NEW.agent_id
  );

  IF NEW.content IS NOT NULL AND btrim(NEW.content) <> '' THEN
    PERFORM public.run_automations(
      'keyword',
      NEW.contact_id,
      NEW.content,
      'keyword:' || NEW.id::text,
      NEW.whatsapp_connection_id,
      NEW.agent_id
    );
  END IF;

  -- `business_hours` é por conexão: mesma mensagem, condição de expediente.
  IF NEW.whatsapp_connection_id IS NOT NULL THEN
    PERFORM public.run_automations(
      'business_hours',
      NEW.contact_id,
      NEW.content,
      'business_hours:' || NEW.id::text,
      NEW.whatsapp_connection_id,
      NEW.agent_id
    );
  END IF;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Automação NUNCA pode impedir a gravação da mensagem do cliente.
    RAISE WARNING 'trg_run_automations_on_inbound: %', SQLERRM;
    RETURN NEW;
END;
$function$
