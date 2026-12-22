-- F09/F12 (autorizacao no banco por user_roles, nao pelo espelho profiles.role):
-- a versao em producao destas RPCs (20261212000100_tc005_membros_e_convites_por_rpc.sql)
-- decide por `SELECT role IN ('admin','supervisor') FROM public.profiles`, que e espelho
-- de user_roles. O contrato do modulo semeia um admin canonico com profiles.role='agent' e
-- prova que essa leitura o nega (scripts/db-audit/department-invite-contract-audit-vocabulary.test.sh
-- caso A.3d). Aqui as tres RPCs passam a usar public.is_admin_or_supervisor(auth.uid()),
-- a mesma funcao de create_department_invite. Nome da RPC de convite mantido como
-- delete_department_invite, que e o nome chamado pelo front em producao.
--
-- Rollback: reaplicar 20261212000100_tc005_membros_e_convites_por_rpc.sql.

-- F09/F12 (vocabulario unico e autorizacao no banco): desde 20260928530000 o INSERT em
-- public.department_audit_logs foi revogado de authenticated, e desde 20261102012200 o
-- convite ja nasce pela RPC create_department_invite. Os hooks de membro e de exclusao de
-- convite continuavam fazendo o efeito pelo cliente e tentando auditar depois: o insert
-- falhava em silencio e a acao ficava fora da trilha de auditoria.
--
-- Estas tres RPCs fecham o caminho: decidem a permissao no banco, fazem o efeito e gravam a
-- auditoria com o verbo canonico (member_added / member_removed / invite_revoked). O codigo
-- do convite nao vai para os details (e credencial de entrada no departamento).
--
-- Rollback:
--   drop function if exists public.add_department_member(uuid, uuid);
--   drop function if exists public.remove_department_member(uuid, uuid);
--   drop function if exists public.delete_department_invite(uuid);

create or replace function public.add_department_member(p_department_id uuid, p_profile_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path = public, pg_temp
as $f$
declare
  v_actor       uuid;
  v_actor_name  text;
  v_member_name text;
begin
  v_actor := public.current_profile_id();
  if v_actor is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if not public.is_admin_or_supervisor(auth.uid()) then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;
  if not exists (select 1 from public.departments d where d.id = p_department_id) then
    return jsonb_build_object('ok', false, 'error', 'department_not_found');
  end if;

  select p.name into v_member_name from public.profiles p where p.id = p_profile_id;
  if v_member_name is null then
    return jsonb_build_object('ok', false, 'error', 'profile_not_found');
  end if;

  update public.profiles set department_id = p_department_id where id = p_profile_id;

  select p.name into v_actor_name from public.profiles p where p.id = v_actor;
  insert into public.department_audit_logs(department_id, action, profile_id, details)
  values (
    p_department_id,
    'member_added',
    v_actor,
    jsonb_build_object(
      'added_profile_id', p_profile_id,
      'member_name', v_member_name,
      'profile_name', coalesce(v_actor_name, ''),
      'actor_name', coalesce(v_actor_name, '')
    )
  );

  return jsonb_build_object('ok', true, 'department_id', p_department_id, 'profile_id', p_profile_id);
end;
$f$;

revoke all on function public.add_department_member(uuid, uuid) from public, anon;
grant execute on function public.add_department_member(uuid, uuid) to authenticated;

create or replace function public.remove_department_member(p_department_id uuid, p_profile_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path = public, pg_temp
as $f$
declare
  v_actor         uuid;
  v_actor_name    text;
  v_member_name   text;
  v_member_dept   uuid;
begin
  v_actor := public.current_profile_id();
  if v_actor is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if not public.is_admin_or_supervisor(auth.uid()) then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;

  select p.name, p.department_id into v_member_name, v_member_dept
    from public.profiles p where p.id = p_profile_id;
  if v_member_name is null then
    return jsonb_build_object('ok', false, 'error', 'profile_not_found');
  end if;
  if v_member_dept is null or v_member_dept <> p_department_id then
    return jsonb_build_object('ok', false, 'error', 'not_member');
  end if;

  update public.profiles set department_id = null where id = p_profile_id;

  select p.name into v_actor_name from public.profiles p where p.id = v_actor;
  insert into public.department_audit_logs(department_id, action, profile_id, details)
  values (
    p_department_id,
    'member_removed',
    v_actor,
    jsonb_build_object(
      'removed_profile_id', p_profile_id,
      'member_name', v_member_name,
      'profile_name', coalesce(v_actor_name, ''),
      'actor_name', coalesce(v_actor_name, '')
    )
  );

  return jsonb_build_object('ok', true, 'department_id', p_department_id, 'profile_id', p_profile_id);
end;
$f$;

revoke all on function public.remove_department_member(uuid, uuid) from public, anon;
grant execute on function public.remove_department_member(uuid, uuid) to authenticated;

create or replace function public.delete_department_invite(p_invite_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path = public, pg_temp
as $f$
declare
  v_actor           uuid;
  v_actor_name      text;
  v_department_id   uuid;
begin
  v_actor := public.current_profile_id();
  if v_actor is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  -- Mesma autorizacao de create_department_invite (20261007012808): a fonte de papel e
  -- user_roles via is_admin_or_supervisor; profiles.role e espelho e negava o admin canonico.
  if not public.is_admin_or_supervisor(auth.uid()) then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;

  delete from public.department_invitations
   where id = p_invite_id
  returning department_id into v_department_id;

  if v_department_id is null then
    return jsonb_build_object('ok', false, 'error', 'invite_not_found');
  end if;

  select p.name into v_actor_name from public.profiles p where p.id = v_actor;
  insert into public.department_audit_logs(department_id, action, profile_id, details)
  values (
    v_department_id,
    'invite_revoked',
    v_actor,
    jsonb_build_object(
      'invite_id', p_invite_id,
      'profile_name', coalesce(v_actor_name, ''),
      'actor_name', coalesce(v_actor_name, '')
    )
  );

  return jsonb_build_object('ok', true, 'invite_id', p_invite_id, 'department_id', v_department_id);
end;
$f$;

revoke all on function public.delete_department_invite(uuid) from public, anon;
grant execute on function public.delete_department_invite(uuid) to authenticated;
