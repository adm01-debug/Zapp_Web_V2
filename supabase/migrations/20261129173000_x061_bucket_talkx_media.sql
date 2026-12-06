-- X061 — bucket privado `talkx-media` (CAP-059).
--
-- Sintoma: o motor do Talk X já usa o bucket em todo lugar — o envio
-- (`talkx-send/process-recipient.ts:41-44`, `TALKX_MEDIA_BUCKETS`), a assinatura
-- de URL privada (X062) e o expurgo de órfãos (`talkx-storage-purge`) — e a tela
-- (`src/components/talkx/useTalkXMediaUpload.ts:28`) envia o arquivo direto para
-- `talkx-media`. Só que NENHUMA migration criava o bucket: em qualquer ambiente
-- restaurado a partir da cadeia de migrations, anexar mídia no Talk X falhava
-- com "Bucket not found". Telas prontas (X095, X129) ficavam desligadas.
--
-- Correção: o bucket passa a existir pela cadeia, com o MESMO contrato que a
-- tela e a Edge já aplicam:
--   * privado (`public = false`) — o arquivo nunca sai por URL pública;
--   * 16 MB (16 777 216 bytes, `TALKX_MEDIA_MAX_BYTES`);
--   * lista FECHADA de tipos (`TALKX_MEDIA_MIME_TYPES`), a mesma do editor e do
--     wizard, para que o que a tela aceita seja exatamente o que o bucket aceita.
--
-- `ON CONFLICT DO NOTHING` mantém o ambiente onde o bucket foi criado à mão.
-- Leitura para envio é por URL ASSINADA com service role (`createSignedUrl` em
-- X062), que não passa por policy de objeto: por isso não existe policy de
-- SELECT aberta. O upload é do próprio usuário no prefixo `<profile_id>/`
-- (contrato de `talkxMediaObjectPath`); INSERT/UPDATE/DELETE ficam restritos a
-- esse prefixo, e admin/supervisor pode remover qualquer objeto do bucket.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'talkx-media',
  'talkx-media',
  false,
  16777216,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'video/mp4',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'audio/ogg',
    'audio/mpeg',
    'audio/mp4'
  ]
)
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = 16777216,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DO $policy$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'storage'
       AND tablename = 'objects'
       AND policyname = 'talkx_media_insert_proprio_prefixo'
  ) THEN
    CREATE POLICY "talkx_media_insert_proprio_prefixo"
      ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'talkx-media'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'storage'
       AND tablename = 'objects'
       AND policyname = 'talkx_media_update_proprio_prefixo'
  ) THEN
    CREATE POLICY "talkx_media_update_proprio_prefixo"
      ON storage.objects FOR UPDATE TO authenticated
      USING (
        bucket_id = 'talkx-media'
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
      WITH CHECK (
        bucket_id = 'talkx-media'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'storage'
       AND tablename = 'objects'
       AND policyname = 'talkx_media_delete_proprio_ou_admin'
  ) THEN
    CREATE POLICY "talkx_media_delete_proprio_ou_admin"
      ON storage.objects FOR DELETE TO authenticated
      USING (
        bucket_id = 'talkx-media'
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_admin_or_supervisor(auth.uid())
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'storage'
       AND tablename = 'objects'
       AND policyname = 'talkx_media_select_proprio_ou_admin'
  ) THEN
    -- O envio usa URL assinada (service role); esta policy cobre só o que a tela
    -- consulta direto para pré-visualizar o próprio arquivo ou moderar.
    CREATE POLICY "talkx_media_select_proprio_ou_admin"
      ON storage.objects FOR SELECT TO authenticated
      USING (
        bucket_id = 'talkx-media'
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_admin_or_supervisor(auth.uid())
        )
      );
  END IF;
END
$policy$;
