-- profiles_is_active_so_admin
-- Rollback: recria prevent_profile_privilege_escalation com o corpo de 20261015232546 (que vigiava
-- role/permissions/access_level e as 5 colunas operacionais, sem vigiar is_active e sem trilha); a ACL e o
-- gatilho nao mudam e nenhum dado e tocado.
-- Rollback (SQL executável, na ordem):
--   CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $r$ BEGIN IF (OLD.role IS DISTINCT FROM NEW.role) OR (OLD.permissions IS DISTINCT FROM NEW.permissions) OR (OLD.access_level IS DISTINCT FROM NEW.access_level) THEN IF current_setting('app.internal_role_sync', true) = 'true' THEN RETURN NEW; END IF; IF NOT is_admin(auth.uid()) THEN RAISE EXCEPTION 'Only administrators can modify role, permissions, or access_level'; END IF; END IF; IF (OLD.can_download IS DISTINCT FROM NEW.can_download) OR (OLD.max_chats IS DISTINCT FROM NEW.max_chats) OR (OLD.session_invalidated_at IS DISTINCT FROM NEW.session_invalidated_at) OR (OLD.department IS DISTINCT FROM NEW.department) OR (OLD.department_id IS DISTINCT FROM NEW.department_id) THEN IF current_setting('app.internal_role_sync', true) = 'true' THEN RETURN NEW; END IF; IF auth.uid() IS NULL THEN RETURN NEW; END IF; IF NOT is_admin_or_supervisor(auth.uid()) THEN RAISE EXCEPTION 'Only administrators or supervisors can modify can_download, max_chats, session_invalidated_at, department, or department_id'; END IF; END IF; RETURN NEW; END; $r$;
--
-- ACHADO (A-039 da auditoria em docs/qa/03-ACHADOS.md): um SUPERVISOR consegue desativar a conta de um
-- ADMIN e tranca-lo fora do sistema. Medido em producao (pg_policies, 2026-12-01):
--   * a policy permissiva de UPDATE "Admins can update any profile" tem USING e WITH CHECK
--     is_admin_or_supervisor((SELECT auth.uid())) -- o nome diz admin, a condicao diz admin-ou-supervisor;
--   * a policy RESTRICTIVE "Block sensitive field changes by non-admins" preserva
--     role/access_level/permissions/is_active, MAS o primeiro ramo do WITH CHECK e
--     is_admin_or_supervisor((SELECT auth.uid())) OR (...campos iguais aos proprios...), o que ISENTA o
--     supervisor de toda a verificacao de campo;
--   * o gatilho prevent_profile_privilege_escalation (20261015232546) vigia role, permissions,
--     access_level (so admin) e can_download/max_chats/session_invalidated_at/department/department_id
--     (admin ou supervisor) -- e NAO vigia is_active.
-- Consequencia: supervisor -> UPDATE public.profiles SET is_active = false em perfil de admin passa pelas
-- tres barreiras. Em seguida auth-login (supabase/functions/auth-login/index.ts:347) recusa o perfil
-- inativo, e o admin nao tem como se reverter sozinho. A tela que faz esse UPDATE e
-- src/components/admin/useAdminData.ts:348-349 (.update({ is_active: !deactivating })).
-- Alcance medido: 1 admin real (Admin 01) e 1 fixture com papel de admin; 1 supervisor real e 2 fixtures
-- com papel de supervisor.
--
-- CORRECAO: defesa em profundidade pelo MESMO mecanismo que o repo escolheu para can_download
-- (20261012032331 documenta por que o gatilho e preferido a reconstruir a policy RESTRICTIVE: vale para
-- qualquer caminho de UPDATE, inclusive fora do PostgREST, e nao depende de casar o nome da policy com o
-- retrato canonico). O gatilho passa a vigiar is_active exigindo is_admin, preservando os dois caminhos
-- legitimos que os blocos existentes ja preservam:
--   (a) app.internal_role_sync = 'true' (sync_profile_role_from_user_roles, SECURITY DEFINER);
--   (b) auth.uid() IS NULL (service_role / edges / jobs / migrations) -- nesse caso nao existe "usuario
--       pedindo", e create-user/invite-user/revoke-auth-sessions gravam por service_role.
-- Os blocos (1) e (3) ficam BYTE A BYTE como em 20261015232546: supervisor continua podendo tudo o que
-- podia, menos ativar/desativar perfil.
--
-- TRILHA (A-039, segunda parte): mudanca de role, permissions, access_level ou is_active passa a gerar
-- uma linha em audit_logs via log_audit_event, com o ator (auth.uid(), gravado pela propria funcao), o
-- perfil alvo e os valores antes/depois -- sem nome, e-mail ou telefone. A chamada fica em bloco
-- EXCEPTION proposital: se a gravacao da trilha falhar, ela emite WARNING e a operacao do admin
-- CONTINUA. A prioridade e deliberada -- a barreira de privilegio e dura, a trilha e best-effort; o
-- contrario deixaria a administracao de usuarios refem da tabela de auditoria (o incidente de lockout de
-- login citado em docs/agentes/banco.md veio exatamente de barrar caminho legitimo).

CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_privilegio_mudou boolean := false;
  v_campos text[] := ARRAY[]::text[];
BEGIN
  -- (1) Campos de autorizacao: inalterado desde 20260830161547 (so admin).
  IF (OLD.role IS DISTINCT FROM NEW.role)
    OR (OLD.permissions IS DISTINCT FROM NEW.permissions)
    OR (OLD.access_level IS DISTINCT FROM NEW.access_level)
  THEN
    IF current_setting('app.internal_role_sync', true) = 'true' THEN
      RETURN NEW;
    END IF;
    IF NOT is_admin(auth.uid()) THEN
      RAISE EXCEPTION 'Only administrators can modify role, permissions, or access_level';
    END IF;
    v_privilegio_mudou := true;
    IF OLD.role IS DISTINCT FROM NEW.role THEN v_campos := array_append(v_campos, 'role'); END IF;
    IF OLD.permissions IS DISTINCT FROM NEW.permissions THEN v_campos := array_append(v_campos, 'permissions'); END IF;
    IF OLD.access_level IS DISTINCT FROM NEW.access_level THEN v_campos := array_append(v_campos, 'access_level'); END IF;
  END IF;

  -- (2) Ativar/desativar perfil: SO admin. NOVO -- era o unico campo de privilegio sem gatilho, e a
  -- policy RESTRICTIVE isenta supervisor do proprio ramo que deveria barra-lo.
  IF (OLD.is_active IS DISTINCT FROM NEW.is_active) THEN
    IF current_setting('app.internal_role_sync', true) = 'true' THEN
      RETURN NEW;
    END IF;
    IF auth.uid() IS NULL THEN
      RETURN NEW;
    END IF;
    IF NOT is_admin(auth.uid()) THEN
      RAISE EXCEPTION 'Only administrators can activate or deactivate a profile';
    END IF;
    v_privilegio_mudou := true;
    v_campos := array_append(v_campos, 'is_active');
  END IF;

  -- (3) Campos operacionais do perfil: admin ou supervisor, salvo operacao interna.
  IF (OLD.can_download IS DISTINCT FROM NEW.can_download)
    OR (OLD.max_chats IS DISTINCT FROM NEW.max_chats)
    OR (OLD.session_invalidated_at IS DISTINCT FROM NEW.session_invalidated_at)
    OR (OLD.department IS DISTINCT FROM NEW.department)
    OR (OLD.department_id IS DISTINCT FROM NEW.department_id)
  THEN
    IF current_setting('app.internal_role_sync', true) = 'true' THEN
      RETURN NEW;
    END IF;
    IF auth.uid() IS NULL THEN
      RETURN NEW;
    END IF;
    IF NOT is_admin_or_supervisor(auth.uid()) THEN
      RAISE EXCEPTION 'Only administrators or supervisors can modify can_download, max_chats, session_invalidated_at, department, or department_id';
    END IF;
  END IF;

  -- (4) Trilha da mudanca de privilegio. Best-effort por decisao: nunca derruba a operacao do admin.
  IF v_privilegio_mudou THEN
    BEGIN
      PERFORM public.log_audit_event(
        'profile_privilege_change',
        'profile',
        NEW.id::text,
        jsonb_build_object(
          'campos', to_jsonb(v_campos),
          'role_antes', OLD.role,
          'role_depois', NEW.role,
          'access_level_antes', OLD.access_level,
          'access_level_depois', NEW.access_level,
          'is_active_antes', OLD.is_active,
          'is_active_depois', NEW.is_active
        ),
        NULL
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'prevent_profile_privilege_escalation: trilha nao gravada para o perfil % (%: %)',
        NEW.id, SQLSTATE, SQLERRM;
    END;
  END IF;

  RETURN NEW;
END;
$$;

-- Guarda: o gatilho precisa continuar ligado a funcao (nao mexe em ACL nem no gatilho).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.profiles'::regclass
      AND tgname = 'prevent_privilege_escalation'
      AND tgenabled <> 'D'
  ) THEN
    RAISE EXCEPTION 'gatilho prevent_privilege_escalation ausente ou desligado em public.profiles';
  END IF;
END;
$$;
