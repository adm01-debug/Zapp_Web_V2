-- TC-005 — membros e convites do departamento passam a gravar a auditoria por RPC
--
-- Causa: `20261107143000_reconciliar_rls_department_policies.sql` revogou INSERT em
-- `department_audit_logs` ("logs somente via funcoes SECURITY DEFINER"). O hook
-- `useDepartmentManagement` continuou inserindo auditoria direto pelo cliente em tres
-- mutations (add_member / remove_member / delete_invite). Sem policy de INSERT o
-- PostgREST recusa a linha e o `await` sem checagem de erro engolia a falha: a
-- alteracao de membro era aplicada e o registro de auditoria sumia em silencio.
-- `20261030143745_team_chat_audit_actions_legacy_compat.sql` ja registrou que "o
-- frontend pode migrar depois para as RPCs canonicas": e o que esta migration faz.
--
-- Verbo de auditoria: usa os canonicos 'member_added', 'member_removed' e
-- 'invite_revoked', que ja existem no CHECK de `department_audit_logs` — nenhuma
-- alteracao de constraint. O codigo do convite (credencial de entrada) NAO vai para
-- o details da auditoria de revogacao.
--
-- Autorizacao igual a das demais RPCs de departamento (F10/F09): papel
-- admin|supervisor lido em `profiles` pelo perfil de quem chama.
--
-- Rollback: DROP FUNCTION IF EXISTS public.delete_department_invite(uuid);
--   DROP FUNCTION IF EXISTS public.remove_department_member(uuid, uuid);
--   DROP FUNCTION IF EXISTS public.add_department_member(uuid, uuid);

CREATE OR REPLACE FUNCTION public.add_department_member(p_department_id uuid, p_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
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
$f$;

CREATE OR REPLACE FUNCTION public.remove_department_member(p_department_id uuid, p_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_caller uuid := public.current_profile_id();
  v_is_gestor boolean;
  v_nome text;
  v_dept_atual uuid;
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;

  SELECT (role IN ('admin', 'supervisor')) INTO v_is_gestor
  FROM public.profiles WHERE id = v_caller;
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
$f$;

CREATE OR REPLACE FUNCTION public.delete_department_invite(p_invite_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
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
$f$;

REVOKE ALL ON FUNCTION public.add_department_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_department_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_department_invite(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.add_department_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remove_department_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_department_invite(uuid) TO authenticated, service_role;
