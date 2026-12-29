CREATE OR REPLACE FUNCTION public.perfil_alteracao_pela_tabela()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  c_livres constant text[] := ARRAY['name', 'avatar_url', 'phone', 'signature', 'birthday', 'updated_at'];
  v_quem uuid;
BEGIN
  -- authenticated: direto pela tabela. postgres: dentro de funcao do banco. Os demais sao o servidor.
  IF current_user NOT IN ('authenticated', 'postgres') THEN
    RETURN NEW;
  END IF;
  v_quem := auth.uid();

  -- Por qualquer caminho: supervisor nao altera administrador nem outro supervisor.
  IF v_quem IS NOT NULL
     AND OLD.user_id IS DISTINCT FROM v_quem
     AND coalesce(current_setting('app.internal_role_sync', true), '') <> 'true'
     AND public.is_admin_or_supervisor(v_quem)
     AND NOT public.is_admin(v_quem) THEN
    -- Separado de proposito: so quem e supervisor chega a consultar os papeis do outro.
    IF OLD.role IN ('admin', 'supervisor')
       OR EXISTS (SELECT 1 FROM public.user_roles r
                   WHERE r.user_id = OLD.user_id AND r.role::text IN ('admin', 'supervisor')) THEN
      RAISE EXCEPTION 'Supervisor não altera perfil de administrador nem de outro supervisor.' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Daqui em diante, so o caminho direto pela tabela.
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'profile_link_forbidden' USING ERRCODE = '42501';
  END IF;

  IF public.is_admin_or_supervisor(v_quem) THEN
    RETURN NEW;
  END IF;

  IF (to_jsonb(NEW) - c_livres) IS DISTINCT FROM (to_jsonb(OLD) - c_livres) THEN
    RAISE EXCEPTION 'profile_field_forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$
