-- TC-005 — membros e convite de departamento por RPC, com auditoria.
--
-- RESGATE DE INFORMAÇÃO IRRECUPERÁVEL, não DDL nova.
--
-- Esta versão (20261212000100) consta como APLICADA em
-- `supabase_migrations.schema_migrations` do banco oficial
-- (tnnnlkbymytvtqngbbqh), mas:
--   1. o arquivo não existia na `main` nem em NENHUMA branch do repositório;
--   2. a coluna `statements` do ledger está NULL — o SQL original não foi
--      guardado nem lá.
-- Ou seja: só sobrava o nome. O corpo abaixo foi extraído do schema vivo com
-- `pg_get_functiondef` em 18/12/2026, e os GRANTs de
-- `information_schema.routine_privileges`. É cópia do que está rodando; aplicar
-- num banco que já as tem não muda nada (CREATE OR REPLACE).
--
-- ACHADO REGISTRADO, NÃO CORRIGIDO AQUI: as três funções leem o papel de
-- `profiles.role` (`role IN ('admin','supervisor')`) em vez de usar
-- `public.is_admin_or_supervisor(auth.uid())` sobre `user_roles` — é exatamente
-- o antipadrão que o F12/R9 vem eliminando no resto do banco. Trocar isso é
-- decisão de segurança com efeito em produção, então fica para PR própria: esta
-- aqui existe só para o repositório parar de mentir sobre o que está aplicado.
--
-- NOTA sobre a UI: em `origin/main`, `src/hooks/team-chat/useDepartmentManagement.ts`
-- AINDA grava direto do cliente (`.from('department_audit_logs').insert(...)`),
-- sem usar estas RPCs. Quem liga a tela nelas é a PR #4097, que segue aberta.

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
$function$;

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
$function$;

-- GRANTs exatamente como estão em produção (routine_privileges, 18/12/2026).
GRANT EXECUTE ON FUNCTION public.add_department_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remove_department_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_department_invite(uuid) TO authenticated, service_role;
