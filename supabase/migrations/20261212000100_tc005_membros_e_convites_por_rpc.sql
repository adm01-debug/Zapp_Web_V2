-- RECONSTRUCAO RETROATIVA. Este arquivo nao e prova do SQL que rodou em
-- producao: o registro `20261212000100 | tc005_membros_e_convites_por_rpc` existe
-- no ledger com `statements` VAZIO (zero elementos) e nunca teve arquivo no Git.
-- O conteudo abaixo foi extraido do estado real do banco oficial
-- `tnnnlkbymytvtqngbbqh` por `pg_get_functiondef` em 20/12/2026, conforme a regra
-- 10 de `docs/agentes/banco.md` ("o ledger ao vivo e a verdade"). O drift foi
-- acusado pelo run do db-live-guard de 15/12 (11 itens de drift real).
--
-- As tres funcoes sao a escrita de membro e de convite de departamento. O front
-- (`src/hooks/team-chat/useDepartmentManagement.ts`) escrevia direto nas tabelas e
-- por isso as gravacoes em `department_audit_logs` eram descartadas em silencio:
-- essa tabela so concede SELECT a `authenticated`. A regra passou para SECURITY
-- DEFINER, que grava a auditoria com os direitos da funcao.
--
-- Duas guardas so existem aqui, e nenhuma delas na PR #4097 (que recria o mesmo
-- fluxo com `revoke_department_invite`, nome que NAO existe no banco):
--   cannot_remove_self        -- o gestor nao se remove do proprio departamento
--   member_not_in_department  -- so remove quem esta mesmo naquele departamento
-- Decidir a #4097 e reconstruir esta migration sao o mesmo trabalho; fazer um sem
-- o outro cria a terceira versao divergente da mesma regra.
--
-- Contrato de retorno das tres: jsonb `{ok, error}`. Erros possiveis:
-- not_authenticated, not_authorized, department_not_found, profile_not_found,
-- invite_not_found, cannot_remove_self, member_not_in_department.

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
;

-- Grants medidos no banco oficial em 20/12/2026: as tres concedem EXECUTE a
-- `authenticated` e a `service_role`, e a nenhum outro papel.
REVOKE ALL ON FUNCTION public.add_department_member(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_department_member(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.delete_department_invite(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.add_department_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remove_department_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_department_invite(uuid) TO authenticated, service_role;
