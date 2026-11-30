CREATE OR REPLACE FUNCTION public.nps_metrics(p_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_to timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(total_responses bigint, promoters bigint, passives bigint, detractors bigint, nps_score numeric, avg_score numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  WITH base AS (
    SELECT score
    FROM public.nps_surveys
    WHERE (p_from IS NULL OR created_at >= p_from)
      AND (p_to   IS NULL OR created_at <  p_to)
  ),
  contagem AS (
    SELECT
      count(*)::bigint                                              AS total,
      count(*) FILTER (WHERE score >= 9)::bigint                    AS prom,
      count(*) FILTER (WHERE score >= 7 AND score <= 8)::bigint     AS pass,
      count(*) FILTER (WHERE score <= 6)::bigint                    AS detr,
      coalesce(avg(score), 0)                                       AS media
    FROM base
  )
  SELECT
    total,
    prom,
    pass,
    detr,
    CASE WHEN total = 0 THEN 0
         ELSE round(((prom - detr)::numeric / total) * 100)
    END                                                   AS nps_score,
    round(media, 1)                                       AS avg_score
  FROM contagem;
$function$
