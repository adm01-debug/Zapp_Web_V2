-- RPCs de departamento que existiam SO em producao.
--
-- Diagnostico (medido em 2026-12-14 contra o projeto tnnnlkbymytvtqngbbqh):
--   public.add_department_member / remove_department_member / delete_department_invite
--   estao no banco, mas nenhuma migration do repo as cria. Quem reconstruir o
--   schema do zero perde as tres; e a #3837 passa a chamar as duas primeiras,
--   entao a funcionalidade "membros do departamento por RPC" ficaria quebrada em
--   qualquer ambiente novo.
--
-- O corpo abaixo e copia literal de pg_get_functiondef() em producao (mesma
-- assinatura, SECURITY DEFINER, search_path fixo e mesma autorizacao por papel).
-- Aditiva e idempotente: CREATE OR REPLACE, sem tocar em tabela, policy ou dado.
--
-- CONSERTO DE VERSIONAMENTO (2026-12-19): esta migration e a unica fonte das tres
-- RPCs no repo (#4030 usava 20261215003000 para o mesmo conteudo; as duas foram
-- unificadas aqui). O timestamp e 20261214090000 DE PROPOSITO: fica acima da
-- ultima migration do repo (20261213173000) e ANTES da 20261214120000 da #4029,
-- que substitui add/remove_department_member pela versao nova. Se rodasse depois,
-- sobrescreveria a versao nova com a copia de producao -- regressao.
-- RELACAO COM A 20261214120000_team_chat_membros_e_convite_rpc (PR #4029):
-- aquela migration redefine add_department_member e remove_department_member com
-- a versao mais nova (is_admin_or_supervisor, cannot_remove_self, not_member e
-- GRANT/REVOKE explicitos). Como o timestamp desta e ANTERIOR (09:00 < 12:00),
-- a ordem no banco e deterministica: aqui se reconstroi o estado de producao e a
-- #4029 substitui as duas em seguida. delete_department_invite nao e tocada pela
-- #4029 (ela cria revoke_department_invite, nome novo), entao esta migration e a
-- UNICA fonte dela no repo.
--
create or replace function public.add_department_member(p_department_id uuid, p_profile_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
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
$function$;

create or replace function public.remove_department_member(p_department_id uuid, p_profile_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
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
$function$;

create or replace function public.delete_department_invite(p_invite_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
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
$function$;

-- ACL identica a producao: executa para authenticated e service_role, nada para anon/public.
revoke all on function public.add_department_member(uuid, uuid) from public;
revoke all on function public.remove_department_member(uuid, uuid) from public;
revoke all on function public.delete_department_invite(uuid) from public;

grant execute on function public.add_department_member(uuid, uuid) to authenticated, service_role;
grant execute on function public.remove_department_member(uuid, uuid) to authenticated, service_role;
grant execute on function public.delete_department_invite(uuid) to authenticated, service_role;

comment on function public.add_department_member(uuid, uuid) is
  'Adiciona perfil a um departamento (admin/supervisor) e audita em department_audit_logs.';
comment on function public.remove_department_member(uuid, uuid) is
  'Remove perfil do departamento (admin/supervisor), recusa auto-remocao, audita.';
comment on function public.delete_department_invite(uuid) is
  'Revoga um convite de departamento (admin/supervisor) e audita como invite_revoked.';

-- Rollback (rpc_departamento_reconstruivel)
-- drop function if exists public.add_department_member(uuid, uuid);
-- drop function if exists public.remove_department_member(uuid, uuid);
-- drop function if exists public.delete_department_invite(uuid);
