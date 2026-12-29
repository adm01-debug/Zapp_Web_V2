-- Alteracao de perfil pelo app volta a funcionar.
--
-- CAUSA
-- A regra "Block sensitive field changes by non-admins" consultava a propria tabela profiles. O Postgres
-- recusa toda alteracao feita por pessoa logada com "infinite recursion detected in policy" (42P17), antes
-- de olhar quem pede: trocar ou tirar a foto e, no painel do administrador, editar, ativar e desativar conta.
--
-- O QUE MUDA
--   1. A mesma comparacao de campos protegidos passa para uma funcao. A regra nao afrouxa.
--   2. Um gatilho novo limita a alteracao feita por pessoa logada:
--      a) por qualquer caminho, inclusive as funcoes de departamento, supervisor nao altera perfil de
--         administrador nem de outro supervisor, em campo nenhum;
--      b) direto pela tabela, o vinculo entre perfil e login (id e user_id) nao muda para ninguem, nem
--         administrador;
--      c) direto pela tabela, atendente altera so o proprio nome, foto, telefone, assinatura e aniversario, os
--         mesmos campos de update_own_profile; o resto e recusado, inclusive coluna criada depois.
--   3. Aceitar convite de departamento volta a funcionar para atendente: a trava de departamento recusava a
--      propria funcao do convite. O corpo e o que esta no banco, com a marca de operacao interna em volta da
--      unica gravacao no perfil, como sync_profile_role_from_user_roles ja faz.
--
-- O QUE NAO MUDA
-- As travas de papel, nivel de acesso, permissoes, situacao, departamento e download continuam iguais.
-- Criacao de conta, servidor e sincronia interna de papel nao sao limitados. Nenhuma linha e tocada.
--
-- Idempotente.
--
-- ROLLBACK (volta a recusar toda alteracao pelo app e o aceite de convite)
--   DROP TRIGGER IF EXISTS trg_perfil_alteracao_pela_tabela ON public.profiles;
--   DROP FUNCTION IF EXISTS public.perfil_alteracao_pela_tabela();
--   recriar a regra "Block sensitive field changes by non-admins" e accept_department_invite com o texto
--   anterior; so depois
--   DROP FUNCTION IF EXISTS public.perfil_mantem_campos_protegidos(text, text, jsonb, boolean);

SET lock_timeout = '5s';

-- O gatilho vem antes da regra: em nenhum momento a alteracao fica liberada sem ele.
CREATE OR REPLACE FUNCTION public.perfil_alteracao_pela_tabela()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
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
$function$;

REVOKE ALL ON FUNCTION public.perfil_alteracao_pela_tabela() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_perfil_alteracao_pela_tabela ON public.profiles;
CREATE TRIGGER trg_perfil_alteracao_pela_tabela
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.perfil_alteracao_pela_tabela();

CREATE OR REPLACE FUNCTION public.perfil_mantem_campos_protegidos(
  p_role text, p_access_level text, p_permissions jsonb, p_is_active boolean
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
     WHERE p.user_id = auth.uid()
       AND p.role IS NOT DISTINCT FROM p_role
       AND p.access_level IS NOT DISTINCT FROM p_access_level
       AND p.permissions IS NOT DISTINCT FROM p_permissions
       AND p.is_active IS NOT DISTINCT FROM p_is_active
  );
$$;

REVOKE ALL ON FUNCTION public.perfil_mantem_campos_protegidos(text, text, jsonb, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.perfil_mantem_campos_protegidos(text, text, jsonb, boolean) TO authenticated;

DROP POLICY IF EXISTS "Block sensitive field changes by non-admins" ON public.profiles;
CREATE POLICY "Block sensitive field changes by non-admins" ON public.profiles
  AS RESTRICTIVE FOR UPDATE TO authenticated
  WITH CHECK (
    public.is_admin_or_supervisor((SELECT auth.uid()))
    OR public.perfil_mantem_campos_protegidos(role, access_level, permissions, is_active)
  );

-- Convite de departamento: o corpo do banco mais as duas linhas da marca interna.
CREATE OR REPLACE FUNCTION public.accept_department_invite(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_invite     public.department_invitations%rowtype;
  v_profile_id uuid;
  v_dept_atual uuid;
begin
  v_profile_id := public.current_profile_id();
  if v_profile_id is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  select * into v_invite
  from public.department_invitations
  where code = upper(trim(p_code))
    and status = 'pending'
    and (expires_at is null or expires_at > now())
  limit 1
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid_or_expired_code');
  end if;

  if v_invite.use_count >= v_invite.max_uses then
    return jsonb_build_object('ok', false, 'error', 'invite_exhausted');
  end if;

  select department_id into v_dept_atual
  from public.profiles
  where id = v_profile_id;

  if v_dept_atual is not null and v_dept_atual = v_invite.department_id then
    return jsonb_build_object('ok', false, 'error', 'already_member');
  end if;

  update public.department_invitations
  set use_count = use_count + 1,
      used_at   = case when use_count + 1 >= max_uses then now() else used_at end,
      used_by   = case when use_count + 1 >= max_uses then v_profile_id else used_by end,
      status    = case when use_count + 1 >= max_uses then 'accepted' else status end
  where id = v_invite.id;

  -- Toca UMA linha: o perfil de quem aceita (o mesmo UPDATE que a RPC antiga já
  -- fazia). O gatilho do ambiente `update_profiles_updated_at` (BEFORE UPDATE, por
  -- linha) regrava o updated_at só dessa linha — não é backfill de tabela inteira.
  -- Provado linha a linha no teste deste cartão (asserts B.7f–B.7i).
  perform set_config('app.internal_role_sync', 'true', true);
  update public.profiles
  set department_id = v_invite.department_id
  where id = v_profile_id;
  perform set_config('app.internal_role_sync', 'false', true);

  insert into public.department_audit_logs(department_id, action, profile_id, details)
  values (
    v_invite.department_id,
    'invite_accepted',
    v_profile_id,
    jsonb_build_object('invite_id', v_invite.id)
  );

  return jsonb_build_object('ok', true, 'department_id', v_invite.department_id);
end;
$function$;

RESET lock_timeout;

DO $confere$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles'
                 AND policyname = 'Block sensitive field changes by non-admins'
                 AND permissive = 'RESTRICTIVE' AND with_check LIKE '%perfil_mantem_campos_protegidos%')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.profiles'::regclass
                    AND tgname = 'trg_perfil_alteracao_pela_tabela' AND tgenabled = 'O') THEN
    RAISE EXCEPTION 'alteracao de perfil: regra ou gatilho ausente';
  END IF;
END;
$confere$;
