-- ZAPP-03 (auditoria de saida de informacao, item ALTA): apagar um grupo do chat
-- interno fazia DELETE em team_conversations e, por ON DELETE CASCADE, levava as
-- mensagens, membros e reacoes de TODOS os participantes. Nenhuma interacao some:
-- o grupo passa a ser ARQUIVADO (sai da lista, o historico fica) e toda remocao
-- fica registrada na trilha de auditoria.
--
-- Idempotente e retrocompativel: a policy de DELETE e revogada para authenticated,
-- mas service_role (scripts/admin de sistema) continua podendo limpar lixo de QA.
-- Reversao:
--   DROP FUNCTION IF EXISTS public.archive_team_conversation(uuid);
--   DROP POLICY IF EXISTS "Conversations of archived" ON public.team_conversations;
--   CREATE POLICY "Conversation creator or admin can delete" ON public.team_conversations
--     FOR DELETE TO authenticated USING (created_by = current_profile_id() OR is_admin_or_supervisor(auth.uid()));

SET LOCAL lock_timeout = '3s';

DO $mig$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'team_conversations' AND column_name = 'archived_at'
  ) THEN
    ALTER TABLE public.team_conversations
      ADD COLUMN archived_at timestamptz,
      ADD COLUMN archived_by uuid;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'team_conversations' AND column_name = 'archived_by'
  ) THEN
    ALTER TABLE public.team_conversations ADD COLUMN archived_by uuid;
  END IF;
END
$mig$;

CREATE INDEX IF NOT EXISTS idx_team_conversations_archived_at
  ON public.team_conversations (archived_at);

COMMENT ON COLUMN public.team_conversations.archived_at IS
  'Quando o grupo foi arquivado. Arquivar tira o grupo da lista e mantem o historico (ZAPP-03).';
COMMENT ON COLUMN public.team_conversations.archived_by IS
  'Perfil que arquivou o grupo (ZAPP-03).';

-- Apagar de verdade: so system admin (service_role). A regra do dono e "nada se apaga".
DROP POLICY IF EXISTS "Conversation creator or admin can delete" ON public.team_conversations;
DROP POLICY IF EXISTS team_conversations_delete_service_only ON public.team_conversations;
CREATE POLICY team_conversations_delete_service_only ON public.team_conversations
  FOR DELETE TO service_role USING (true);

-- Arquiva no lugar de apagar, com a mesma regra de antes (criador ou admin/supervisor).
CREATE OR REPLACE FUNCTION public.archive_team_conversation(p_conversation_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_profile_id uuid := public.current_profile_id();
  v_created_by uuid;
BEGIN
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT created_by INTO v_created_by
    FROM public.team_conversations
   WHERE id = p_conversation_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'conversation_not_found';
  END IF;

  IF v_created_by IS DISTINCT FROM v_profile_id
     AND NOT public.is_admin_or_supervisor((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  UPDATE public.team_conversations
     SET archived_at = COALESCE(archived_at, now()),
         archived_by = v_profile_id
   WHERE id = p_conversation_id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (auth.uid(), 'archive', 'team_conversation', p_conversation_id,
          jsonb_build_object('archived_by', v_profile_id));
END;
$f$;

REVOKE ALL ON FUNCTION public.archive_team_conversation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.archive_team_conversation(uuid) TO authenticated;

-- get_team_inbox() passa a esconder grupos arquivados (antes era implicito: o
-- grupo era apagado). Mantem a assinatura e as permissoes originais.
CREATE OR REPLACE FUNCTION public.get_team_inbox()
 RETURNS TABLE(conversation_id uuid, conversation_type text, conversation_name text, department_id uuid, last_message_at timestamp with time zone, last_message_text text, last_sender_id uuid, unread_count bigint, is_muted boolean, member_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_id uuid := public.current_profile_id();
BEGIN
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    c.type,
    c.name,
    c.department_id,
    c.updated_at,
    lm.content,
    lm.sender_id,
    COALESCE(unread.cnt, 0)::bigint,
    COALESCE(m.is_muted, false),
    COALESCE(mc.cnt, 0)::bigint
  FROM public.team_conversations c
  JOIN public.team_conversation_members m
    ON m.conversation_id = c.id AND m.profile_id = v_profile_id
  LEFT JOIN LATERAL (
    SELECT msg.content, msg.sender_id
      FROM public.team_messages msg
     WHERE msg.conversation_id = c.id
     ORDER BY msg.created_at DESC
     LIMIT 1
  ) lm ON true
  LEFT JOIN LATERAL (
    SELECT count(*) AS cnt
      FROM public.team_messages msg
     WHERE msg.conversation_id = c.id
       AND msg.sender_id <> v_profile_id
       AND NOT EXISTS (
         SELECT 1 FROM public.team_message_receipts r
          WHERE r.message_id = msg.id
            AND r.profile_id = v_profile_id
            AND r.status = 'read'
       )
  ) unread ON true
  LEFT JOIN LATERAL (
    SELECT count(*) AS cnt
      FROM public.team_conversation_members mc2
     WHERE mc2.conversation_id = c.id
  ) mc ON true
  WHERE c.archived_at IS NULL
  ORDER BY c.updated_at DESC NULLS LAST;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_team_inbox() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_team_inbox() TO authenticated;
