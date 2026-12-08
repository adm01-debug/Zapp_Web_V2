CREATE OR REPLACE FUNCTION public.talkx_crm360_contact_ids(p_limit integer DEFAULT 500, p_after uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_limit integer;
  v_rows jsonb := '[]'::jsonb;
  v_has_more boolean := false;
  v_next_after uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'talkx_audience_authentication_required' USING ERRCODE = '42501';
  END IF;
  IF COALESCE(public.is_admin_or_supervisor(v_uid), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'talkx_audience_role_required' USING ERRCODE = '42501';
  END IF;

  v_limit := least(greatest(COALESCE(p_limit, 500), 1), 1000);

  SELECT COALESCE(jsonb_agg(pagina.id ORDER BY pagina.id), '[]'::jsonb)
    INTO v_rows
    FROM (
      SELECT DISTINCT c.id
        FROM public.crm_contact_links AS link
        JOIN public.contacts AS c ON c.id = link.zapp_contact_id
       WHERE c.deleted_at IS NULL
         AND c.is_lid_legacy = false
         AND c.phone ~ '^[0-9]{10,15}$'
         AND (p_after IS NULL OR c.id > p_after)
       ORDER BY c.id
       LIMIT v_limit
    ) AS pagina;

  v_has_more := jsonb_array_length(v_rows) >= v_limit;
  IF v_has_more THEN
    v_next_after := (v_rows ->> (jsonb_array_length(v_rows) - 1))::uuid;
  END IF;

  RETURN jsonb_build_object('ids', v_rows, 'has_more', v_has_more, 'next_after', to_jsonb(v_next_after));
END
$function$
