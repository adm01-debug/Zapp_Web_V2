-- Desfazer de supabase/migrations/20261231151000_lote2i_grupo_e_midia_arquivam.sql
-- Devolve: buckets publicos, policies de DELETE das midias, policy de DELETE dos
-- grupos, e remove as colunas de arquivamento e as funcoes novas.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

-- 1) buckets voltam a ser publicos (estado antes de 20261217021000_sec04)
UPDATE storage.buckets SET public = true
 WHERE id IN ('audio-memes', 'custom-emojis', 'stickers');

-- 2) policies de DELETE das midias, com os nomes e criterios finais da main
DROP POLICY IF EXISTS stickers_delete_service_only ON public.stickers;
DROP POLICY IF EXISTS audio_memes_delete_service_only ON public.audio_memes;
DROP POLICY IF EXISTS custom_emojis_delete_service_only ON public.custom_emojis;

-- A regra do DELETE de sticker no ar e "Sticker delete with ownership"
-- (dono do sticker ou admin/supervisor, comparando uploaded_by::text). A regra
-- "Authenticated users can delete stickers" NAO existe na producao: nao se cria.
DROP POLICY IF EXISTS "Authenticated users can delete stickers" ON public.stickers;
DROP POLICY IF EXISTS "Sticker delete with ownership" ON public.stickers;
CREATE POLICY "Sticker delete with ownership"
  ON public.stickers FOR DELETE TO authenticated
  USING ((uploaded_by = (SELECT auth.uid())::text) OR public.is_admin_or_supervisor((SELECT auth.uid())));

DROP POLICY IF EXISTS "Users can delete own audio memes" ON public.audio_memes;
CREATE POLICY "Users can delete own audio memes"
  ON public.audio_memes FOR DELETE TO authenticated
  USING (uploaded_by = (SELECT auth.uid()) OR public.is_admin_or_supervisor((SELECT auth.uid())));

DROP POLICY IF EXISTS "Users can delete own or admin custom emojis" ON public.custom_emojis;
CREATE POLICY "Users can delete own or admin custom emojis"
  ON public.custom_emojis FOR DELETE TO authenticated
  USING ((uploaded_by = (SELECT auth.uid())) OR public.is_admin_or_supervisor((SELECT auth.uid())));

-- 3) grupos: volta a policy de DELETE e sai a de service_role
DROP POLICY IF EXISTS team_conversations_delete_service_only ON public.team_conversations;
CREATE POLICY "Conversation creator or admin can delete" ON public.team_conversations
  FOR DELETE TO authenticated
  USING (
    (created_by = current_profile_id())
    OR public.is_admin_or_supervisor((SELECT auth.uid()))
  );
ALTER TABLE public.team_conversations DROP COLUMN IF EXISTS archived_at;
ALTER TABLE public.team_conversations DROP COLUMN IF EXISTS archived_by;
DROP INDEX IF EXISTS public.idx_team_conversations_archived_at;

-- 4) midias: saem as colunas de arquivamento e o indice
ALTER TABLE public.stickers      DROP COLUMN IF EXISTS archived_at, DROP COLUMN IF EXISTS archived_by;
ALTER TABLE public.audio_memes   DROP COLUMN IF EXISTS archived_at, DROP COLUMN IF EXISTS archived_by;
ALTER TABLE public.custom_emojis DROP COLUMN IF EXISTS archived_at, DROP COLUMN IF EXISTS archived_by;
DROP INDEX IF EXISTS public.idx_stickers_archived_at;
DROP INDEX IF EXISTS public.idx_audio_memes_archived_at;
DROP INDEX IF EXISTS public.idx_custom_emojis_archived_at;

-- 5) funcoes novas saem
DROP FUNCTION IF EXISTS public.pode_arquivar_team_conversation(uuid, uuid);
DROP FUNCTION IF EXISTS public.archive_team_conversation(uuid);
DROP FUNCTION IF EXISTS public.unarchive_team_conversation(uuid);
DROP FUNCTION IF EXISTS public.archive_media_item(text, uuid);
-- 6) volta a versao da main de fn_list_audio_memes_for_user (sem filtro de arquivados)
CREATE OR REPLACE FUNCTION public.fn_list_audio_memes_for_user(
  p_category text DEFAULT NULL,
  p_only_favs boolean DEFAULT false,
  p_search text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  name text,
  audio_url text,
  category text,
  duration_seconds numeric,
  use_count integer,
  is_favorite boolean,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    m.id,
    m.name,
    m.audio_url,
    m.category,
    m.duration_seconds,
    m.use_count,
    (f.id IS NOT NULL) AS is_favorite,
    m.created_at
  FROM public.audio_memes m
  LEFT JOIN public.audio_meme_favorites f
    ON f.meme_id = m.id AND f.user_id = auth.uid()
  WHERE auth.uid() IS NOT NULL
    AND (p_category IS NULL OR m.category = p_category)
    AND (NOT p_only_favs OR f.id IS NOT NULL)
    AND (
      p_search IS NULL
      OR p_search = ''
      OR m.name ILIKE '%' || p_search || '%'
      OR m.category ILIKE '%' || p_search || '%'
    )
  ORDER BY (f.id IS NOT NULL) DESC, m.use_count DESC, m.name ASC
  LIMIT 1000;
$$;

GRANT EXECUTE ON FUNCTION public.fn_list_audio_memes_for_user(text, boolean, text) TO authenticated;

-- 7) o grupo arquivado volta a aparecer na caixa de entrada (get_team_inbox da main)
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
  ORDER BY c.updated_at DESC NULLS LAST;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_team_inbox() TO authenticated;

COMMIT;
