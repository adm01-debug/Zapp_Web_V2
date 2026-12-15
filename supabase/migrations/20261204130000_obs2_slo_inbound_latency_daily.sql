-- OBS-2 — latência de primeira resposta agregada por dia (America/Sao_Paulo).
-- A view respeita o RLS de public.conversation_sla (security_invoker) e expõe
-- percentis que o painel não consegue calcular paginando linhas.
CREATE OR REPLACE VIEW public.slo_inbound_latency_daily
WITH (security_invoker = on) AS
WITH medido AS (
  SELECT
    (s.first_message_at AT TIME ZONE 'America/Sao_Paulo')::date AS dia,
    EXTRACT(EPOCH FROM (s.first_response_at - s.first_message_at)) AS segundos,
    COALESCE(s.first_response_breached, false) AS estourou
  FROM public.conversation_sla s
  WHERE s.first_message_at IS NOT NULL
    AND s.first_response_at IS NOT NULL
    AND s.first_response_at >= s.first_message_at
)
SELECT
  dia,
  COUNT(*)::int                                              AS respondidas,
  ROUND(AVG(segundos))::int                                  AS latencia_media_s,
  ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY segundos))::int  AS latencia_p50_s,
  ROUND(percentile_cont(0.9) WITHIN GROUP (ORDER BY segundos))::int  AS latencia_p90_s,
  ROUND(percentile_cont(0.95) WITHIN GROUP (ORDER BY segundos))::int AS latencia_p95_s,
  MAX(segundos)::int                                          AS latencia_maxima_s,
  COUNT(*) FILTER (WHERE estourou)::int                       AS estouradas,
  ROUND(100.0 * COUNT(*) FILTER (WHERE NOT estourou) / NULLIF(COUNT(*), 0), 2) AS dentro_do_prazo_pct
FROM medido
GROUP BY dia;

COMMENT ON VIEW public.slo_inbound_latency_daily IS
  'OBS-2: latência de 1a resposta por dia (SP) com p50/p90/p95 e % dentro do prazo. security_invoker: herda RLS de conversation_sla.';

GRANT SELECT ON public.slo_inbound_latency_daily TO authenticated;
GRANT SELECT ON public.slo_inbound_latency_daily TO service_role;
