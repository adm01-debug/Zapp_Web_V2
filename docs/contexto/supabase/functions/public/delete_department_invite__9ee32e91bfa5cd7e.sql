CREATE OR REPLACE FUNCTION public.delete_department_invite(p_invite_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_caller uuid := public.current_profile_id();
  v_is_gestor boolean;
  v_invite public.department_invitations%ROWTYPE;
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;

  SELECT (role IN ('admin', 'supervisor')) INTO v_is_gestor
  FROM public.profiles WHERE id = v_caller;
  IF NOT COALESCE(v_is_gestor, false) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authorized');
  END IF;

  SELECT * INTO v_invite FROM public.department_invitations WHERE id = p_invite_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invite_not_found');
  END IF;

  DELETE FROM public.department_invitations WHERE id = p_invite_id;

  INSERT INTO public.department_audit_logs (department_id, action, profile_id, details)
  VALUES (
    v_invite.department_id,
    'invite_revoked',
    v_caller,
    jsonb_build_object('invite_id', p_invite_id)
  );

  RETURN jsonb_build_object('ok', true, 'invite_id', p_invite_id, 'department_id', v_invite.department_id);
END;
$function$
