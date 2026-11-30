CREATE OR REPLACE FUNCTION public.messages_daily_counts(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS TABLE(dia date, total bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT (created_at AT TIME ZONE 'America/Sao_Paulo')::date AS dia,
         count(*)::bigint                                   AS total
  FROM public.messages
  WHERE created_at >= p_from
    AND created_at <  p_to
  GROUP BY 1
  ORDER BY 1;
$function$
