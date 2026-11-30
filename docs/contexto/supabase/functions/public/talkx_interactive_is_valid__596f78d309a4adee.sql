CREATE OR REPLACE FUNCTION public.talkx_interactive_is_valid(p_value jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM public.talkx_validate_interactive(p_value);
  RETURN true;
EXCEPTION WHEN sqlstate '22023' THEN
  RETURN false;
END;
$function$
