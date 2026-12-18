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