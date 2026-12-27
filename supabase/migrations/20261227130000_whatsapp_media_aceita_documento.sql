-- Bucket whatsapp-media volta a aceitar documento (pdf, docx, xlsx, zip, cdr, ai e qualquer outro).
--
-- CAUSA
-- A lista de tipos aceitos do bucket ficou so com image/jpeg, image/png, image/webp, video/mp4,
-- audio/ogg e audio/mpeg. Ela nao veio de nenhuma migration: foi mudada direto na configuracao
-- entre 04/09 e 08/09/2026. Desde entao o Storage recusa todo documento recebido com 415
-- ("mime type application/pdf is not supported") e a mensagem fica so com o link temporario.
-- Nenhum objeto fora desses seis tipos entrou no bucket depois de 04/09/2026.
--
-- O QUE MUDA
-- Qualquer tipo de arquivo, ate 100 MB (o limite de 25 MB veio da 20261010130000; antes dela ja
-- havia documento de 52 MB guardado). O bucket continua privado: quem le continua sendo decidido
-- pelas politicas de storage.objects, que nao mudam.
--
-- Idempotente: se a configuracao ja estiver assim, nao faz nada. Nao toca em nenhum arquivo.
--
-- ROLLBACK (volta a recusar documento)
--   UPDATE storage.buckets
--      SET allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp','video/mp4','audio/ogg','audio/mpeg'],
--          file_size_limit = 26214400
--    WHERE id = 'whatsapp-media';

UPDATE storage.buckets
   SET allowed_mime_types = NULL,
       file_size_limit = 104857600
 WHERE id = 'whatsapp-media'
   AND (allowed_mime_types IS NOT NULL OR file_size_limit IS DISTINCT FROM 104857600);

DO $confere$
BEGIN
  IF EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'whatsapp-media' AND public) THEN
    RAISE EXCEPTION 'whatsapp-media precisa ser privado para aceitar qualquer tipo de arquivo';
  END IF;
END
$confere$;
