-- E003: conta desativada perde acesso (ban no Auth) e o proprio usuario nao
-- troca o e-mail do perfil por PATCH direto.
--
-- Rollback:
--   DROP TRIGGER IF EXISTS trg_ban_auth_user_on_profile_active ON public.profiles;
--   DROP FUNCTION IF EXISTS public.trg_ban_auth_user_on_profile_active();
--   DROP TRIGGER IF EXISTS trg_block_self_profile_email ON public.profiles;
--   DROP FUNCTION IF EXISTS public.trg_block_self_profile_email();
--
-- O que ja existia: `trg_revoke_sessions_on_profile_deactivate`
-- (20261004181921_revoke_auth_sessions.sql:128-148) revoga as sessoes Auth ao
-- desativar. O que NAO existia: nada gravava `auth.users.banned_until`, entao o
-- login por senha e por magic link continuavam funcionando depois de desativar
-- o perfil — o ex-agente voltava com sessao nova sempre que quisesse.
-- Reativar o perfil precisa liberar o banco, senao o usuario nunca mais entra.

-- 1. Desativar bane no Auth; reativar libera. So em mudanca real de is_active.
CREATE OR REPLACE FUNCTION public.trg_ban_auth_user_on_profile_active()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    IF NEW.is_active IS FALSE THEN
      -- 100 anos: o GoTrue recusa login enquanto banned_until estiver no futuro.
      UPDATE auth.users
         SET banned_until = now() + interval '100 years'
       WHERE id = NEW.user_id
         AND (banned_until IS NULL OR banned_until < now() + interval '100 years');
    ELSE
      UPDATE auth.users
         SET banned_until = NULL
       WHERE id = NEW.user_id
         AND banned_until IS NOT NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ban_auth_user_on_profile_active ON public.profiles;
CREATE TRIGGER trg_ban_auth_user_on_profile_active
  AFTER UPDATE OF is_active ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_ban_auth_user_on_profile_active();

-- 2. `profiles.email` so muda por admin: a policy "Users can update own
-- non-sensitive profile fields" (20260404165305:15-25) ja congela role,
-- access_level e permissions, mas deixa o e-mail livre. Trocar o e-mail do
-- perfil desalinha Auth x perfil e permite se passar por outra pessoa nas telas
-- e nos relatorios. Gatilho barra; admin/supervisor e service_role passam.
CREATE OR REPLACE FUNCTION public.trg_block_self_profile_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    -- service_role / chamadas server-side sem JWT de usuario: liberado.
    IF auth.uid() IS NOT NULL AND NOT public.is_admin_or_supervisor(auth.uid()) THEN
      RAISE EXCEPTION 'email do perfil so pode ser alterado por administrador'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_block_self_profile_email ON public.profiles;
CREATE TRIGGER trg_block_self_profile_email
  BEFORE UPDATE OF email ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_block_self_profile_email();

REVOKE ALL ON FUNCTION public.trg_ban_auth_user_on_profile_active() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_block_self_profile_email() FROM PUBLIC, anon, authenticated;
