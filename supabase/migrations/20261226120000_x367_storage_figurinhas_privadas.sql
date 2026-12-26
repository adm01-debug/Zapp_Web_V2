-- X367 — figurinha pessoal só para o dono; leitura de bucket por pasta, não por equipe inteira.
--
-- Rollback (SQL executável, na ordem):
--   DROP POLICY IF EXISTS "stickers shared or own read" ON public.stickers;
--   CREATE POLICY "Authenticated users can view stickers" ON public.stickers FOR SELECT TO authenticated USING (true);
--   DROP POLICY IF EXISTS "stickers owner write" ON public.stickers;
--   CREATE POLICY "Authenticated users can insert stickers" ON public.stickers FOR INSERT TO authenticated WITH CHECK (true);
--   CREATE POLICY "Authenticated users can update stickers" ON public.stickers FOR UPDATE TO authenticated USING (true);
--   CREATE POLICY "Authenticated users can delete stickers" ON public.stickers FOR DELETE TO authenticated USING (true);
--   DROP POLICY IF EXISTS "stickers owner upload" ON storage.objects;
--   CREATE POLICY "Auth upload stickers owned" ON storage.objects FOR INSERT TO authenticated
--     WITH CHECK (bucket_id = 'stickers' AND (is_admin_or_supervisor(auth.uid()) OR (storage.foldername(name))[1] = auth.uid()::text));
--   DROP POLICY IF EXISTS "stickers owner update" ON storage.objects;
--   CREATE POLICY "Users can update own stickers" ON storage.objects FOR UPDATE TO authenticated
--     USING (bucket_id = 'stickers' AND (storage.foldername(name))[1] = auth.uid()::text)
--     WITH CHECK (bucket_id = 'stickers' AND (storage.foldername(name))[1] = auth.uid()::text);
--   DROP POLICY IF EXISTS "stickers read shared folder or own" ON storage.objects;
--   CREATE POLICY "Anyone can view stickers" ON storage.objects FOR SELECT TO authenticated
--     USING ((bucket_id = 'stickers'::text));
--   DROP POLICY IF EXISTS "custom-emojis owner upload" ON storage.objects;
--   CREATE POLICY "Auth upload custom emojis owned" ON storage.objects FOR INSERT TO authenticated
--     WITH CHECK (bucket_id = 'custom-emojis' AND (is_admin_or_supervisor(auth.uid()) OR (storage.foldername(name))[1] = auth.uid()::text));
--   DROP POLICY IF EXISTS "custom-emojis owner update" ON storage.objects;
--   CREATE POLICY "Users can update own custom emojis" ON storage.objects FOR UPDATE TO authenticated
--     USING (bucket_id = 'custom-emojis' AND (storage.foldername(name))[1] = auth.uid()::text)
--     WITH CHECK (bucket_id = 'custom-emojis' AND (storage.foldername(name))[1] = auth.uid()::text);
--
-- O QUE ESTAVA ABERTO. A tabela `public.stickers` guarda figurinha PESSOAL
-- (`owner_id`) junto da compartilhada, mas a policy de SELECT era `USING (true)` e a de
-- INSERT/UPDATE/DELETE também — qualquer autenticado lia, editava e apagava a figurinha
-- pessoal de outro. Nos buckets, INSERT/UPDATE comparavam a pasta com `auth.uid()`, mas a
-- LEITURA não: `USING (bucket_id = 'stickers')` e o mesmo em `custom-emojis`, então a
-- biblioteca de media só listava — sem barreira — tudo o que qualquer um enviou.
--
-- COMO FICA. Leitura da linha: compartilhada (`owner_id IS NULL`, a biblioteca que a equipe
-- vê) OU do próprio dono (`owner_id = current_profile_id()`), com admin/supervisor fora da
-- restrição para moderação, como nas demais tabelas. Escrita: só na própria linha, ou em
-- linha compartilhada por admin/supervisor. No Storage, os mesmos três verbos passam a
-- comparar a pasta (primeiro segmento) com o `auth.uid()`; o upload continua usando
-- `<auth.uid()>/arquivo` (`requireUserStoragePath`), sem caminho novo.
--
-- NADA É APAGADO. Objetos antigos gravados fora da pasta do dono continuam existindo e
-- continuam podendo ser exibidos pela URL pública do bucket; a policy só deixa de listá-los
-- em nome de outra pessoa. A migração desses objetos para o caminho por usuário é o batch
-- idempotente de `supabase/functions/batch-fetch-avatars` + backfill do dono, tratado
-- separadamente (apagar objeto legado é destrutivo e depende do dono).

-- 1. Tabela: leitura por dono, admin/supervisor para moderação.
DROP POLICY IF EXISTS "Authenticated users can view stickers" ON public.stickers;
CREATE POLICY "stickers shared or own read" ON public.stickers FOR SELECT TO authenticated
  USING (
    owner_id IS NULL
    OR owner_id = public.current_profile_id()
    OR public.is_admin_or_supervisor(auth.uid())
  );

-- 2. Tabela: escrita só na própria linha; linha compartilhada fica com admin/supervisor.
DROP POLICY IF EXISTS "Authenticated users can insert stickers" ON public.stickers;
DROP POLICY IF EXISTS "Authenticated users can update stickers" ON public.stickers;
DROP POLICY IF EXISTS "Authenticated users can delete stickers" ON public.stickers;

CREATE POLICY "stickers owner write" ON public.stickers FOR ALL TO authenticated
  USING (
    owner_id = public.current_profile_id()
    OR (owner_id IS NULL AND public.is_admin_or_supervisor(auth.uid()))
  )
  WITH CHECK (
    owner_id = public.current_profile_id()
    OR (owner_id IS NULL AND public.is_admin_or_supervisor(auth.uid()))
  );

-- 3. Storage `stickers`: leitura só da própria pasta; a pasta `shared` continua legível
--    para a equipe (é o destino de figurinha compartilhada gravada fora da pasta do dono).
DROP POLICY IF EXISTS "Anyone can view stickers" ON storage.objects;
DROP POLICY IF EXISTS "stickers read shared folder or own" ON storage.objects;
CREATE POLICY "stickers read shared folder or own" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'stickers'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "Auth upload stickers owned" ON storage.objects;
CREATE POLICY "stickers owner upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'stickers'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "Users can update own stickers" ON storage.objects;
CREATE POLICY "stickers owner update" ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'stickers'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  )
  WITH CHECK (
    bucket_id = 'stickers'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- 4. Storage `custom-emojis`: mesmo tratamento. A pasta do emoji é a do usuário que enviou
--    (`requireUserStoragePath`), então leitura/gravação por pasta não tira nada de ninguém.
DROP POLICY IF EXISTS "Public read for custom emojis" ON storage.objects;
DROP POLICY IF EXISTS "custom-emojis read own" ON storage.objects;
CREATE POLICY "custom-emojis read own" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'custom-emojis'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "Auth upload custom emojis owned" ON storage.objects;
CREATE POLICY "custom-emojis owner upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'custom-emojis'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "Users can update own custom emojis" ON storage.objects;
CREATE POLICY "custom-emojis owner update" ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'custom-emojis'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  )
  WITH CHECK (
    bucket_id = 'custom-emojis'
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- 5. Índice que a leitura por dono usa (já criado em 20260409003146; `IF NOT EXISTS` para
--    rodar em base onde o nome mudou).
CREATE INDEX IF NOT EXISTS idx_stickers_owner_id ON public.stickers (owner_id) WHERE owner_id IS NOT NULL;
