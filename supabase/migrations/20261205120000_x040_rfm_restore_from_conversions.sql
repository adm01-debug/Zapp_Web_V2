-- talkx_v4_x040_rfm_local_purchases_restore
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.talkx_recompute_purchase_metrics(integer);
--   DELETE FROM public.talkx_settings WHERE key = 'rfm_bands';
--
-- CONTEXTO (causa medida em producao, 2026-12-05, tnnnlkbymytvtqngbbqh):
--   A migration 20261103201500_remove_pagamentos_e_special_agent dropou
--   public.talkx_recompute_purchase_metrics(integer) junto com o modulo de pagamentos.
--   A justificativa do drop foi "0 chamadores em cron.job, no front, nas edges e em outras
--   funcoes". O criterio estava certo para pagamentos, mas o drop levou junto a UNICA
--   implementacao do X040 (RFM local), que seguia viva no repositorio e no painel.
--
--   Efeito medido antes desta migration:
--     * `/rpc/talkx_recompute_purchase_metrics` = AUSENTE no schema PostgREST;
--     * talkx_data_jobs tem a linha 'recompute_purchase_metrics' (1440 min, enabled=true)
--       EXIBIDA no painel "Jobs de dados" do Talk X em estado "nunca executou";
--     * talkx_contact_attributes com 1.000+ linhas e TODAS as colunas rfm_* / last_purchase_at /
--       orders_count / total_spent / avg_ticket em NULL/0 — o segmento RFM nunca foi calculado;
--     * o doc docs/pendencias/rfm-calculado-localmente-x040.md seguia PARCIAL ("Falta: funcao + job").
--   Ou seja: job registrado, colunas criadas, nenhum calculo. Trabalho parcial orfao.
--
-- POR QUE A FONTE MUDA (e continua mudando para PIOR):
--   A versao original lia public.contact_purchases, que a mesma 20261103201500 dropou.
--   Reaproveitar `contact_purchases` exigiria ressuscitar o modulo de pagamentos que o dono
--   mandou remover — regressao de produto, nao restauracao.
--
--   A fonte local de compra que sobrou no banco e public.talkx_conversions (a conversao de
--   campanha do Talk X, gravada por record_talkx_conversion e ja atribuida a contato via
--   talkx_recipients.contact_id). Ela e a receita que o ZAPP realmente produz.
--
-- CONTRATO de public.talkx_recompute_purchase_metrics(p_limit integer DEFAULT 5000):
--   * fonte: talkx_conversions com recipient -> talkx_recipients.contact_id; uma linha por
--     CONVERSAO (nao por campanha), pois o RFM mede pedidos, nao campanhas;
--   * so conta conversao com value > 0 (conversao sem receita informada nao vira pedido);
--   * grava last_purchase_at, orders_count, total_spent, avg_ticket, rfm_recency_days,
--     rfm_frequency (nota F), rfm_monetary (nota M), rfm_segment em talkx_contact_attributes;
--   * faixas R/F/M de 1 a 5 por public.talkx_settings.rfm_bands (default embutido:
--     recencia 30/90/180/365 dias; frequencia 1, 2, 4, 9; valor 100/500/1000/5000), e por
--     QUINTIS quando ha >= rfm_bands.monetary_min_buyers_for_quintiles compradores (padrao 100) —
--     o que so liga com base grande; abaixo disso as faixas fixas sao o criterio;
--   * SEGMENTO pela tabela de decisao versionada: Campeoes, Leais, Novos, Em potencial,
--     Em risco, Hibernando, Perdidos;
--   * contato SEM compra nunca vira "Hibernando": se a projecao existe e as compras
--     efetivas desapareceram, os campos de compra/RFM sao zerados;
--   * fuso America/Sao_Paulo na recencia;
--   * IDEMPOTENTE e paginado: p_limit limita os CANDIDATOS QUE MUDARAM por chamada
--     (nao os compradores), entao reexecutar sem compra nova devolve 0;
--   * devolve o numero de linhas alteradas;
--   * SECURITY DEFINER, EXECUTE so para service_role (job de manutencao).
--
-- Dependencias ja existentes em producao (conferidas): talkx_conversions,
-- talkx_recipients, talkx_contact_attributes, talkx_settings, talkx_data_jobs.
-- 100% ADITIVO: nenhuma tabela, coluna, policy ou grant existente muda.

