CREATE OR REPLACE FUNCTION public.sla_alert_severity(p_inicio timestamp with time zone, p_target_minutes integer, p_pct_para_risco integer DEFAULT 80)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT CASE
    WHEN p_inicio IS NULL
      OR p_target_minutes IS NULL
      OR p_target_minutes <= 0 THEN NULL
    WHEN extract(epoch FROM (now() - p_inicio)) / 60.0 >= p_target_minutes THEN 'breached'
    WHEN extract(epoch FROM (now() - p_inicio)) / 60.0 * 100.0 / p_target_minutes >= p_pct_para_risco THEN 'warning'
    ELSE NULL
  END;
$function$
