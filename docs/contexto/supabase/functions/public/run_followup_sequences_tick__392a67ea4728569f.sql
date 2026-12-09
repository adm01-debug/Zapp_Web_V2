CREATE OR REPLACE FUNCTION public.run_followup_sequences_tick(p_limit integer DEFAULT 100)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM set_config('role', 'service_role', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  RETURN public.run_followup_sequences(greatest(1, least(coalesce(p_limit, 100), 1000)));
END;
$function$
