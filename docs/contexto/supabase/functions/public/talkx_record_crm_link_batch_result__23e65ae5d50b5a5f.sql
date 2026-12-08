CREATE OR REPLACE FUNCTION public.talkx_record_crm_link_batch_result(p_rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_row      jsonb;
  v_contact  uuid;
  v_status   text;
  v_external text;
  v_phone    text;
  v_detail   text;
  v_linked   integer := 0;
  v_issues   integer := 0;
BEGIN
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'talkx_crm_link_rows_invalid' USING ERRCODE = '22023';
  END IF;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows) LOOP
    v_contact := NULLIF(v_row ->> 'contact_id', '')::uuid;
    v_status  := NULLIF(v_row ->> 'status', '');
    v_detail  := NULL;
    IF v_contact IS NULL OR v_status IS NULL THEN
      RAISE EXCEPTION 'talkx_crm_link_row_invalid' USING ERRCODE = '22023';
    END IF;
    IF v_status NOT IN ('linked','no_phone','invalid_phone','no_match','conflict','error') THEN
      RAISE EXCEPTION 'talkx_crm_link_status_invalid' USING ERRCODE = '22023';
    END IF;

    IF v_status = 'linked' THEN
      v_external := NULLIF(v_row ->> 'external_contact_id', '');
      v_phone    := NULLIF(v_row ->> 'normalized_phone', '');
      IF v_external IS NULL OR v_phone IS NULL THEN
        RAISE EXCEPTION 'talkx_crm_link_row_invalid' USING ERRCODE = '22023';
      END IF;
      -- A escrita passa pela RPC guardada (mesma via da edge/outbox): valida formato,
      -- exige service_role e barra conflito de identidade. Conflito NAO pode derrubar o
      -- lote: a linha vira falha na trilha e as demais seguem.
      BEGIN
        PERFORM public.upsert_crm_contact_link_guarded(
          v_contact,
          v_external,
          NULLIF(v_row ->> 'external_company_id', ''),
          v_phone
        );
      EXCEPTION
        WHEN unique_violation THEN
          v_status := 'conflict';
          v_detail := 'identidade do CRM ja vinculada a outro contato';
        WHEN invalid_parameter_value THEN
          v_status := 'invalid_phone';
          v_detail := 'telefone/identidade recusados pela validacao do vinculo';
      END;

      IF v_status = 'linked' THEN
        DELETE FROM public.talkx_crm_link_issues WHERE contact_id = v_contact;
        v_linked := v_linked + 1;
      END IF;
    END IF;

    IF v_status <> 'linked' THEN
      -- Detalhe informado pela edge; quando o vinculo foi recusado aqui, o motivo e o
      -- desta funcao (v_detail ja preenchido no EXCEPTION).
      v_detail := COALESCE(v_detail, LEFT(COALESCE(v_row ->> 'detail', ''), 500));
      INSERT INTO public.talkx_crm_link_issues
        (contact_id, status, external_contact_id, detail, attempts, first_seen_at, last_seen_at)
      VALUES
        (v_contact, v_status, NULLIF(v_row ->> 'external_contact_id', ''), NULLIF(v_detail, ''), 1, now(), now())
      ON CONFLICT (contact_id) DO UPDATE SET
        status              = EXCLUDED.status,
        external_contact_id = COALESCE(EXCLUDED.external_contact_id, public.talkx_crm_link_issues.external_contact_id),
        detail              = EXCLUDED.detail,
        attempts            = public.talkx_crm_link_issues.attempts + 1,
        last_seen_at        = now();
      v_issues := v_issues + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('received', jsonb_array_length(p_rows),
                            'linked', v_linked, 'issues', v_issues);
END;
$function$
