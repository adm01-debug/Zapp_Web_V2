-- TC-005 / F47 — gestor de departamento.
--
-- DEFEITO: nao existe papel de gestor de departamento. Toda administracao de um
-- departamento (membros, convites, WhatsApp, auditoria) exige admin/supervisor
-- GLOBAL: `create_department_invite` e `set_department_whatsapp_config` checam
-- profiles.role IN ('admin','supervisor'). O front liga o botao de gestao apenas
-- por `useCRMAdminAccess()` (TeamChatView.tsx:137), entao quem responde pelo
-- departamento nao consegue abrir a propria gestao nem entrar no canal: depende
-- de um administrador global, e ninguem administra os canais de departamento.
--
-- CORRECAO:
--   1) tabela public.department_managers (departamento -> perfil), unica fonte do papel;
--   2) public.is_department_manager(_user_id, _department_id) — predicado canonico,
--      no mesmo formato de is_admin_or_supervisor (SECURITY DEFINER, STABLE);
--   3) public.is_department_manager_or_admin(_user_id, _department_id) — soma o
--      gestor do departamento ao admin/supervisor global, preservando o que ja vale;
--   4) RLS: cada gestor enxerga apenas a propria linha da tabela; escrita so por
--      RPC de R4 (add_department_member/remove_department_member) ou admin global.
--
-- Aditiva: nao altera policy nem dado existente. Rollback no fim do arquivo.

CREATE TABLE IF NOT EXISTS public.department_managers (
  department_id uuid        NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  profile_id    uuid        NOT NULL REFERENCES public.profiles(id)    ON DELETE CASCADE,
  granted_by    uuid        REFERENCES public.profiles(id)             ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (department_id, profile_id)
);

CREATE INDEX IF NOT EXISTS department_managers_profile_idx
  ON public.department_managers (profile_id);

ALTER TABLE public.department_managers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS department_managers_select ON public.department_managers;
CREATE POLICY department_managers_select ON public.department_managers
  FOR SELECT TO authenticated
  USING (
    profile_id = public.current_profile_id()
    OR public.is_admin_or_supervisor(auth.uid())
  );

DROP POLICY IF EXISTS department_managers_admin_write ON public.department_managers;
CREATE POLICY department_managers_admin_write ON public.department_managers
  FOR ALL TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));

CREATE OR REPLACE FUNCTION public.is_department_manager(_user_id uuid, _department_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.department_managers dm
    JOIN public.profiles p ON p.id = dm.profile_id
    WHERE p.user_id = _user_id
      AND dm.department_id = _department_id
  )
$$;

CREATE OR REPLACE FUNCTION public.is_department_manager_or_admin(_user_id uuid, _department_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.is_admin_or_supervisor(_user_id)
      OR public.is_department_manager(_user_id, _department_id)
$$;

REVOKE EXECUTE ON FUNCTION public.is_department_manager(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_department_manager_or_admin(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_department_manager(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_department_manager_or_admin(uuid, uuid) TO authenticated;

-- Rollback:
--   DROP FUNCTION IF EXISTS public.is_department_manager_or_admin(uuid, uuid);
--   DROP FUNCTION IF EXISTS public.is_department_manager(uuid, uuid);
--   DROP TABLE IF EXISTS public.department_managers;
