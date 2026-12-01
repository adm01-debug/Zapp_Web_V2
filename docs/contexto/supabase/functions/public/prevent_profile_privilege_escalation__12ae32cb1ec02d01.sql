CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
