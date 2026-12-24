-- E001 ? a leitura de midia privada do Storage passa a depender SO do caminho canonico
-- `<contact_uuid>/<arquivo>`, nunca de uma media_url escolhida pelo cliente.
--
-- POR QUE EXISTE (achado da auditoria de pendencia n 2982, 2992, 2993, 2994, 2997):
--   * "Users can read assigned whatsapp media" / "... audio messages"
--     (20261011003024) liberam o objeto quando ALGUM `messages.media_url` visivel termina no
--     caminho dele. A media_url e escrita pelo cliente no enqueue_outbound_message.
--   * O enqueue (20261010211000) so confere o dono do caminho antes do primeiro `?`, entao
--     `.../whatsapp-media/<meu>/x?y=/whatsapp-media/<alheio>/arquivo` passava no escopo e a
--     policy liberava a midia do contato de outro atendente.
--   * A policy aditiva "whatsapp media readable via visible message" (20261113170400) tem o
--     mesmo ramo por media_url e OR com as anteriores: nao anula nada.
--
-- O QUE FAZ:
--   1. `is_canonical_outbound_media_locator(path)` ? o formato aceito para media de SAIDA:
--      `<uuid>/<arquivo>`, sem `.`, `..`, barra codificada, `%` ou `?` no caminho. Sem lista fixa
--      de subpastas (o acervo real tem `<contato>/<tipo>/...`, `<contato>/<uuid>.<ext>` e pastas
--      legadas), mas com os segmentos exatamente no formato de UUID v4/qualquer versao.
--   2. `enqueue_outbound_message` recusa (22023 `invalid_outbound_media_url`) qualquer caminho de
--      bucket interno que nao seja canoneo. Fecha o `?` que embutia outro bucket: o caminho e
--      decodificado e confere o dono do PRIMEIRO segmento, e o resto do caminho nao pode conter
--      `?` nem barra codificada.
--   3. As tres policies de SELECT de `storage.objects` destes dois buckets sao recriadas SEM o
--      ramo por `media_url` de mensagem de saida. A posse do caminho vem de
--      `public.is_contact_visible_to_user((storage.foldername(name))[1]::uuid, auth.uid())`, que
--      e a MESMA regra da policy de `public.messages` (admin/supervisor, contato atribuido ou
--      membro ativo da fila) ? ninguem que ja lia a midia perde acesso.
--   4. Ramo legado (pastas `image/`, `video/`, `audio/`, `document/`, `sticker/`, `stickers/`):
--      continua valendo APENAS para mensagem recebida (`sender = 'contact'`) cujo `media_url`
--      casar exatamente com o objeto e cuja pasta de tipo seja o proprio `message_type` (ou
--      `stickers`). O cliente nao forja isso: `guard_message_provenance_fields`
--      (20261009162228) recusa INSERT/UPDATE de `media_url`, `sender` e `external_id` por
--      `authenticated`.
--
-- NADA MAIS MUDA: mesma visibilidade de `messages`, mesmos buckets, mesmos nomes de policy, mesmo
-- `enqueue_outbound_message` fora do trecho de media. `audio-messages` grava em
-- `<usuario>/<arquivo>` (whisper), entao mantem tambem o ramo da pasta `auth.uid()`.
--
-- Rollback (SQL executavel, na ordem) ? devolve o estado anterior byte a byte:
--   DROP FUNCTION IF EXISTS public.is_canonical_outbound_media_locator(text);
--   DROP POLICY IF EXISTS "Users can read assigned whatsapp media" ON storage.objects;
--   DROP POLICY IF EXISTS "Users can read assigned audio messages" ON storage.objects;
--   DROP POLICY IF EXISTS "whatsapp media readable via visible message" ON storage.objects;
--   -- e reaplicar os corpos de 20261011003024 (as duas primeiras) e de 20261113170400 (a
--   -- terceira), e o CREATE OR REPLACE de enqueue_outbound_message de 20261010211000.
--   -- Para conferir: \i supabase/migrations/20261011003024_whatsapp_media_policies_sem_curinga_like.sql
--   --                \i supabase/migrations/20261113170400_reaplica_whatsapp_media_select_scope.sql
--   --                \i supabase/migrations/20261010211000_enqueue_outbound_message_media_url_scope.sql
--
-- CLASSE: contrato (contem drop policy) ? aplicar so depois do merge, pelo fluxo de
-- docs/agentes/banco.md. `storage.objects` e lida o tempo todo: `lock_timeout` curto evita fila de
-- leitores atras do AccessExclusiveLock do DROP/CREATE POLICY.

SET LOCAL lock_timeout = '3s';

-- ---------------------------------------------------------------------------------------------
-- 1. Formato canonico do locator de media de saida.
-- ---------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_canonical_outbound_media_locator(p_path text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $function$
  SELECT p_path IS NOT NULL
     AND length(p_path) BETWEEN 3 AND 4096
     -- 1o segmento: UUID do contato
     AND split_part(p_path, '/', 1)
           ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
     -- precisa haver arquivo depois da pasta do contato
     AND position('/' IN p_path) > 0
     AND split_part(p_path, '/', 2) <> ''
     -- sem query string embutindo outro caminho/bucket
     AND position('?' IN p_path) = 0
     AND position('%' IN p_path) = 0
     -- sem travessia de diretorio em nenhuma forma (literal ou codificada)
     AND NOT EXISTS (
       SELECT 1
       FROM unnest(string_to_array(lower(p_path), '/')) AS segmento
       WHERE segmento IN ('.', '..')
          OR segmento ~ '%2e'
          OR position(chr(92) IN segmento) > 0
     );
$function$;

COMMENT ON FUNCTION public.is_canonical_outbound_media_locator(text) IS
  'Formato aceito para caminho de midia de saida nos buckets internos: <contact_uuid>/<arquivo>, sem ., .., % nem ?. Usado pelo enqueue_outbound_message e pelas policies de storage.objects.';

REVOKE ALL ON FUNCTION public.is_canonical_outbound_media_locator(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_canonical_outbound_media_locator(text) TO authenticated, service_role;