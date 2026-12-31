-- =====================================================================
-- Desfazer de 20261231144000_lote2f_reauth_e_piso_de_admin.sql
-- Observacao: admin_set_role e user_roles_guard_admin_floor vem de
-- 20260925100657_admin_set_role_last_admin_floor.sql; o desfazer NAP.
-- Depois de rodar, reaplicar aquele arquivo se quiser o admin_set_role antigo.
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';

DROP FUNCTION IF EXISTS public.admin_set_user_active(uuid, boolean);
DROP TRIGGER IF EXISTS trg_user_roles_admin_floor ON public.user_roles;
DROP FUNCTION IF EXISTS public.user_roles_guard_admin_floor();
DROP FUNCTION IF EXISTS public.admin_set_role(uuid, public.app_role);
DROP TRIGGER IF EXISTS trg_user_roles_admin_floor ON public.user_roles;
DROP FUNCTION IF EXISTS public.admin_remove_role(uuid);
DROP FUNCTION IF EXISTS public.admin_add_role(uuid, public.app_role);
DROP POLICY IF EXISTS "Admins read all roles" ON public.user_roles;
DROP POLICY IF EXISTS "Only admins can manage roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins can write roles" ON public.user_roles;
GRANT INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;
DROP FUNCTION IF EXISTS public.require_recent_reauth(text);
DROP TABLE IF EXISTS public.reauth_confirmations;

COMMIT;
