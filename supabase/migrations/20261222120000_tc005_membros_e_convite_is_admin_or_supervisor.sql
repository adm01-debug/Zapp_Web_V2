-- F12/R9 — fecha a autorizacao por profiles.role nas tres RPCs de departamento.
--
-- A verdade de papel e user_roles; `profiles.role` e espelho. As tres RPCs em producao
-- (reconstruidas pela #4273 em 20261212000100_tc005_membros_e_convites_por_rpc.sql)
-- decidem com `SELECT (role IN ('admin','supervisor')) FROM public.profiles`, o que nega
-- o admin canonico cujo espelho esta 'agent' (caso A.3d do contrato
-- scripts/db-audit/department-invite-contract-audit-vocabulary.test.sh).
--
-- Esta migration NAO reconstroi o drift: ela apenas troca o predicado de autorizacao das
-- tres funcoes por public.is_admin_or_supervisor(auth.uid()), a mesma funcao de
-- create_department_invite. O corpo, o contrato de retorno, as guardas (cannot_remove_self,
-- member_not_in_department) e os details de auditoria sao os de producao. E a ultima por
-- data (20261222) e prevalece qualquer que seja a ordem de merge das outras PRs.
--
-- Rollback: reaplicar 20261212000100_tc005_membros_e_convites_por_rpc.sql (#4273).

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

  -- F12/R9: a fonte de papel e user_roles; profiles.role e espelho e negava o admin
  -- canonico cujo espelho esta 'agent'.
  v_is_gestor := public.is_admin_or_supervisor(auth.uid());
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
;

CREATE OR REPLACE FUNCTION public.remove_department_member(p_department_id uuid, p_profile_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_caller uuid := public.current_profile_id();
  v_is_gestor boolean;
  v_nome text;
  v_dept_atual uuid;
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;

  -- F12/R9: a fonte de papel e user_roles; profiles.role e espelho e negava o admin
  -- canonico cujo espelho esta 'agent'.
  v_is_gestor := public.is_admin_or_supervisor(auth.uid());
  IF NOT COALESCE(v_is_gestor, false) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authorized');
  END IF;

  -- Remover a si mesmo tiraria o gestor do proprio departamento sem volta pela tela.
  IF p_profile_id = v_caller THEN
    RETURN jsonb_build_object('ok', false, 'error', 'cannot_remove_self');
  END IF;

  SELECT name, department_id INTO v_nome, v_dept_atual
  FROM public.profiles WHERE id = p_profile_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'profile_not_found');
  END IF;
  IF v_dept_atual IS DISTINCT FROM p_department_id THEN
    RETURN jsonb_build_object('ok', false, 'error', 'member_not_in_department');
  END IF;

  UPDATE public.profiles SET department_id = NULL WHERE id = p_profile_id;

  INSERT INTO public.department_audit_logs (department_id, action, profile_id, details)
  VALUES (
    p_department_id,
    'member_removed',
    v_caller,
    jsonb_build_object('removed_profile_id', p_profile_id, 'profile_name', v_nome)
  );

  RETURN jsonb_build_object('ok', true, 'department_id', p_department_id, 'profile_id', p_profile_id);
END;
$function$
;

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

  -- F12/R9: a fonte de papel e user_roles; profiles.role e espelho e negava o admin
  -- canonico cujo espelho esta 'agent'.
  v_is_gestor := public.is_admin_or_supervisor(auth.uid());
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
;

-- Idempotente: mantem os grants de producao (authenticated e service_role, sem PUBLIC),
-- caso esta migration rode antes da #4273 (que reconstroi 20261212000100).
REVOKE ALL ON FUNCTION public.add_department_member(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_department_member(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.delete_department_invite(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.add_department_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remove_department_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_department_invite(uuid) TO authenticated, service_role;
