CREATE OR REPLACE FUNCTION public.trg_run_automations_on_tag_added()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_nova text;
BEGIN
  IF NEW.tags IS NULL OR NEW.tags IS NOT DISTINCT FROM OLD.tags THEN
    RETURN NEW;
  END IF;

  -- Etiqueta posta por pessoa: quem executa a automacao e o servidor, na rotina das automacoes
  -- (run_automation_tag_events). Aqui so entra na fila, e so a etiqueta que tem automacao ligada.
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    INSERT INTO public.automation_tag_events (contact_id, tag, requested_by)
    SELECT DISTINCT NEW.id, t, auth.uid() FROM unnest(NEW.tags) AS t
     WHERE t <> ALL (COALESCE(OLD.tags, '{}'::text[]))
       AND EXISTS (SELECT 1 FROM public.automations a WHERE a.is_active AND a.trigger_type = 'tag_added'
                      AND public.automation_trigger_matches(a.trigger_type, a.trigger_config, t,
                            NEW.id, NEW.whatsapp_connection_id, now()));
    RETURN NEW;
  END IF;

  FOR v_nova IN
    SELECT DISTINCT t FROM unnest(NEW.tags) AS t
     WHERE t <> ALL (COALESCE(OLD.tags, '{}'::text[]))
  LOOP
    PERFORM public.run_automations(
      'tag_added', NEW.id, v_nova,
      'tag_added:' || lower(btrim(v_nova)) || ':' || NEW.id::text || ':' || public.contact_conversation_key(NEW.id, transaction_timestamp()),
      NEW.whatsapp_connection_id, NEW.assigned_to, transaction_timestamp()
    );
  END LOOP;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'trg_run_automations_on_tag_added: %', SQLERRM;
    RETURN NEW;
END;
$function$
