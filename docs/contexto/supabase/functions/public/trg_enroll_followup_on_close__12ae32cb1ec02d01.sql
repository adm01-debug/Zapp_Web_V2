CREATE OR REPLACE FUNCTION public.trg_enroll_followup_on_close()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM public.enroll_followup_sequence(NEW.contact_id, 'ticket_resolved');
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'trg_enroll_followup_on_close: %', SQLERRM;
    RETURN NEW;
END;
$function$
