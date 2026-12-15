-- DASH-035 (2a parte) — heatmap dia x hora agregado no banco
--
-- `ConversationHeatmap` (src/components/dashboard/ConversationHeatmap.tsx:59-62)
-- lia `messages.created_at` dos ultimos 30 dias SEM paginacao nem agregacao: o
-- PostgREST devolve no maximo 1.000 linhas (max_rows), entao o mapa dia x hora
-- parava no limite e subnotificava justamente nas contas com mais trafego. A
-- irma `messages_daily_counts` (20261129150000) resolveu a serie por dia; faltava
-- o cruzamento dia da semana x hora.
--
-- Mesmo desenho da irma: SECURITY INVOKER (RLS de `messages` continua valendo),
-- fuso America/Sao_Paulo (o mapa e lido em horario de Brasilia), no maximo
-- 7 x 24 = 168 linhas, independentemente do volume.
--
-- `extract(dow)`: 0 = domingo .. 6 = sabado, igual a `Date.getDay()` do
-- componente — a chave do mapa nao muda no front.

CREATE OR REPLACE FUNCTION public.messages_heatmap_day_hour(
  p_from timestamptz,
  p_to   timestamptz
)
RETURNS TABLE (dia_semana int, hora int, total bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $$
  SELECT extract(dow  FROM (created_at AT TIME ZONE 'America/Sao_Paulo'))::int AS dia_semana,
         extract(hour FROM (created_at AT TIME ZONE 'America/Sao_Paulo'))::int AS hora,
         count(*)::bigint                                                       AS total
  FROM public.messages
  WHERE created_at >= p_from
    AND created_at <  p_to
  GROUP BY 1, 2
  ORDER BY 1, 2;
$$;

COMMENT ON FUNCTION public.messages_heatmap_day_hour(timestamptz, timestamptz) IS
  'DASH-035: contagem de mensagens por dia da semana (0=Dom) x hora, fuso America/Sao_Paulo — substitui a leitura de linhas cruas no ConversationHeatmap.';

GRANT EXECUTE ON FUNCTION public.messages_heatmap_day_hour(timestamptz, timestamptz) TO authenticated;
REVOKE ALL ON FUNCTION public.messages_heatmap_day_hour(timestamptz, timestamptz) FROM PUBLIC, anon;

-- Rollback: DROP FUNCTION IF EXISTS public.messages_heatmap_day_hour(timestamptz, timestamptz);