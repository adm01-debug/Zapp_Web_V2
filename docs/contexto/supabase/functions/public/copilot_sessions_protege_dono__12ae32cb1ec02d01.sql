CREATE OR REPLACE FUNCTION public.copilot_sessions_protege_dono()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.aberta_por := NULL;
      NEW.aberta_em := NULL;
    ELSE
      NEW.aberta_por := OLD.aberta_por;
      NEW.aberta_em := OLD.aberta_em;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$
