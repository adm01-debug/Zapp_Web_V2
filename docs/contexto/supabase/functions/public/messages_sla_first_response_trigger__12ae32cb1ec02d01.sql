CREATE OR REPLACE FUNCTION public.messages_sla_first_response_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.agent_id IS NULL AND EXISTS (
    SELECT 1
      FROM public.csat_surveys cs
     WHERE cs.contact_id = NEW.contact_id
       AND cs.status = 'sent'
       AND btrim(cs.message_text) = btrim(NEW.content)
  ) THEN
    RETURN NULL;
  END IF;

  -- Instante da resposta = quando a mensagem EFETIVAMENTE saiu (status sent),
  -- nao quando foi criada. O created_at segue como fronteira de ordenacao.
  PERFORM public.register_first_response_internal(
    NEW.contact_id,
    coalesce(NEW.status_updated_at, NEW.created_at),
    NEW.created_at
  );
  RETURN NULL;
END;
$function$
