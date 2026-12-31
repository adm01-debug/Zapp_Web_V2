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
