-- =====================================================================
-- Desfazer de 20261231141000_lote2c_gestor_de_departamento.sql
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';

DROP POLICY IF EXISTS dept_audit_select_own_dept ON public.department_audit_logs;
DROP FUNCTION IF EXISTS public.revoke_department_manager(uuid, uuid);
DROP FUNCTION IF EXISTS public.grant_department_manager(uuid, uuid);
DROP FUNCTION IF EXISTS public.is_department_manager_or_admin(uuid, uuid);
DROP FUNCTION IF EXISTS public.is_department_manager(uuid, uuid);
DROP TABLE IF EXISTS public.department_managers;

COMMIT;
