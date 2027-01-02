-- =====================================================================
-- Lote 2I do resgate do PR 4718: grupo e midia arquivam em vez de apagar
-- (AUD-ZAPP-03 e AUD-ZAPP-14) e os buckets de midia deixam de ser publicos.
-- Desfazer: supabase/voltas/volta-20261231151000_lote2i_grupo_e_midia_arquivam.sql
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '180s';

-- 1) buckets de midia privados (SEC-04) --
-- SEC-SAIDAS_DE_INFORMACAO-04 (docs/audits/SEGURANCA_SAIDAS_DE_INFORMACAO_2026-10-07.md:169).
--
-- `audio-memes`, `custom-emojis` e `stickers` seguiam com public = true: quem
-- tivesse a URL (mesmo depois de copiada para histórico, proxy ou DNS) abria o
-- arquivo SEM sessão. `avatars` já tinha sido fechado; estes três ficaram.
--
-- A leitura autorizada já existe e não depende da flag: as policies de SELECT em
-- storage.objects (Public read audio memes / Public read for custom emojis /
-- Anyone can view stickers) filtram por bucket_id, então continuam valendo com
-- o bucket privado. O app resolve o locator por URL assinada
-- (PRIVATE_MEDIA_BUCKETS em src/lib/storage_object_reference.ts) e as edges
-- assinam antes de entregar à Evolution (resolvePrivateBucketUrl em
-- _shared/evolution-api-proxy.ts).
--
-- Sem DROP, sem DELETE: nenhum objeto é apagado, só deixa de ser servido anonimamente.
UPDATE storage.buckets
   SET public = false
 WHERE id IN ('audio-memes', 'custom-emojis', 'stickers');

-- 2) grupo arquiva em vez de apagar (AUD-ZAPP-03) --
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
-- (versao 1 de archive_team_conversation omitida: a versao de 20261219233000 vale)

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

-- 3) grupo volta a aparecer (desarquivar) --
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

-- 4) midia (figurinha, audio-meme, emoji) arquiva em vez de apagar (AUD-ZAPP-14) --
-- ZAPP-14 (auditoria de saida de informacao, item MEDIA): a biblioteca de midia
-- (figurinhas, audios, emojis) tinha exclusao em massa que apagava a linha e o arquivo
-- do bucket, sem trilha e sem volta. Nenhuma midia some: o item passa a ser ARQUIVADO
-- (sai do catalogo e do seletor, o arquivo fica no bucket) e a remocao real fica restrita
-- a service_role.
--
-- Idempotente e retrocompativel. Reversao:
--   ALTER TABLE public.stickers      DROP COLUMN IF EXISTS archived_at, DROP COLUMN IF EXISTS archived_by;
--   ALTER TABLE public.audio_memes   DROP COLUMN IF EXISTS archived_at, DROP COLUMN IF EXISTS archived_by;
--   ALTER TABLE public.custom_emojis DROP COLUMN IF EXISTS archived_at, DROP COLUMN IF EXISTS archived_by;
--   (e recriar as policies de DELETE originais:
--     stickers "Authenticated users can delete stickers" e "Users can delete own stickers",
--     audio_memes "Users can delete own audio memes",
--     custom_emojis "Authenticated users can delete custom emojis")

SET LOCAL lock_timeout = '3s';

DO $mig$
DECLARE
  t text;
  pol text;
BEGIN
  FOREACH t IN ARRAY ARRAY['stickers', 'audio_memes', 'custom_emojis'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = t AND column_name = 'archived_at'
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN archived_at timestamptz, ADD COLUMN archived_by uuid', t);
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = t AND column_name = 'archived_by'
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN archived_by uuid', t);
    END IF;

    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%I_archived_at ON public.%I (archived_at)', t, t);

    -- Revoga as policies de DELETE para authenticated (cada tabela tem a sua, com nomes e
    -- criterios diferentes) e deixa so o system admin (service_role) apagando.
    FOREACH pol IN ARRAY ARRAY[
      'Authenticated users can delete stickers',
      'Users can delete own stickers',
      'Users can delete own audio memes',
      'Authenticated users can delete custom emojis'
    ] LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol, t);
    END LOOP;

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_delete_service_only', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO service_role USING (true)',
      t || '_delete_service_only', t);
  END LOOP;
END
$mig$;

COMMENT ON COLUMN public.stickers.archived_at IS 'Quando a figurinha foi arquivada; arquivada sai do catalogo e o arquivo fica no bucket (ZAPP-14).';
COMMENT ON COLUMN public.audio_memes.archived_at IS 'Quando o audio foi arquivado; arquivado sai do catalogo e o arquivo fica no bucket (ZAPP-14).';
COMMENT ON COLUMN public.custom_emojis.archived_at IS 'Quando o emoji foi arquivado; arquivado sai do catalogo e o arquivo fica no bucket (ZAPP-14).';

-- Uma unica funcao para as tres tabelas: mesma regra de quem pode (auth.uid() nao nulo),
-- grava em audit_logs e responde not_authorized quando a RLS barra.
CREATE OR REPLACE FUNCTION public.archive_media_item(p_table text, p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_rows integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_table NOT IN ('stickers', 'audio_memes', 'custom_emojis') THEN
    RAISE EXCEPTION 'tabela_invalida';
  END IF;

  EXECUTE format(
    'UPDATE public.%I SET archived_at = COALESCE(archived_at, now()) WHERE id = $1',
    p_table) USING p_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;

  IF v_rows = 0 THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (auth.uid(), 'archive', p_table, p_id, jsonb_build_object('table', p_table));
END;
$f$;

REVOKE ALL ON FUNCTION public.archive_media_item(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.archive_media_item(text, uuid) TO authenticated;

-- O chat interno lista os audios meme por esta RPC: ela precisa esconder o que foi
-- arquivado, senao o item "excluido" voltaria no proximo load.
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
    AND m.archived_at IS NULL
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

COMMIT;
