-- team_chat_archive_conversation_rpc
-- Arquiva grupo do Team Chat em vez de apagar (soft delete), preservando historico.
-- Rollback:
--   DROP FUNCTION IF EXISTS public.archive_team_conversation(uuid);
--   CREATE OR REPLACE FUNCTION public.get_team_inbox() ... (ver 20261003272707);
--   DROP INDEX IF EXISTS public.idx_team_conversations_active;
--   ALTER TABLE public.team_conversations DROP COLUMN IF EXISTS archived_at;

ALTER TABLE public.team_conversations
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_team_conversations_active
  ON public.team_conversations (id)
  WHERE archived_at IS NULL;

CREATE OR REPLACE FUNCTION public.archive_team_conversation(p_conversation_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_id uuid := public.current_profile_id();
  v_created_by uuid;
BEGIN
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT c.created_by INTO v_created_by
    FROM public.team_conversations c
   WHERE c.id = p_conversation_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'conversation_not_found';
  END IF;

  IF v_created_by IS DISTINCT FROM v_profile_id
     AND NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  UPDATE public.team_conversations
     SET archived_at = now()
   WHERE id = p_conversation_id
     AND archived_at IS NULL;
END;
$function$;

-- get_team_inbox(): mesma assinatura e colunas de 20261003272707, agora
-- ignorando conversas arquivadas.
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

REVOKE ALL ON FUNCTION public.archive_team_conversation(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.archive_team_conversation(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.archive_team_conversation(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.get_team_inbox() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_team_inbox() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_team_inbox() TO authenticated;
