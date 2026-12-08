CREATE OR REPLACE FUNCTION public.snapshot_talkx_campaign_audience(p_campaign_id uuid, p_expected_revision bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_actor_profile_id uuid;
  v_campaign public.talkx_campaigns%ROWTYPE;
  v_rules jsonb := '{"groups":[]}'::jsonb;
  v_contact_ids uuid[] := NULL;
  v_respect boolean;
  v_seg_list uuid[] := ARRAY[]::uuid[];
  v_rule_list jsonb[] := ARRAY[]::jsonb[];
  v_eligible bigint := 0;
  v_suppressed bigint := 0;
  v_skipped_invalid bigint := 0;
  v_ids uuid[] := ARRAY[]::uuid[];
  v_seg_by_id uuid[] := ARRAY[]::uuid[];
  v_count integer := 0;
  v_ab boolean := false;
  v_tem_regra boolean := false;
  v_crm_ids uuid[] := ARRAY[]::uuid[];
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501';
  END IF;

  SELECT profile.id INTO v_actor_profile_id
    FROM public.profiles AS profile
   WHERE profile.user_id = auth.uid()
     AND profile.is_active = true
   LIMIT 1
   FOR SHARE;
  IF v_actor_profile_id IS NULL THEN
    RAISE EXCEPTION 'active_profile_not_found' USING ERRCODE = '42501';
  END IF;

  IF COALESCE(public.is_admin_or_supervisor(auth.uid()), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'talkx_campaign_role_required' USING ERRCODE = '42501';
  END IF;

  IF p_campaign_id IS NULL THEN
    RAISE EXCEPTION 'invalid_talkx_audience_snapshot' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_campaign
    FROM public.talkx_campaigns AS campaign
   WHERE campaign.id = p_campaign_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'talkx_campaign_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_campaign.created_by IS DISTINCT FROM v_actor_profile_id
     AND COALESCE(public.is_admin_or_supervisor(auth.uid()), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'talkx_campaign_not_authorized' USING ERRCODE = '42501';
  END IF;
  IF v_campaign.status NOT IN ('draft', 'scheduled') THEN
    RAISE EXCEPTION 'talkx_recipients_locked' USING ERRCODE = '55000';
  END IF;
  IF p_expected_revision IS NULL OR v_campaign.revision IS DISTINCT FROM p_expected_revision THEN
    RAISE EXCEPTION 'talkx_campaign_stale_revision' USING ERRCODE = '40001';
  END IF;

  v_ab := COALESCE(v_campaign.ab_enabled, false)
          AND v_campaign.template_id IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.talkx_template_variants AS tv
             WHERE tv.template_id = v_campaign.template_id
          );

  IF v_campaign.audience_source = 'segment' THEN
    SELECT COALESCE(array_agg(src.segment_id ORDER BY src.position), ARRAY[]::uuid[]),
           COALESCE(array_agg(src.rules ORDER BY src.position), ARRAY[]::jsonb[])
      INTO v_seg_list, v_rule_list
      FROM (
        SELECT cs.position,
               cs.segment_id,
               CASE WHEN jsonb_typeof(segment.rules) = 'object'
                    THEN segment.rules ELSE '{"groups":[]}'::jsonb END AS rules
          FROM public.talkx_campaign_segments AS cs
          LEFT JOIN public.talkx_segments AS segment ON segment.id = cs.segment_id
         WHERE cs.campaign_id = v_campaign.id
        UNION ALL
        SELECT 0 AS position,
               v_campaign.segment_id,
               COALESCE((SELECT CASE WHEN jsonb_typeof(segundo.rules) = 'object'
                                     THEN segundo.rules ELSE '{"groups":[]}'::jsonb END
                           FROM public.talkx_segments AS segundo
                          WHERE segundo.id = v_campaign.segment_id), '{"groups":[]}'::jsonb) AS rules
         WHERE v_campaign.segment_id IS NOT NULL
           AND NOT EXISTS (
             SELECT 1 FROM public.talkx_campaign_segments AS existente
              WHERE existente.campaign_id = v_campaign.id
           )
      ) AS src;
  END IF;

  IF cardinality(v_seg_list) = 0 THEN
    v_rules := COALESCE(v_campaign.audience_filters, '{}'::jsonb);
    IF jsonb_typeof(v_rules) <> 'object' THEN
      v_rules := '{}'::jsonb;
    END IF;
    IF jsonb_typeof(v_campaign.audience_filters -> 'contact_ids') = 'array' THEN
      BEGIN
        SELECT COALESCE(array_agg(requested.value::uuid), ARRAY[]::uuid[])
          INTO v_contact_ids
          FROM jsonb_array_elements_text(v_campaign.audience_filters -> 'contact_ids') AS requested(value);
      EXCEPTION WHEN others THEN
        RAISE EXCEPTION 'invalid_talkx_audience_snapshot' USING ERRCODE = '22023';
      END;
    END IF;
    v_seg_list := ARRAY[NULL::uuid];
    v_rule_list := ARRAY[v_rules];
  END IF;

  v_respect := COALESCE(v_campaign.respect_suppression, true);

  -- X125: origem CRM 360 sem nenhuma restricao do rascunho = universo inteiro
  -- dos contatos vinculados ao CRM 360. Com filtro ou selecao manual, segue o
  -- caminho normal (as regras restringem dentro do que o operador alcanca).
  v_tem_regra := jsonb_array_length(COALESCE(v_rules -> 'groups', '[]'::jsonb)) > 0
                 OR COALESCE(cardinality(v_contact_ids), 0) > 0;

  IF v_campaign.audience_source = 'crm360' AND cardinality(v_seg_list) = 1
     AND v_seg_list[1] IS NULL AND NOT v_tem_regra THEN
    SELECT COALESCE(array_agg(universo.id ORDER BY universo.id), ARRAY[]::uuid[])
      INTO v_crm_ids
      FROM (
        SELECT DISTINCT c.id
          FROM public.crm_contact_links AS link
          JOIN public.contacts AS c ON c.id = link.zapp_contact_id
         WHERE c.deleted_at IS NULL
           AND c.is_lid_legacy = false
           AND c.phone ~ '^[0-9]{10,15}$'
           AND NOT (v_respect AND EXISTS (
                 SELECT 1 FROM public.talkx_blacklist AS bl
                  WHERE bl.removed_at IS NULL
                    AND (bl.expires_at IS NULL OR bl.expires_at > statement_timestamp())
                    AND (bl.contact_id = c.id
                         OR (bl.phone IS NOT NULL
                             AND regexp_replace(bl.phone, '\D', '', 'g') = regexp_replace(c.phone, '\D', '', 'g')))))
      ) AS universo;

    v_eligible := COALESCE(cardinality(v_crm_ids), 0);
    v_ids := v_crm_ids;
    v_seg_by_id := ARRAY(SELECT NULL::uuid FROM unnest(v_ids));
    v_suppressed := 0;
    v_skipped_invalid := 0;

    IF v_respect THEN
      SELECT count(DISTINCT link.zapp_contact_id) INTO v_suppressed
        FROM public.crm_contact_links AS link
        JOIN public.contacts AS c ON c.id = link.zapp_contact_id
       WHERE c.deleted_at IS NULL
         AND c.is_lid_legacy = false
         AND c.phone ~ '^[0-9]{10,15}$'
         AND EXISTS (
               SELECT 1 FROM public.talkx_blacklist AS bl
                WHERE bl.removed_at IS NULL
                  AND (bl.expires_at IS NULL OR bl.expires_at > statement_timestamp())
                  AND (bl.contact_id = c.id
                       OR (bl.phone IS NOT NULL
                           AND regexp_replace(bl.phone, '\D', '', 'g') = regexp_replace(c.phone, '\D', '', 'g'))));
    END IF;

    PERFORM set_config('app.talkx_recipient_snapshot_write', 'on', true);

    DELETE FROM public.talkx_recipients WHERE campaign_id = p_campaign_id;

    INSERT INTO public.talkx_recipients (campaign_id, contact_id, segment_id, variant_id)
    SELECT p_campaign_id,
           destinatario.contact_id,
           destinatario.segment_id,
           CASE WHEN v_ab
                THEN public.talkx_assign_variant(destinatario.contact_id, v_campaign.template_id)
                ELSE NULL END
      FROM unnest(v_ids, v_seg_by_id) AS destinatario(contact_id, segment_id);

    GET DIAGNOSTICS v_count = ROW_COUNT;

    UPDATE public.talkx_campaigns
       SET total_recipients = v_count,
           audience_snapshot_at = statement_timestamp(),
           updated_at = statement_timestamp()
     WHERE id = p_campaign_id;

    RETURN jsonb_build_object(
      'eligible', v_eligible,
      'suppressed', v_suppressed,
      'skipped_invalid', v_skipped_invalid
    );
  END IF;

  WITH seg AS (
    SELECT lista.ord AS position, lista.seg_id AS segment_id, lista.rules
      FROM unnest(v_seg_list, v_rule_list) WITH ORDINALITY AS lista(seg_id, rules, ord)
  ),
  base AS (
    SELECT seg.position,
           seg.segment_id,
           q.id,
           (NOT q.legacy_or_deleted AND NOT q.invalid_phone AND NOT q.is_suppressed) AS eligible,
           (NOT q.legacy_or_deleted AND NOT q.invalid_phone AND q.is_suppressed) AS suppressed,
           (q.legacy_or_deleted OR q.invalid_phone) AS skipped_invalid
      FROM seg
      JOIN LATERAL public.talkx_audience_query(seg.rules, v_contact_ids, v_respect) AS q ON true
     WHERE v_campaign.audience_source <> 'crm360'
        OR public.talkx_crm360_contact_eligible(q.id)
  ),
  ranked AS (
    SELECT b.*, row_number() OVER (PARTITION BY b.id ORDER BY b.position) AS rn
      FROM base AS b
  )
  SELECT count(DISTINCT ranked.id) FILTER (WHERE ranked.eligible),
         count(DISTINCT ranked.id) FILTER (WHERE ranked.suppressed),
         count(DISTINCT ranked.id) FILTER (WHERE ranked.skipped_invalid),
         COALESCE(array_agg(ranked.id ORDER BY ranked.position, ranked.id) FILTER (WHERE ranked.eligible AND ranked.rn = 1), ARRAY[]::uuid[]),
         COALESCE(array_agg(ranked.segment_id ORDER BY ranked.position, ranked.id) FILTER (WHERE ranked.eligible AND ranked.rn = 1), ARRAY[]::uuid[])
    INTO v_eligible, v_suppressed, v_skipped_invalid, v_ids, v_seg_by_id
    FROM ranked;

  PERFORM set_config('app.talkx_recipient_snapshot_write', 'on', true);

  DELETE FROM public.talkx_recipients
   WHERE campaign_id = p_campaign_id;

  INSERT INTO public.talkx_recipients (campaign_id, contact_id, segment_id, variant_id)
  SELECT p_campaign_id,
         destinatario.contact_id,
         destinatario.segment_id,
         CASE WHEN v_ab
              THEN public.talkx_assign_variant(destinatario.contact_id, v_campaign.template_id)
              ELSE NULL END
    FROM unnest(v_ids, v_seg_by_id) AS destinatario(contact_id, segment_id);

  GET DIAGNOSTICS v_count = ROW_COUNT;

  UPDATE public.talkx_campaigns
     SET total_recipients = v_count,
         audience_snapshot_at = statement_timestamp(),
         updated_at = statement_timestamp()
   WHERE id = p_campaign_id;

  RETURN jsonb_build_object(
    'eligible', v_eligible,
    'suppressed', v_suppressed,
    'skipped_invalid', v_skipped_invalid
  );
END;
$function$
