-- ZAPP-03 (complemento) — desarquivar grupo do Team Chat.
--
-- A migration 20261215140000_aud_zapp03_grupo_arquiva_nao_apaga.sql tirou o
-- DELETE em team_conversations e passou a arquivar. Falta o caminho de volta:
-- `unarchive_team_conversation` devolve o grupo para a lista de todos os
-- membros com o mesmo histórico (nada foi apagado).
--
-- Autorização única para arquivar/desarquivar: quem criou o grupo, quem é
-- `owner` dele, ou admin/supervisor. Conversa direta não passa por aqui (não é
-- grupo; o membro já tem o `is_archived` pessoal).
--
-- Reversão:
--   DROP FUNCTION IF EXISTS public.unarchive_team_conversation(uuid);
--   DROP FUNCTION IF EXISTS public.pode_arquivar_team_conversation(uuid, uuid);
--   (archive_team_conversation volta à definição da 20261215140000.)

SET LOCAL lock_timeout = '3s';

/** Quem pode arquivar/desarquivar: criador, owner do grupo, ou admin/supervisor. */
CREATE OR REPLACE FUNCTION public.pode_arquivar_team_conversation(
  p_conversation_id uuid,
  p_profile_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.team_conversations AS conv
     WHERE conv.id = p_conversation_id
       AND (
         conv.created_by = p_profile_id
         OR EXISTS (
           SELECT 1
             FROM public.team_conversation_members AS m
            WHERE m.conversation_id = conv.id
              AND m.profile_id = p_profile_id
              AND m.member_role = 'owner'
         )
       )
  )
  OR public.is_admin_or_supervisor((SELECT auth.uid()));
$function$;

CREATE OR REPLACE FUNCTION public.archive_team_conversation(p_conversation_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_profile_id uuid := public.current_profile_id();
  v_conv record;
BEGIN
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT id, type, archived_at INTO v_conv
    FROM public.team_conversations
   WHERE id = p_conversation_id
   FOR UPDATE;

  IF v_conv.id IS NULL THEN
    RAISE EXCEPTION 'conversation_not_found';
  END IF;

  -- Conversa direta não arquiva por aqui (não é grupo; o membro já tem o
  -- `is_archived` pessoal).
  IF v_conv.type NOT IN ('group', 'department') THEN
    RAISE EXCEPTION 'not_a_group_conversation';
  END IF;

  IF NOT public.pode_arquivar_team_conversation(p_conversation_id, v_profile_id) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  -- Idempotente: arquivar de novo não troca quem arquivou nem a data.
  IF v_conv.archived_at IS NOT NULL THEN
    RETURN;
  END IF;

  UPDATE public.team_conversations
     SET archived_at = now(),
         archived_by = v_profile_id
   WHERE id = p_conversation_id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (auth.uid(), 'archive', 'team_conversation', p_conversation_id,
          jsonb_build_object('archived_by', v_profile_id));
END;
$f$;

CREATE OR REPLACE FUNCTION public.unarchive_team_conversation(p_conversation_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $f$
DECLARE
  v_profile_id uuid := public.current_profile_id();
  v_conv record;
BEGIN
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT id, type, archived_at INTO v_conv
    FROM public.team_conversations
   WHERE id = p_conversation_id
   FOR UPDATE;

  IF v_conv.id IS NULL THEN
    RAISE EXCEPTION 'conversation_not_found';
  END IF;

  IF v_conv.type NOT IN ('group', 'department') THEN
    RAISE EXCEPTION 'not_a_group_conversation';
  END IF;

  IF NOT public.pode_arquivar_team_conversation(p_conversation_id, v_profile_id) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  IF v_conv.archived_at IS NULL THEN
    RETURN jsonb_build_object('already_active', true);
  END IF;

  UPDATE public.team_conversations
     SET archived_at = NULL,
         archived_by = NULL,
         updated_at = now()
   WHERE id = p_conversation_id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (auth.uid(), 'unarchive', 'team_conversation', p_conversation_id,
          jsonb_build_object('unarchived_by', v_profile_id));

  RETURN jsonb_build_object('already_active', false);
END;
$f$;

REVOKE ALL ON FUNCTION public.pode_arquivar_team_conversation(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.archive_team_conversation(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unarchive_team_conversation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.archive_team_conversation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unarchive_team_conversation(uuid) TO authenticated;