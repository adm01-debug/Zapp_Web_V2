-- talkx_v4_x038_atributos_em_lotes
-- Rollback: DROP FUNCTION IF EXISTS public.talkx_apply_contact_attributes_batch(jsonb);
--
-- marcador interno (o teste de banco procura por ele; sobrevive ao rename do --nova):
--   talkx_v4_x038_atributos_em_lotes
--
-- X038 · Fase 4 (Tela dados · camada banco + Edge · DDL: sim) — a projeção comercial
-- (talkx_contact_attributes, criada na X040 e estendida na X037) passa a ser alimentada
-- em LOTES a partir do CRM 360, em vez de só pelo espelho de `contacts`.
--
-- Defeito (conferido no código antes desta migration):
--   a Edge `crm-integration` já tinha `contactLookupBatch` (100 contatos por chamada), mas
--   nenhuma action devolvia os ATRIBUTOS comerciais (estágio, score de relacionamento,
--   sentimento, origem) e nada gravava isso na projeção. Resultado: as colunas de CRM da
--   X037 ficavam sempre NULL e o filtro "estágio" do Talk X devolvia zero.
--
-- Contrato de public.talkx_apply_contact_attributes_batch(p_rows jsonb):
--   * recebe um ARRAY de objetos {contact_id, relationship_stage?, relationship_score?,
--     crm_sentiment?, lead_source?}; campos ausentes NÃO sobrescrevem o que já existe
--     (é um merge por campo, não um replace da linha);
--   * ignora linhas com contact_id inválido ou contato inexistente, em vez de abortar o
--     lote inteiro — um vínculo quebrado no CRM não pode parar a sincronização dos outros;
--   * cria a linha da projeção se ela ainda não existir (o contato pode nunca ter sido
--     tocado pelo espelho da X037);
--   * marca crm_synced_at e updated_at no que mudou;
--   * devolve quantas linhas foram efetivamente alteradas;
--   * EXECUTE só para service_role: quem chama é a Edge, com a chave de serviço. Nada para
--     anon/authenticated/PUBLIC — a escrita em lote não pode ser acionada pelo navegador.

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
      NULLIF(btrim(linha ->> 'lead_source'), '') AS lead_source
    FROM jsonb_array_elements(p_rows) AS t(linha)
  ),
  validas AS (
    SELECT DISTINCT ON (c.id)
           c.id AS contact_id, e.relationship_stage, e.relationship_score, e.crm_sentiment, e.lead_source
      FROM entrada e
      JOIN public.contacts c ON c.id = e.contact_id
     WHERE e.contact_id IS NOT NULL
     ORDER BY c.id
  ),
  gravadas AS (
    INSERT INTO public.talkx_contact_attributes AS t
      (contact_id, relationship_stage, relationship_score, crm_sentiment, lead_source, crm_synced_at)
    SELECT contact_id, relationship_stage, relationship_score, crm_sentiment, lead_source, now()
      FROM validas
    ON CONFLICT (contact_id) DO UPDATE
      SET relationship_stage = COALESCE(EXCLUDED.relationship_stage, t.relationship_stage),
          relationship_score = COALESCE(EXCLUDED.relationship_score, t.relationship_score),
          crm_sentiment      = COALESCE(EXCLUDED.crm_sentiment,      t.crm_sentiment),
          lead_source        = COALESCE(EXCLUDED.lead_source,        t.lead_source),
          crm_synced_at      = now(),
          updated_at         = now()
      WHERE ROW(
              COALESCE(EXCLUDED.relationship_stage, t.relationship_stage),
              COALESCE(EXCLUDED.relationship_score, t.relationship_score),
              COALESCE(EXCLUDED.crm_sentiment,      t.crm_sentiment),
              COALESCE(EXCLUDED.lead_source,        t.lead_source))
            IS DISTINCT FROM ROW(t.relationship_stage, t.relationship_score, t.crm_sentiment, t.lead_source)
    RETURNING 1
  )
  SELECT count(*) INTO v_changed FROM gravadas;

  RETURN v_changed;
END
$fn$;

COMMENT ON FUNCTION public.talkx_apply_contact_attributes_batch(jsonb) IS
  'X038 · grava em lote os atributos comerciais vindos do CRM 360 na projeção; merge por campo, ignora linhas inválidas.';

REVOKE ALL ON FUNCTION public.talkx_apply_contact_attributes_batch(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.talkx_apply_contact_attributes_batch(jsonb) TO service_role;

-- Job de catálogo (X036) para o lote rodar pelo mesmo motor dos demais dados do Talk X.
INSERT INTO public.talkx_data_jobs (job, interval_minutes, enabled)
VALUES ('sync_contact_attributes', 360, true)
ON CONFLICT (job) DO NOTHING;
