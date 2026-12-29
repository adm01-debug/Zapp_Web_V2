-- Alteracao de perfil pelo app volta a funcionar.
--
-- CAUSA
-- A regra "Block sensitive field changes by non-admins" consultava a propria tabela profiles. O Postgres
-- recusa toda alteracao feita por pessoa logada com "infinite recursion detected in policy" (42P17), antes
-- de olhar quem pede: trocar ou tirar a foto e, no painel do administrador, editar, ativar e desativar conta.
--
-- O QUE MUDA
--   1. A mesma comparacao de campos protegidos passa para uma funcao. A regra nao afrouxa.
--   2. Um gatilho novo limita o que a pessoa altera no proprio perfil direto pela tabela: nome, foto,
--      telefone, assinatura e aniversario, os mesmos campos de update_own_profile. Todo o resto e recusado,
--      inclusive coluna que venha a ser criada depois. Administrador e supervisor seguem como hoje.
--
-- O QUE NAO MUDA
-- As travas de papel, nivel de acesso, permissoes, situacao, departamento e download continuam iguais.
-- Funcoes do banco e do servidor nao passam pelo gatilho novo. Nenhuma linha e tocada.
--
-- Idempotente.
--
-- ROLLBACK (volta a recusar toda alteracao pelo app)
--   DROP TRIGGER IF EXISTS trg_perfil_proprio_so_campos_livres ON public.profiles;
--   DROP FUNCTION IF EXISTS public.perfil_proprio_so_campos_livres();
--   e recriar a regra "Block sensitive field changes by non-admins" com o texto anterior; so depois
--   DROP FUNCTION IF EXISTS public.perfil_mantem_campos_protegidos(text, text, jsonb, boolean);

SET lock_timeout = '5s';

-- O gatilho vem antes da regra: em nenhum momento a alteracao fica liberada sem ele.
CREATE OR REPLACE FUNCTION public.perfil_proprio_so_campos_livres()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
  c_livres constant text[] := ARRAY['name', 'avatar_url', 'phone', 'signature', 'birthday', 'updated_at'];
BEGIN
  -- So o caminho direto pela tabela. Dentro de funcao do banco, current_user e o dono da funcao.
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;
  IF public.is_admin_or_supervisor(auth.uid()) THEN
    RETURN NEW;
  END IF;
  IF (to_jsonb(NEW) - c_livres) IS DISTINCT FROM (to_jsonb(OLD) - c_livres) THEN
    RAISE EXCEPTION 'profile_field_forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.perfil_proprio_so_campos_livres() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_perfil_proprio_so_campos_livres ON public.profiles;
CREATE TRIGGER trg_perfil_proprio_so_campos_livres
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.perfil_proprio_so_campos_livres();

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

RESET lock_timeout;

DO $confere$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles'
                 AND policyname = 'Block sensitive field changes by non-admins'
                 AND permissive = 'RESTRICTIVE' AND with_check LIKE '%perfil_mantem_campos_protegidos%')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.profiles'::regclass
                    AND tgname = 'trg_perfil_proprio_so_campos_livres' AND tgenabled = 'O') THEN
    RAISE EXCEPTION 'alteracao de perfil: regra ou gatilho ausente';
  END IF;
END;
$confere$;
