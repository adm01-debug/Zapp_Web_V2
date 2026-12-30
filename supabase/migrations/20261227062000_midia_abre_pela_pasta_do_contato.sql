-- Midia do WhatsApp abre pela pasta do contato.
--
-- O QUE MUDA
-- As tres regras de leitura dos espacos whatsapp-media e audio-messages passam a seguir o contato dono do
-- arquivo: pela pasta do contato (<codigo do contato>/<arquivo>) ou, no acervo antigo (pasta por tipo),
-- pela mensagem que o app ja mostra. No acervo antigo, midia de mensagem apagada deixa de abrir.
-- Quem atende o contato pela fila passa a abrir a midia dele, como ja abre a conversa.
--
-- O QUE NAO MUDA
-- Administrador e supervisor continuam abrindo tudo. O sussurro (audio na pasta do proprio usuario) continua.
-- Gravar e apagar arquivo seguem com as regras de hoje. Nenhum arquivo e nenhuma mensagem sao tocados.
--
-- Idempotente. O trecho e igual ao da parte MIDIA_PRIVADA do lote de regras de acesso, menos a funcao de envio e
-- os comentarios das regras (o dono da tabela do armazenamento e outra conta).
--
-- ROLLBACK: rodar de novo a 20261011003024 (duas regras) e o trecho CREATE POLICY da 20261011010000 (a terceira);
-- depois DROP FUNCTION public.is_canonical_outbound_media_locator(text).

SET lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.is_canonical_outbound_media_locator(p_path text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $function$
  SELECT p_path IS NOT NULL
     AND length(p_path) BETWEEN 3 AND 4096
     AND split_part(p_path, '/', 1)
           ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
     AND position('/' IN p_path) > 0
     AND split_part(p_path, '/', 2) <> ''
     AND position('?' IN p_path) = 0
     AND position('%' IN p_path) = 0
     AND NOT EXISTS (
       SELECT 1
       FROM unnest(string_to_array(lower(p_path), '/')) AS segmento
       WHERE segmento IN ('.', '..')
          OR segmento ~ '%2e'
          OR position(chr(92) IN segmento) > 0
     );
$function$;

COMMENT ON FUNCTION public.is_canonical_outbound_media_locator(text) IS
  'Formato aceito para caminho de midia de saida nos buckets internos: <contact_uuid>/<arquivo>, sem ., .., % nem ?. Usado pelas policies de storage.objects.';

REVOKE ALL ON FUNCTION public.is_canonical_outbound_media_locator(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_canonical_outbound_media_locator(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Users can read assigned whatsapp media" ON storage.objects;
CREATE POLICY "Users can read assigned whatsapp media"
  ON storage.objects FOR SELECT TO authenticated USING (
    bucket_id = 'whatsapp-media'
    AND (
      is_admin_or_supervisor(auth.uid())
      OR
      (
        public.is_canonical_outbound_media_locator(objects.name)
        AND public.is_contact_visible_to_user((storage.foldername(objects.name))[1]::uuid, auth.uid()) IS TRUE
      )
      OR EXISTS (
        SELECT 1
        FROM public.messages m
        WHERE m.media_url IS NOT NULL
          AND (m.sender = 'contact' OR m.created_at < timestamptz '2026-11-01 00:00:00+00')
          AND COALESCE(m.is_deleted, false) = false
          AND public.is_contact_visible_to_user(m.contact_id, auth.uid()) IS TRUE
          AND (
            right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
              = '/' || objects.bucket_id || '/' || objects.name
            OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0
            OR right(m.media_url, length('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')))
              = '/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')
            OR position('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20') || '?' IN m.media_url) > 0
          )
      )
    )
  );

DROP POLICY IF EXISTS "Users can read assigned audio messages" ON storage.objects;
CREATE POLICY "Users can read assigned audio messages"
  ON storage.objects FOR SELECT TO authenticated USING (
    bucket_id = 'audio-messages'
    AND (
      is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(objects.name))[1] = auth.uid()::text
      OR (
        public.is_canonical_outbound_media_locator(objects.name)
        AND public.is_contact_visible_to_user((storage.foldername(objects.name))[1]::uuid, auth.uid()) IS TRUE
      )
      OR EXISTS (
        SELECT 1
        FROM public.messages m
        WHERE m.media_url IS NOT NULL
          AND (m.sender = 'contact' OR m.created_at < timestamptz '2026-11-01 00:00:00+00')
          AND COALESCE(m.is_deleted, false) = false
          AND public.is_contact_visible_to_user(m.contact_id, auth.uid()) IS TRUE
          AND (
            right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
              = '/' || objects.bucket_id || '/' || objects.name
            OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0
            OR right(m.media_url, length('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')))
              = '/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')
            OR position('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20') || '?' IN m.media_url) > 0
          )
      )
    )
  );

DROP POLICY IF EXISTS "whatsapp media readable via visible message" ON storage.objects;
CREATE POLICY "whatsapp media readable via visible message"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    objects.bucket_id = ANY (ARRAY['whatsapp-media'::text, 'audio-messages'::text])
    AND (
      (
        public.is_canonical_outbound_media_locator(objects.name)
        AND public.is_contact_visible_to_user((storage.foldername(objects.name))[1]::uuid, auth.uid()) IS TRUE
      )
      OR EXISTS (
        SELECT 1
        FROM public.messages m
        WHERE m.media_url IS NOT NULL
          AND (m.sender = 'contact' OR m.created_at < timestamptz '2026-11-01 00:00:00+00')
          AND COALESCE(m.is_deleted, false) = false
          AND public.is_contact_visible_to_user(m.contact_id, auth.uid()) IS TRUE
          AND (
            right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
              = '/' || objects.bucket_id || '/' || objects.name
            OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0
            OR right(m.media_url, length('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')))
              = '/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')
            OR position('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20') || '?' IN m.media_url) > 0
          )
      )
    )
  );

RESET lock_timeout;

DO $confere$
BEGIN
  IF (SELECT count(*) FROM pg_policies
      WHERE schemaname = 'storage' AND tablename = 'objects' AND cmd = 'SELECT'
        AND policyname IN ('Users can read assigned whatsapp media', 'Users can read assigned audio messages',
                           'whatsapp media readable via visible message')
        AND qual LIKE '%is_canonical_outbound_media_locator%') <> 3 THEN
    RAISE EXCEPTION 'regras de leitura da midia: esperava 3 no texto novo';
  END IF;
END;
$confere$;
