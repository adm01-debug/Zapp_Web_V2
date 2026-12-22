-- f12_r9_transfer_dept_dept_audit_is_admin
-- Rollback: CREATE OR REPLACE FUNCTION public.transfer_team_conversation_department(p_conversation_id uuid, p_to_department_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$ DECLARE v_profile_id uuid := public.current_profile_id(); v_conv RECORD; v_result jsonb; BEGIN IF v_profile_id IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF; IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = v_profile_id AND p.role IN ('admin', 'supervisor')) THEN RAISE EXCEPTION 'not_authorized'; END IF; SELECT id, type, department_id, metadata INTO v_conv FROM public.team_conversations WHERE id = p_conversation_id FOR UPDATE; IF v_conv.id IS NULL THEN RAISE EXCEPTION 'conversation_not_found'; END IF; IF v_conv.type <> 'department' THEN RAISE EXCEPTION 'not_a_department_conversation'; END IF; UPDATE public.team_conversations SET department_id = p_to_department_id, metadata = COALESCE(v_conv.metadata, '{}'::jsonb) || jsonb_build_object('transferred_at', now()::text, 'transferred_by', v_profile_id, 'original_department_id', v_conv.department_id) WHERE id = p_conversation_id RETURNING to_json(team_conversations.*) INTO v_result; RETURN jsonb_build_object('ok', true, 'conversation_id', p_conversation_id, 'from_department_id', v_conv.department_id, 'to_department_id', p_to_department_id); END; $f$; DROP POLICY IF EXISTS dept_audit_select_own_dept ON public.department_audit_logs; CREATE POLICY dept_audit_select_own_dept ON public.department_audit_logs FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = current_profile_id() AND p.department_id = department_audit_logs.department_id AND p.role = ANY (ARRAY['admin'::text, 'supervisor'::text])));
--
-- F12 / R9 (item-gemeo, mesmo texto) — "Autorizacao por is_admin_or_supervisor":
-- "Nada le profiles.role". A PR #3801 (F12/R9) ja migrou a UNICA policy de RLS que
-- ainda lia profiles.role diretamente (talkx_test_sends_owner_admin_read). Essa PR
-- e explicita: fala em "ultima POLICY", nao em "ultima leitura". Reverificacao ao
-- vivo (producao, SELECT-only) nesta tarefa, por fora de RLS policies (pg_proc +
-- pg_policies), achou 2 objetos que ainda decidem autorizacao lendo profiles.role
-- em vez do helper canonico is_admin_or_supervisor()/user_roles:
--
--   1. RPC public.transfer_team_conversation_department (SECURITY DEFINER), usada
--      de verdade pelo hook useTransferConversationDepartment
--      (src/hooks/team-chat/useTeamChatMutations.ts:392): "verificar se e admin ou
--      supervisor" lendo profiles.role em vez de is_admin_or_supervisor(auth.uid()).
--   2. Policy dept_audit_select_own_dept em public.department_audit_logs
--      (SELECT): mesmo padrao, profiles.role = ANY(ARRAY['admin','supervisor']).
--
-- Confirmado em producao (MCP "SUPABASE - ZAPP WEB V2 - MCP", SELECT-only) que
-- profiles.role e user_roles podem divergir (o gatilho sync_profile_role_from_
-- user_roles mantem profiles.role como espelho, mas so apos o proximo UPDATE em
-- user_roles rodar) — exatamente o "Admin por user_roles pode ser negado" que o
-- item descreve: um admin promovido em user_roles antes do espelho propagar
-- continuava recebendo 'not_authorized' nestes dois objetos.
--
-- So a condicao de admin/supervisor muda em cada objeto; assinatura, GRANT e
-- demais regras (dono do convite, escopo por departamento) ficam iguais.
--
-- Nao fecha o item inteiro: get_profile_role_for_check (sem caller em src/,
-- orfa), crisis_room_snapshot, notify_searchbox_budget e request_department_access
-- tambem leem profiles.role, mas para contagem/notificacao, nao para autorizar
-- escrita — fora do raio deste diff minimo; registrar como proximo passo se o
-- dono quiser fechar "nada le profiles.role" ao pe da letra.

CREATE OR REPLACE FUNCTION public.transfer_team_conversation_department(p_conversation_id uuid, p_to_department_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_profile_id uuid := public.current_profile_id();
  v_conv RECORD;
  v_result jsonb;
BEGIN
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  -- verificar se e admin ou supervisor (fonte canonica: user_roles).
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  SELECT id, type, department_id, metadata
  INTO v_conv
  FROM public.team_conversations
  WHERE id = p_conversation_id
  FOR UPDATE;

  IF v_conv.id IS NULL THEN
    RAISE EXCEPTION 'conversation_not_found';
  END IF;

  IF v_conv.type <> 'department' THEN
    RAISE EXCEPTION 'not_a_department_conversation';
  END IF;

  -- atualizar department_id e metadata
  UPDATE public.team_conversations
  SET
    department_id = p_to_department_id,
    metadata = COALESCE(v_conv.metadata, '{}'::jsonb) || jsonb_build_object(
      'transferred_at', now()::text,
      'transferred_by', v_profile_id,
      'original_department_id', v_conv.department_id
    )
  WHERE id = p_conversation_id
  RETURNING to_json(team_conversations.*) INTO v_result;

  RETURN jsonb_build_object(
    'ok', true,
    'conversation_id', p_conversation_id,
    'from_department_id', v_conv.department_id,
    'to_department_id', p_to_department_id
  );
END;
$function$;

DROP POLICY IF EXISTS dept_audit_select_own_dept ON public.department_audit_logs;

CREATE POLICY dept_audit_select_own_dept ON public.department_audit_logs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = current_profile_id()
        AND p.department_id = department_audit_logs.department_id
    )
    AND public.is_admin_or_supervisor(auth.uid())
  );
