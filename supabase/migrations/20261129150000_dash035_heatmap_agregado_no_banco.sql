-- DASH-035 — heatmap de atividade agregado no banco
--
-- O componente carregava `messages.created_at` do período inteiro (até 1 ano) para
-- o navegador e contava os dias em JavaScript. Em contas com muito tráfego isso são
-- milhares de linhas por carregamento, e o `fetchAllRows` corta em 100 páginas de
-- 1.000 — acima disso o heatmap mostrava menos mensagens do que existiam, sem aviso.
--
-- Esta função devolve uma linha por dia (no máximo 366), independentemente do
-- volume de mensagens. Os limiares de nível (0/20/50/80) continuam no componente:
-- aqui só se conta.

CREATE OR REPLACE FUNCTION public.messages_daily_counts(
  p_from timestamptz,
  p_to   timestamptz
)
RETURNS TABLE (dia date, total bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $$
  SELECT (created_at AT TIME ZONE 'America/Sao_Paulo')::date AS dia,
         count(*)::bigint                                   AS total
  FROM public.messages
  WHERE created_at >= p_from
    AND created_at <  p_to
  GROUP BY 1
  ORDER BY 1;
$$;

COMMENT ON FUNCTION public.messages_daily_counts(timestamptz, timestamptz) IS
  'DASH-035: contagem de mensagens por dia (fuso America/Sao_Paulo) — substitui a leitura de linhas cruas no heatmap.';

GRANT EXECUTE ON FUNCTION public.messages_daily_counts(timestamptz, timestamptz) TO authenticated;
REVOKE ALL ON FUNCTION public.messages_daily_counts(timestamptz, timestamptz) FROM PUBLIC, anon;

-- Rollback: DROP FUNCTION IF EXISTS public.messages_daily_counts(timestamptz, timestamptz);
