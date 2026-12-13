CREATE OR REPLACE FUNCTION public.add_department_member(p_department_id uuid, p_profile_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_caller uuid := public.current_profile_id();
  v_is_gestor boolean;
  v_nome text;
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;

  SELECT (role IN ('admin', 'supervisor')) INTO v_is_gestor
  FROM public.profiles WHERE id = v_caller;
  IF NOT COALESCE(v_is_gestor, false) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authorized');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.departments WHERE id = p_department_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'department_not_found');
  END IF;

  SELECT name INTO v_nome FROM public.profiles WHERE id = p_profile_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'profile_not_found');
  END IF;

  UPDATE public.profiles SET department_id = p_department_id WHERE id = p_profile_id;

  INSERT INTO public.department_audit_logs (department_id, action, profile_id, details)
  VALUES (
    p_department_id,
    'member_added',
    v_caller,
    jsonb_build_object('added_profile_id', p_profile_id, 'profile_name', v_nome)
  );

  RETURN jsonb_build_object('ok', true, 'department_id', p_department_id, 'profile_id', p_profile_id);
END;
$function$
