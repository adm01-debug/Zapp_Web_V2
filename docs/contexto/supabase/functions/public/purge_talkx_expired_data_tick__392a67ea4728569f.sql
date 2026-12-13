CREATE OR REPLACE FUNCTION public.purge_talkx_expired_data_tick(p_limit integer DEFAULT 1000)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM set_config('role', 'service_role', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  RETURN public.purge_talkx_expired_data(p_limit);
END;
$function$