-- ---------------------------------------------------------------------------
-- (1) Faixas RFM como valor de configuracao (a funcao cai no default embutido se ausente).
-- ---------------------------------------------------------------------------
INSERT INTO public.talkx_settings (key, value)
VALUES (
  'rfm_bands',
  '{"recency_days":[30,90,180,365],"frequency":[1,2,4,9],"monetary":[100,500,1000,5000],"monetary_min_buyers_for_quintiles":100}'::jsonb
)
ON CONFLICT (key) DO NOTHING;

-- ---------------------------------------------------------------------------
-- (2) O calculo.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.talkx_recompute_purchase_metrics(p_limit integer DEFAULT 5000)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_bands jsonb;
  v_recency integer[];
  v_frequency integer[];
  v_monetary numeric[];
  v_min_buyers integer;
  v_changed integer := 0;
BEGIN
  v_bands := COALESCE((SELECT value FROM public.talkx_settings WHERE key = 'rfm_bands'), '{}'::jsonb);

  v_recency := CASE WHEN jsonb_typeof(v_bands -> 'recency_days') = 'array'
    THEN ARRAY(SELECT x::integer FROM jsonb_array_elements_text(v_bands -> 'recency_days') AS t(x))
    ELSE ARRAY[30, 90, 180, 365] END;
  IF array_length(v_recency, 1) IS DISTINCT FROM 4 THEN v_recency := ARRAY[30, 90, 180, 365]; END IF;

  v_frequency := CASE WHEN jsonb_typeof(v_bands -> 'frequency') = 'array'
    THEN ARRAY(SELECT x::integer FROM jsonb_array_elements_text(v_bands -> 'frequency') AS t(x))
    ELSE ARRAY[1, 2, 4, 9] END;
  IF array_length(v_frequency, 1) IS DISTINCT FROM 4 THEN v_frequency := ARRAY[1, 2, 4, 9]; END IF;

  v_monetary := CASE WHEN jsonb_typeof(v_bands -> 'monetary') = 'array'
    THEN ARRAY(SELECT x::numeric FROM jsonb_array_elements_text(v_bands -> 'monetary') AS t(x))
    ELSE ARRAY[100, 500, 1000, 5000] END;
  IF array_length(v_monetary, 1) IS DISTINCT FROM 4 THEN v_monetary := ARRAY[100, 500, 1000, 5000]; END IF;

  v_min_buyers := COALESCE(NULLIF(v_bands ->> 'monetary_min_buyers_for_quintiles', '')::integer, 100);

  WITH effective_purchases AS (
    SELECT r.contact_id,
           cv.created_at AS purchased_at,
           cv.value      AS amount
    FROM public.talkx_conversions AS cv
    JOIN public.talkx_recipients AS r ON r.id = cv.recipient_id
    WHERE r.contact_id IS NOT NULL
      AND cv.created_at IS NOT NULL
      AND cv.value IS NOT NULL
      AND cv.value > 0
  ),
  buyers AS (
    SELECT p.contact_id,
           max(p.purchased_at) AS last_purchase_at,
           count(*)::integer AS orders_count,
           COALESCE(sum(p.amount), 0)::numeric(14,2) AS total_spent
    FROM effective_purchases AS p
    GROUP BY p.contact_id
  ),
  buyer_count AS (
    SELECT count(*)::integer AS n FROM buyers
  ),
  scored AS (
    SELECT b.contact_id,
           b.last_purchase_at,
           b.orders_count,
           b.total_spent,
           GREATEST(
             0,
             (now() AT TIME ZONE 'America/Sao_Paulo')::date
               - (b.last_purchase_at AT TIME ZONE 'America/Sao_Paulo')::date
           )::integer AS recency_days,
           ntile(5) OVER (ORDER BY b.total_spent, b.contact_id) AS monetary_quintile
    FROM buyers AS b
  ),
  noted AS (
    SELECT s.contact_id,
           s.last_purchase_at,
           s.orders_count,
           s.total_spent,
           s.recency_days,
           CASE WHEN s.recency_days <= v_recency[1] THEN 5
                WHEN s.recency_days <= v_recency[2] THEN 4
                WHEN s.recency_days <= v_recency[3] THEN 3
                WHEN s.recency_days <= v_recency[4] THEN 2
                ELSE 1 END AS r_note,
           CASE WHEN s.orders_count <= v_frequency[1] THEN 1
                WHEN s.orders_count <= v_frequency[2] THEN 2
                WHEN s.orders_count <= v_frequency[3] THEN 3
                WHEN s.orders_count <= v_frequency[4] THEN 4
                ELSE 5 END AS f_note,
           CASE WHEN (SELECT n FROM buyer_count) >= v_min_buyers THEN s.monetary_quintile::integer
                WHEN s.total_spent <= v_monetary[1] THEN 1
                WHEN s.total_spent <= v_monetary[2] THEN 2
                WHEN s.total_spent <= v_monetary[3] THEN 3
                WHEN s.total_spent <= v_monetary[4] THEN 4
                ELSE 5 END AS m_note
    FROM scored AS s
  ),
  final AS (
    SELECT n.contact_id,
           n.last_purchase_at,
           n.orders_count,
           n.total_spent,
           round(n.total_spent / NULLIF(n.orders_count, 0), 2)::numeric(14,2) AS avg_ticket,
           n.recency_days,
           n.r_note,
           n.f_note,
           n.m_note,
           CASE
             WHEN n.r_note >= 4 AND n.f_note >= 4 AND n.m_note >= 4 THEN 'Campeões'
             WHEN n.r_note >= 3 AND n.f_note >= 3 AND n.m_note >= 3 THEN 'Leais'
             WHEN n.r_note >= 4 AND n.f_note = 1 THEN 'Novos'
             WHEN n.r_note >= 3 THEN 'Em potencial'
             WHEN n.f_note >= 3 THEN 'Em risco'
             WHEN n.f_note <= 2 AND n.m_note >= 3 THEN 'Hibernando'
             ELSE 'Perdidos'
           END AS segment
    FROM noted AS n
  ),
  upsert_candidates AS (
    SELECT 'upsert'::text AS change_kind,
           f.contact_id,
           f.last_purchase_at,
           f.orders_count,
           f.total_spent,
           f.avg_ticket,
           f.recency_days,
           f.f_note,
           f.m_note,
           f.segment,
           a.purchases_synced_at AS previous_synced_at
    FROM final AS f
    LEFT JOIN public.talkx_contact_attributes AS a ON a.contact_id = f.contact_id
    WHERE (a.last_purchase_at, a.orders_count, a.total_spent, a.avg_ticket,
           a.rfm_recency_days, a.rfm_frequency, a.rfm_monetary, a.rfm_segment)
          IS DISTINCT FROM
          (f.last_purchase_at, f.orders_count, f.total_spent, f.avg_ticket,
           f.recency_days, f.f_note, f.m_note, f.segment)
  ),
  reset_candidates AS (
    SELECT 'reset'::text AS change_kind,
           a.contact_id,
           NULL::timestamptz AS last_purchase_at,
           0::integer AS orders_count,
           0::numeric(14,2) AS total_spent,
           NULL::numeric(14,2) AS avg_ticket,
           NULL::integer AS recency_days,
           NULL::integer AS f_note,
           NULL::integer AS m_note,
           NULL::text AS segment,
           a.purchases_synced_at AS previous_synced_at
    FROM public.talkx_contact_attributes AS a
    WHERE NOT EXISTS (SELECT 1 FROM buyers AS b WHERE b.contact_id = a.contact_id)
      AND (a.last_purchase_at, a.orders_count, a.total_spent, a.avg_ticket,
           a.rfm_recency_days, a.rfm_frequency, a.rfm_monetary, a.rfm_segment)
          IS DISTINCT FROM
          (NULL::timestamptz, 0::integer, 0::numeric(14,2), NULL::numeric(14,2),
           NULL::integer, NULL::integer, NULL::integer, NULL::text)
  ),
  selected AS (
    SELECT * FROM upsert_candidates
    UNION ALL
    SELECT * FROM reset_candidates
    ORDER BY previous_synced_at ASC NULLS FIRST, contact_id, change_kind
    LIMIT GREATEST(COALESCE(p_limit, 0), 0)
  ),
  reseted AS (
    UPDATE public.talkx_contact_attributes AS a
    SET last_purchase_at = NULL,
        orders_count = 0,
        total_spent = 0,
        avg_ticket = NULL,
        rfm_recency_days = NULL,
        rfm_frequency = NULL,
        rfm_monetary = NULL,
        rfm_segment = NULL,
        purchases_synced_at = now(),
        updated_at = now()
    FROM selected AS s
    WHERE s.change_kind = 'reset'
      AND a.contact_id = s.contact_id
    RETURNING 1
  ),
  upserted AS (
    INSERT INTO public.talkx_contact_attributes AS a
      (contact_id, last_purchase_at, orders_count, total_spent, avg_ticket,
       rfm_recency_days, rfm_frequency, rfm_monetary, rfm_segment,
       purchases_synced_at, updated_at)
    SELECT s.contact_id,
           s.last_purchase_at,
           s.orders_count,
           s.total_spent,
           s.avg_ticket,
           s.recency_days,
           s.f_note,
           s.m_note,
           s.segment,
           now(),
           now()
    FROM selected AS s
    WHERE s.change_kind = 'upsert'
    ON CONFLICT (contact_id) DO UPDATE SET
      last_purchase_at = EXCLUDED.last_purchase_at,
      orders_count = EXCLUDED.orders_count,
      total_spent = EXCLUDED.total_spent,
      avg_ticket = EXCLUDED.avg_ticket,
      rfm_recency_days = EXCLUDED.rfm_recency_days,
      rfm_frequency = EXCLUDED.rfm_frequency,
      rfm_monetary = EXCLUDED.rfm_monetary,
      rfm_segment = EXCLUDED.rfm_segment,
      purchases_synced_at = EXCLUDED.purchases_synced_at,
      updated_at = EXCLUDED.updated_at
    RETURNING 1
  )
  SELECT ((SELECT count(*) FROM upserted) + (SELECT count(*) FROM reseted))::integer
    INTO v_changed;

  RETURN v_changed;
END;
$fn$;

REVOKE ALL ON FUNCTION public.talkx_recompute_purchase_metrics(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.talkx_recompute_purchase_metrics(integer) TO service_role;

COMMENT ON FUNCTION public.talkx_recompute_purchase_metrics(integer) IS
  'Talk X · X040: recalcula as metricas de compra e o RFM local por contato a partir das conversoes atribuidas (talkx_conversions -> talkx_recipients.contact_id). So service_role. Devolve quantas linhas mudaram.';

-- ---------------------------------------------------------------------------
-- (3) Job de catalogo: a linha ja existe em producao; o INSERT garante banco limpo.
-- ---------------------------------------------------------------------------
INSERT INTO public.talkx_data_jobs (job, interval_minutes, enabled)
VALUES ('recompute_purchase_metrics', 1440, true)
ON CONFLICT (job) DO NOTHING;
