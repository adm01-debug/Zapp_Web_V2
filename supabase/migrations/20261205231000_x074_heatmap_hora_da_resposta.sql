-- X074 — mapa de calor de Respostas pela hora da RESPOSTA.
--
-- Por que: `talkx_campaign_heatmap` (20261108201000) agrupa tudo pela hora do
-- ENVIO (`sent_at`) e conta `replied` dentro desse balde. A tela do relatorio
-- (tela 14) mostra "Respostas" pela hora em que a resposta chegou, entao a grade
-- continuava na amostra do navegador (REPORT_SAMPLE_LIMIT) mesmo com a RPC no ar.
--
-- Mudanca: a mesma resposta ganha as celulas da hora da resposta —
--   responded_dow / responded_hour / responded — sem tocar em dow/hour/sent/
--   delivered/replied. Quem nao conhece os campos novos continua igual (o front
--   so troca de fonte quando `responded` existe).
--
-- Semantica: uma resposta pertence ao balde (dia da semana, hora) de `replied_at`
-- no fuso da RPC; `responded` e o numero de respostas nesse balde, somado a partir
-- do balde do envio de cada destinatario (nao se perde linha nem se conta duas vezes).
--
-- Seguranca: mesma checagem de dono/admin da versao anterior (42501), SECURITY
-- DEFINER com search_path fixo, sem GRANT novo.
--
-- Rollback: reaplicar 20261108201000_talkx_x074_analytics_rpcs.sql.

DROP FUNCTION IF EXISTS public.talkx_campaign_heatmap(uuid);
CREATE OR REPLACE FUNCTION public.talkx_campaign_heatmap(p_campaign_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_profile_id uuid;
  v_tz text := 'America/Sao_Paulo';
  v_result jsonb;
BEGIN
  v_profile_id := (SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1);
  IF NOT EXISTS (
    SELECT 1 FROM public.talkx_campaigns c
    WHERE c.id = p_campaign_id
      AND (c.created_by = v_profile_id OR public.is_admin_or_supervisor(auth.uid()))
  ) THEN
    RAISE EXCEPTION 'not found' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'campaign_id', p_campaign_id,
    'tz', v_tz,
    'cells', COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'dow', dow, 'hour', hour,
          'sent', sent, 'delivered', delivered, 'replied', replied,
          'responded_dow', responded_dow, 'responded_hour', responded_hour, 'responded', responded
        )
        ORDER BY dow, hour, responded_dow NULLS FIRST, responded_hour NULLS FIRST
      ),
      '[]'::jsonb
    )
  )
  INTO v_result
  FROM (
    SELECT
      sub.dow, sub.hour, sub.sent, sub.delivered, sub.replied,
      resp.responded_dow, resp.responded_hour, coalesce(resp.responded, 0) AS responded
    FROM (
      SELECT
        EXTRACT(DOW FROM sent_at AT TIME ZONE v_tz)::int AS dow,
        EXTRACT(HOUR FROM sent_at AT TIME ZONE v_tz)::int AS hour,
        COUNT(*) AS sent,
        COUNT(*) FILTER (WHERE delivered_at IS NOT NULL) AS delivered,
        COUNT(*) FILTER (WHERE replied_at IS NOT NULL) AS replied
      FROM public.talkx_recipients
      WHERE campaign_id = p_campaign_id AND sent_at IS NOT NULL
      GROUP BY dow, hour
    ) sub
    -- X074: respostas por hora da RESPOSTA. Uma linha de (balde do envio x balde
    -- da resposta x quantas respostas); com a soma do front cada resposta cai no
    -- balde certo independentemente do balde do envio.
    LEFT JOIN (
      SELECT
        s.sdow AS sent_dow, s.shour AS sent_hour,
        EXTRACT(DOW FROM r.replied_at AT TIME ZONE v_tz)::int AS responded_dow,
        EXTRACT(HOUR FROM r.replied_at AT TIME ZONE v_tz)::int AS responded_hour,
        COUNT(*) AS responded
      FROM public.talkx_recipients r
      CROSS JOIN LATERAL (
        SELECT
          EXTRACT(DOW FROM r.sent_at AT TIME ZONE v_tz)::int AS sdow,
          EXTRACT(HOUR FROM r.sent_at AT TIME ZONE v_tz)::int AS shour
      ) s
      WHERE r.campaign_id = p_campaign_id
        AND r.sent_at IS NOT NULL
        AND r.replied_at IS NOT NULL
      GROUP BY s.sdow, s.shour,
               EXTRACT(DOW FROM r.replied_at AT TIME ZONE v_tz)::int,
               EXTRACT(HOUR FROM r.replied_at AT TIME ZONE v_tz)::int
    ) resp ON resp.sent_dow = sub.dow AND resp.sent_hour = sub.hour
  ) balde;

  RETURN COALESCE(
    v_result,
    jsonb_build_object('campaign_id', p_campaign_id, 'tz', v_tz, 'cells', '[]'::jsonb)
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.talkx_campaign_heatmap(uuid) TO authenticated;

COMMENT ON FUNCTION public.talkx_campaign_heatmap(uuid) IS
  'Talk X (X074): mapa de calor da campanha inteira. dow/hour/sent/delivered/replied agrupam pelo ENVIO (sent_at); responded_dow/responded_hour/responded trazem as respostas pela hora da RESPOSTA (replied_at), no fuso America/Sao_Paulo. So dono da campanha ou admin/supervisor (42501).';
