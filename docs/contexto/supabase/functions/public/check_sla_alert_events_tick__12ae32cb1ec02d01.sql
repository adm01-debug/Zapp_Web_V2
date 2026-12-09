CREATE OR REPLACE FUNCTION public.check_sla_alert_events_tick()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM set_config('role', 'service_role', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  RETURN public.check_sla_alert_events();
END;
$function$
