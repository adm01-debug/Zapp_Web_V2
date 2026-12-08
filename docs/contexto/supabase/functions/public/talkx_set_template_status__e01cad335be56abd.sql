CREATE OR REPLACE FUNCTION public.talkx_set_template_status(p_template_id uuid, p_status text, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_caller uuid := auth.uid();
  v_profile_id uuid;
  v_owner uuid;
  v_status text;
  v_is_privileged boolean;
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR v_caller IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501';
  END IF;

  IF p_status IS NULL OR p_status NOT IN ('draft', 'review', 'approved') THEN
    RAISE EXCEPTION 'invalid_talkx_template_status' USING ERRCODE = '22023';
  END IF;

  SELECT profile.id INTO v_profile_id
    FROM public.profiles profile
   WHERE profile.user_id = v_caller
     AND profile.is_active = true
   LIMIT 1;
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'active_profile_not_found' USING ERRCODE = '42501';
  END IF;

  SELECT template.created_by INTO v_owner
    FROM public.talkx_templates template
   WHERE template.id = p_template_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'talkx_template_not_found' USING ERRCODE = 'P0002';
  END IF;

  v_is_privileged := COALESCE(public.is_admin_or_supervisor(v_caller), false);
  IF v_owner IS DISTINCT FROM v_profile_id AND NOT v_is_privileged THEN
    RAISE EXCEPTION 'talkx_template_not_authorized' USING ERRCODE = '42501';
  END IF;

  -- Aprovar e devolver (voltar para draft) sao atos de admin/supervisor.
  IF p_status <> 'review' AND NOT v_is_privileged THEN
    RAISE EXCEPTION 'talkx_template_approval_requires_role' USING ERRCODE = '42501';
  END IF;

  IF p_status = 'draft' AND v_is_privileged
     AND v_owner IS DISTINCT FROM v_profile_id
     AND COALESCE(btrim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'talkx_template_rejection_reason_required' USING ERRCODE = '22023';
  END IF;

  UPDATE public.talkx_templates
     SET status = p_status,
         approved_by = CASE WHEN p_status = 'approved' THEN v_profile_id ELSE NULL END,
         approved_at = CASE WHEN p_status = 'approved' THEN now() ELSE NULL END,
         rejection_reason = CASE WHEN p_status = 'draft' THEN NULLIF(btrim(p_reason), '') ELSE NULL END
   WHERE id = p_template_id
   RETURNING status INTO v_status;

  RETURN jsonb_build_object(
    'template_id', p_template_id,
    'status', v_status,
    'approved_by', CASE WHEN v_status = 'approved' THEN v_profile_id END,
    'rejection_reason', NULLIF(btrim(p_reason), '')
  );
END;
$function$
