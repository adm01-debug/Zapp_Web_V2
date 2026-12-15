-- X056 · Cidade/UF/origem preenchidas em contacts.
--
-- Causa medida em 05/12/2026 (producao): contacts tem 5.470 linhas e
-- city/state/lead_origin = 0 preenchidos; talkx_contact_attributes tem 4.453
-- linhas e city/state = 0. A coluna existe dos dois lados, o dado existe no
-- CRM 360, mas `attributesBatch` da edge crm-integration nunca pedia city/state
-- ao CRM externo e `talkx_apply_contact_attributes_batch` nunca gravava as duas
-- colunas da projecao nem refletia em public.contacts.
--
-- Correcao: a RPC passa a aceitar city/state por linha; grava na projecao
-- (talkx_contact_attributes) e, para que o filtro de localizacao da UI e os
-- segmentos do Talk X enxerguem, propaga para public.contacts com a mesma regra
-- de merge das demais colunas (COALESCE: valor vindo do CRM vence; ausencia no
-- lote nunca apaga o que ja esta gravado).
--
-- Rollback: restaurar o corpo anterior desta funcao (migration 20261129181000).

CREATE OR REPLACE FUNCTION public.talkx_apply_contact_attributes_batch(p_rows jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_changed integer := 0;
BEGIN
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'talkx_apply_contact_attributes_batch: p_rows precisa ser um array jsonb';
  END IF;

  WITH entrada AS (
    SELECT
      CASE
        WHEN (linha ->> 'contact_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN (linha ->> 'contact_id')::uuid
        ELSE NULL
      END AS contact_id,
      NULLIF(btrim(linha ->> 'relationship_stage'), '') AS relationship_stage,
      CASE
        WHEN (linha ->> 'relationship_score') ~ '^-?[0-9]+$'
          THEN (linha ->> 'relationship_score')::integer
        ELSE NULL
      END AS relationship_score,
      NULLIF(btrim(linha ->> 'crm_sentiment'), '') AS crm_sentiment,
      NULLIF(btrim(linha ->> 'lead_source'), '') AS lead_source,
      NULLIF(btrim(linha ->> 'city'), '') AS city,
      NULLIF(upper(btrim(linha ->> 'state')), '') AS state
    FROM jsonb_array_elements(p_rows) AS t(linha)
  ),
  validas AS (
    SELECT DISTINCT ON (c.id)
           c.id AS contact_id, e.relationship_stage, e.relationship_score, e.crm_sentiment,
           e.lead_source, e.city, e.state
      FROM entrada e
      JOIN public.contacts c ON c.id = e.contact_id
     WHERE e.contact_id IS NOT NULL
     ORDER BY c.id
  ),
  saneadas AS (SELECT * FROM validas),

  gravadas AS (
    INSERT INTO public.talkx_contact_attributes AS t
      (contact_id, relationship_stage, relationship_score, crm_sentiment, lead_source, city, state, crm_synced_at)
    SELECT contact_id, relationship_stage, relationship_score, crm_sentiment, lead_source, city, state, now()
      FROM saneadas
    ON CONFLICT (contact_id) DO UPDATE
      SET relationship_stage = COALESCE(EXCLUDED.relationship_stage, t.relationship_stage),
          relationship_score = COALESCE(EXCLUDED.relationship_score, t.relationship_score),
          crm_sentiment      = COALESCE(EXCLUDED.crm_sentiment,      t.crm_sentiment),
          lead_source        = COALESCE(EXCLUDED.lead_source,        t.lead_source),
          city               = COALESCE(EXCLUDED.city,               t.city),
          state              = COALESCE(EXCLUDED.state,              t.state),
          crm_synced_at      = now(),
          updated_at         = now()
      WHERE ROW(
              COALESCE(EXCLUDED.relationship_stage, t.relationship_stage),
              COALESCE(EXCLUDED.relationship_score, t.relationship_score),
              COALESCE(EXCLUDED.crm_sentiment,      t.crm_sentiment),
              COALESCE(EXCLUDED.lead_source,        t.lead_source),
              COALESCE(EXCLUDED.city,               t.city),
              COALESCE(EXCLUDED.state,              t.state))
            IS DISTINCT FROM ROW(t.relationship_stage, t.relationship_score, t.crm_sentiment,
                                 t.lead_source, t.city, t.state)
    RETURNING 1
  ),
  -- X056 · reflexo em public.contacts: e esta tabela que alimenta o filtro de
  -- cidade/UF da UI e as regras city/state de talkx_audience_query.
  refletidas AS (
    UPDATE public.contacts AS c
       SET city        = COALESCE(s.city, c.city),
           state       = COALESCE(s.state, c.state),
           lead_origin = COALESCE(s.lead_source, c.lead_origin),
           updated_at  = now()
      FROM saneadas AS s
     WHERE c.id = s.contact_id
       AND ROW(COALESCE(s.city, c.city),
               COALESCE(s.state, c.state),
               COALESCE(s.lead_source, c.lead_origin))
           IS DISTINCT FROM ROW(c.city, c.state, c.lead_origin)
    RETURNING 1
  )
  SELECT count(*) INTO v_changed FROM gravadas;

  RETURN v_changed;
END
$fn$;

COMMENT ON FUNCTION public.talkx_apply_contact_attributes_batch(jsonb) IS
  'X038/X056 · grava em lote os atributos comerciais e de localizacao vindos do CRM 360 na projecao e reflete city/state/lead_origin em contacts; merge por campo, ignora linhas invalidas.';

REVOKE ALL ON FUNCTION public.talkx_apply_contact_attributes_batch(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.talkx_apply_contact_attributes_batch(jsonb) TO service_role;

-- Cobertura para o filtro de localizacao (a UI consulta por cidade/UF).
CREATE INDEX IF NOT EXISTS idx_contacts_city_state
  ON public.contacts (state, city)
  WHERE deleted_at IS NULL;