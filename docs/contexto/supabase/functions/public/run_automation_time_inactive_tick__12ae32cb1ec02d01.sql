CREATE OR REPLACE FUNCTION public.run_automation_time_inactive_tick()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM set_config('role', 'service_role', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  PERFORM public.run_automation_tag_events();
  RETURN public.run_automation_time_inactive();
END;
$function$
