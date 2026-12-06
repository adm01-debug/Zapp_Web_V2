-- DASH-034 — NPS sem teto de 500
--
-- O painel lia `.limit(500)` de `nps_surveys` e agregava no navegador: acima de 500
-- respostas o NPS mostrado era o das 500 mais recentes, apresentado como se fosse o
-- da base inteira.
--
-- Esta função agrega no banco, sobre TODAS as respostas do período. A contagem por
-- faixa (promotor 9-10, neutro 7-8, detrator 0-6) segue exatamente a regra que o
-- cliente usava — o número não muda de valor, muda de cobertura.

CREATE OR REPLACE FUNCTION public.nps_metrics(
  p_from timestamptz DEFAULT NULL,
  p_to   timestamptz DEFAULT NULL
)
RETURNS TABLE (
  total_responses bigint,
  promoters       bigint,
  passives        bigint,
  detractors      bigint,
  nps_score       numeric,
  avg_score       numeric
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $$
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
$$;

COMMENT ON FUNCTION public.nps_metrics(timestamptz, timestamptz) IS
  'DASH-034: NPS agregado sobre TODAS as respostas (sem teto de linha). Período é [p_from, p_to).';

GRANT EXECUTE ON FUNCTION public.nps_metrics(timestamptz, timestamptz) TO authenticated;
REVOKE ALL ON FUNCTION public.nps_metrics(timestamptz, timestamptz) FROM PUBLIC, anon;

-- Rollback: DROP FUNCTION IF EXISTS public.nps_metrics(timestamptz, timestamptz);
