-- =====================================================================
-- Lote 2C do resgate do PR 4718: gestor de departamento (TC-005 / F47).
-- Tabela + predicados + RPCs de concessao e leitura da auditoria do depto.
-- Objetos novos; a policy nova e de leitura da auditoria do proprio depto.
-- Desfazer: supabase/voltas/volta-20261231141000_lote2c_gestor_de_departamento.sql
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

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

-- ---------------------------------------------------------------------------
-- RPCs de concessao/revogacao do papel.
-- O front NAO escreve em department_managers nem em department_audit_logs: o
-- INSERT direto foi fechado por 20261107143000 (logs so por SECURITY DEFINER).
-- Autorizar: admin global (is_admin_or_supervisor) ou o PROPRIO gestor do depto
-- (ele pode nomear um substituto do seu time). O alvo precisa estar no depto.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.grant_department_manager(p_department_id uuid, p_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_actor uuid;
  v_nome  text;
BEGIN
  v_actor := public.current_profile_id();
  IF v_actor IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;
  IF NOT public.is_department_manager_or_admin(auth.uid(), p_department_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authorized');
  END IF;
  SELECT p.name INTO v_nome
    FROM public.profiles p
   WHERE p.id = p_profile_id
     AND p.department_id = p_department_id;
  IF v_nome IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'profile_not_in_department');
  END IF;
  INSERT INTO public.department_managers(department_id, profile_id, granted_by)
  VALUES (p_department_id, p_profile_id, v_actor)
  ON CONFLICT (department_id, profile_id) DO NOTHING;
  INSERT INTO public.department_audit_logs(department_id, action, profile_id, details)
  VALUES (p_department_id, 'update_role', v_actor,
          jsonb_build_object('papel', 'gestor', 'alvo_profile_id', p_profile_id,
                             'alvo_nome', v_nome, 'revogado', false));
  RETURN jsonb_build_object('ok', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.revoke_department_manager(p_department_id uuid, p_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_actor uuid;
  v_nome  text;
BEGIN
  v_actor := public.current_profile_id();
  IF v_actor IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;
  IF NOT public.is_department_manager_or_admin(auth.uid(), p_department_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authorized');
  END IF;
  DELETE FROM public.department_managers
   WHERE department_id = p_department_id
     AND profile_id = p_profile_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_a_manager');
  END IF;
  SELECT p.name INTO v_nome FROM public.profiles p WHERE p.id = p_profile_id;
  INSERT INTO public.department_audit_logs(department_id, action, profile_id, details)
  VALUES (p_department_id, 'update_role', v_actor,
          jsonb_build_object('papel', 'gestor', 'alvo_profile_id', p_profile_id,
                             'alvo_nome', v_nome, 'revogado', true));
  RETURN jsonb_build_object('ok', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.grant_department_manager(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_department_manager(uuid, uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.revoke_department_manager(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_department_manager(uuid, uuid) TO authenticated;

-- Leitura da auditoria do proprio depto: o gestor precisa enxergar o que faz o time.
DROP POLICY IF EXISTS dept_audit_select_own_dept ON public.department_audit_logs;
CREATE POLICY dept_audit_select_own_dept ON public.department_audit_logs
  FOR SELECT TO authenticated
  USING (
    public.is_department_manager_or_admin(auth.uid(), department_audit_logs.department_id)
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = public.current_profile_id()
        AND p.department_id = department_audit_logs.department_id
        AND p.role = ANY (ARRAY['admin'::text, 'supervisor'::text])
    )
  );


COMMIT;
