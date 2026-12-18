-- B15 (docs/pendencias/rls-de-messages-a-ciclo-de-vida-bucket-audio-mem-b15.md) — parte 1:
-- filtrar mensagens apagadas na leitura de midia privada.
--
-- POR QUE EXISTE: `messages.is_deleted` e soft delete (20260315193759, com o COMMENT da tabela desde
-- 20260905040000 declarando isso). Todo caminho de LEITURA de mensagem filtra
-- `COALESCE(m.is_deleted, false) = false` (ex.: 20261011010003_talk_me_list_pending_messages.sql:103,
-- 20261011010003:109). Isso vale para o TEXTO da mensagem — mas nao para o BINARIO dela.
--
-- As tres policies de Storage que liberam os buckets privados de midia NAO filtram is_deleted:
--   * "whatsapp media readable via visible message" (vigente em 20261113170400:45-73)
--   * "Users can read assigned whatsapp media"       (20261011003024:24-50)
--   * "Users can read assigned audio messages"       (20261011003024:52-...)
-- `is_contact_visible_to_user` (20260909200000) tambem nao filtra is_deleted (grep = 0 ocorrencias).
--
-- EFEITO HOJE: depois de apagar uma mensagem no WhatsApp, o texto some da inbox mas quem ja tinha o
-- media_url baixa o arquivo (foto, audio, sticker) indefinidamente. A promessa de "mensagem apagada"
-- so vale para metade do dado.
--
-- O QUE FAZ: recria as MESMAS tres policies, com o MESMO nome e o MESMO corpo vigente, acrescentando
-- `AND COALESCE(m.is_deleted, false) = false` na unica condicao que consulta `public.messages`.
-- A condicao de atribuicao direta pela pasta do contato (`(storage.foldername(name))[1] IN (contatos
-- do usuario)`) NAO e tocada: ela nao prova que o objeto pertence a uma mensagem apagada — vale para o
-- contato inteiro, e nao so para uma linha. Fechar isso exigiria mudar o desenho da pasta de upload e
-- e decisao de arquitetura (registrada no card, parte 2 do B15).
-- DROP + CREATE com o mesmo nome: idempotente, pode rodar 2x. Nenhuma migration posterior a
-- 20261113170400 redefine estas policies (conferido por grep em origin/main).
--
-- Nao mexe em `audio-memes` (bucket publico). Tornar esse bucket privado quebraria a reproducao de todo
-- audio-meme ja enviado (a URL publica esta gravada em audio_memes.audio_url/messages.media_url) sem
-- useResolvedStorageUrl plugado — decisao do dono, nao diff de migration (parte 2 do B15).
--
-- Rollback (SQL executavel, na ordem) — volta ao predicado vigente antes desta migration:
--   DROP POLICY IF EXISTS "whatsapp media readable via visible message" ON storage.objects;
--   CREATE POLICY "whatsapp media readable via visible message" ON storage.objects FOR SELECT TO
--   authenticated USING (<corpo de 20261113170400:45-73, sem a linha de is_deleted>);
--   e o mesmo para "Users can read assigned whatsapp media" / "Users can read assigned audio messages"
--   a partir de 20261011003024.
--
-- CLASSE: contrato (contem drop policy) — aplicar so depois do merge, pelo fluxo de
-- docs/agentes/banco.md.
SET LOCAL lock_timeout = '3s';

DROP POLICY IF EXISTS "whatsapp media readable via visible message" ON storage.objects;
CREATE POLICY "whatsapp media readable via visible message"
ON storage.objects FOR SELECT TO authenticated
USING (
  objects.bucket_id = ANY (ARRAY['whatsapp-media'::text, 'audio-messages'::text])
  AND EXISTS (
    SELECT 1
    FROM public.messages m
    WHERE m.media_url IS NOT NULL
      AND COALESCE(m.is_deleted, false) = false
      AND public.is_contact_visible_to_user(m.contact_id, auth.uid()) IS TRUE
      AND (
        m.contact_id::text = (storage.foldername(objects.name))[1]
        OR (m.sender = 'contact' AND (storage.foldername(objects.name))[1] = m.message_type)
      )
      AND (
        right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
          = '/' || objects.bucket_id || '/' || objects.name
        OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0
        OR right(m.media_url, length('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')))
          = '/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')
        OR position('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20') || '?' IN m.media_url) > 0
      )
  )
);

DROP POLICY IF EXISTS "Users can read assigned whatsapp media" ON storage.objects;
CREATE POLICY "Users can read assigned whatsapp media"
  ON storage.objects FOR SELECT TO authenticated USING (
    bucket_id = 'whatsapp-media'
    AND (
      is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] IN (
        SELECT c.id::text FROM public.contacts c
        WHERE c.assigned_to IN (
          SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid()
        )
      )
      OR EXISTS (
        SELECT 1 FROM public.messages m
        JOIN public.contacts c ON c.id = m.contact_id
        WHERE m.media_url IS NOT NULL
          AND COALESCE(m.is_deleted, false) = false
          AND (
            right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
              = '/' || objects.bucket_id || '/' || objects.name
            OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0
            OR right(m.media_url, length('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')))
              = '/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')
            OR position('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20') || '?' IN m.media_url) > 0
          )
          AND c.assigned_to IN (
            SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid()
          )
      )
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "Users can read assigned audio messages" ON storage.objects;
CREATE POLICY "Users can read assigned audio messages"
  ON storage.objects FOR SELECT TO authenticated USING (
    bucket_id = 'audio-messages'
    AND (
      is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] IN (
        SELECT c.id::text FROM public.contacts c
        WHERE c.assigned_to IN (
          SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid()
        )
      )
      OR EXISTS (
        SELECT 1 FROM public.messages m
        JOIN public.contacts c ON c.id = m.contact_id
        WHERE m.media_url IS NOT NULL
          AND COALESCE(m.is_deleted, false) = false
          AND (
            right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
              = '/' || objects.bucket_id || '/' || objects.name
            OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0
            OR right(m.media_url, length('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')))
              = '/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')
            OR position('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20') || '?' IN m.media_url) > 0
          )
          AND c.assigned_to IN (
            SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid()
          )
      )
    )
  );
