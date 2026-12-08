CREATE OR REPLACE FUNCTION public.talkx_crm360_contact_count()
 RETURNS bigint
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_total bigint := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'talkx_audience_authentication_required' USING ERRCODE = '42501';
  END IF;
  IF COALESCE(public.is_admin_or_supervisor(v_uid), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'talkx_audience_role_required' USING ERRCODE = '42501';
  END IF;

  SELECT count(DISTINCT c.id) INTO v_total
    FROM public.crm_contact_links AS link
    JOIN public.contacts AS c ON c.id = link.zapp_contact_id
   WHERE c.deleted_at IS NULL
     AND c.is_lid_legacy = false
     AND c.phone ~ '^[0-9]{10,15}$';

  RETURN v_total;
END
$function$
