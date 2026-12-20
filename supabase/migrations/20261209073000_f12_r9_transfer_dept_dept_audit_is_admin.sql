-- RECONSTRUCAO RETROATIVA. Este arquivo nao e prova do SQL que rodou em
-- producao: o registro `20261209073000 | f12_r9_transfer_dept_dept_audit_is_admin`
-- existe no ledger com `statements` VAZIO e nunca teve arquivo no Git.
-- O conteudo abaixo foi extraido do estado real do banco oficial
-- `tnnnlkbymytvtqngbbqh` por `pg_get_functiondef` e pelo catalogo em 20/12/2026,
-- conforme a regra 10 de `docs/agentes/banco.md` ("o ledger ao vivo e a verdade").
-- O drift foi acusado pelo run do db-live-guard de 15/12.
--
-- Regra de negocio: quem transfere uma conversa de departamento do Talk X para
-- outro departamento. A versao anterior (`20260929400000_team_chat_e45_...`, e a
-- copia em `20261003272707_reconcile_local_replay_with_canonical.sql`) decidia
-- isso lendo a coluna legada `profiles.role`; esta migration e a peca F12/R9
-- "nada le profiles.role" para esta funcao, e passa a decisao para o helper
-- canonico `public.is_admin_or_supervisor(auth.uid())`, que le `user_roles`.
-- Efeito pratico: admin/supervisor concedido so em `user_roles` deixa de ser
-- negado, e admin legado que sobrou em `profiles.role` deixa de transferir.
-- O `search_path` tambem foi endurecido para `'public', 'pg_temp'`.
--
-- ATENCAO ao nome da migration: o trecho `dept_audit` NAO corresponde ao estado
-- de producao. A funcao viva NAO insere nada em `public.department_audit_logs`;
-- a unica trilha que ela deixa e o bloco gravado em
-- `team_conversations.metadata` (`transferred_at`, `transferred_by`,
-- `original_department_id`). A acao `department_transferred` ja existe no CHECK
-- `department_audit_logs_action_check` desde `20261007012808` e segue sem
-- nenhuma funcao que a grave. Se a migration original tinha o INSERT de
-- auditoria, ele nao esta mais no banco e nao pode ser reconstruido a partir
-- dele; este arquivo reproduz o que existe hoje, nao o que o nome promete.
--
-- Contrato de erro (RAISE EXCEPTION, nao jsonb de erro): not_authenticated,
-- not_authorized, conversation_not_found, not_a_department_conversation.
-- Retorno de sucesso: jsonb {ok, conversation_id, from_department_id, to_department_id}.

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
$function$
;

-- ACL medido no banco oficial em 20/12/2026:
-- {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}
-- (postgres e o dono; nenhum EXECUTE para PUBLIC nem para anon).
REVOKE ALL ON FUNCTION public.transfer_team_conversation_department(uuid, uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.transfer_team_conversation_department(uuid, uuid) TO authenticated, service_role;
