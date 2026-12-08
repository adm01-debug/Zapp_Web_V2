CREATE OR REPLACE FUNCTION public.messages_heatmap_day_hour(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS TABLE(dia_semana integer, hora integer, total bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT extract(dow  FROM (created_at AT TIME ZONE 'America/Sao_Paulo'))::int AS dia_semana,
         extract(hour FROM (created_at AT TIME ZONE 'America/Sao_Paulo'))::int AS hora,
         count(*)::bigint                                                       AS total
  FROM public.messages
  WHERE created_at >= p_from
    AND created_at <  p_to
  GROUP BY 1, 2
  ORDER BY 1, 2;
$function$
