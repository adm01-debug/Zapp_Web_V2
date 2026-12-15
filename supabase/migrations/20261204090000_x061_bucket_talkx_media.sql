-- 20261204090000_x061_bucket_talkx_media
-- rollback:
--   drop policy if exists talkx_media_select on storage.objects;
--   drop policy if exists talkx_media_insert on storage.objects;
--   drop policy if exists talkx_media_update on storage.objects;
--   drop policy if exists talkx_media_delete on storage.objects;
--   delete from storage.buckets where id = 'talkx-media';
--
-- X061 — bucket PRIVADO `talkx-media` (docs/audits/funcionalidades-pendentes-2026-11-28/01-talkx.md).
--
-- O front JA usa o bucket: `useTalkXMediaUpload.ts:25` envia para
-- `talkx-media/<profile_id>/<uuid>-<arquivo>` e `useTalkXMediaUrl.ts:17` assina a previa.
-- Nenhuma migration criava o bucket, entao TODO upload do Talk X falhava em producao
-- (`Bucket not found`). Esta migration fecha essa lacuna; nenhum objeto existente muda.
--
-- Contrato do caminho: `<profile_id>/<uuid>-<arquivo>`. O primeiro segmento e o
-- `public.profiles.id` de quem enviou — NAO e `auth.uid()` (em `profiles`, a coluna
-- `user_id` e que casa com `auth.users.id`). Por isso a policy resolve o perfil de quem
-- esta logado e compara com o prefixo do objeto.
--
-- Privado (`public = false`): a previa e o envio usam URL/objeto assinado ou
-- autenticado, nunca link publico.
--
-- Classe: CONTRATO (bucket + policies) — aplicada pelo caminho de migrations, nunca a mao.

insert into storage.buckets (id, name, public)
values ('talkx-media', 'talkx-media', false)
on conflict (id) do update set public = false;

-- Perfil do usuario logado. `auth.uid()` vem de fora; a leitura de `profiles` e
-- SECURITY DEFINER para nao depender de policy de RLS dessa tabela na propria policy
-- do Storage (que nao tem o contexto de `public`).
create or replace function public.talkx_current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.id from public.profiles p where p.user_id = auth.uid() limit 1
$$;

revoke all on function public.talkx_current_profile_id() from public, anon;
grant execute on function public.talkx_current_profile_id() to authenticated;

-- Dono do objeto = perfil logado. `storage.foldername(name)` devolve os segmentos da
-- pasta; o primeiro e o `<profile_id>` do contrato.
drop policy if exists talkx_media_select on storage.objects;
create policy talkx_media_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'talkx-media'
    and (storage.foldername(name))[1] = public.talkx_current_profile_id()::text
  );

drop policy if exists talkx_media_insert on storage.objects;
create policy talkx_media_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'talkx-media'
    and (storage.foldername(name))[1] = public.talkx_current_profile_id()::text
  );

drop policy if exists talkx_media_update on storage.objects;
create policy talkx_media_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'talkx-media'
    and (storage.foldername(name))[1] = public.talkx_current_profile_id()::text
  )
  with check (
    bucket_id = 'talkx-media'
    and (storage.foldername(name))[1] = public.talkx_current_profile_id()::text
  );

drop policy if exists talkx_media_delete on storage.objects;
create policy talkx_media_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'talkx-media'
    and (storage.foldername(name))[1] = public.talkx_current_profile_id()::text
  );

-- A edge de envio (service role) assina a midia do bucket ao disparar a campanha:
-- service role ignora RLS, entao nao precisa de policy propria.
