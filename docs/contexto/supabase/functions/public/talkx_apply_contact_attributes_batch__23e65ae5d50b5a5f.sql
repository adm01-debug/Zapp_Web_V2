CREATE OR REPLACE FUNCTION public.talkx_apply_contact_attributes_batch(p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
