#!/usr/bin/env bash
# Acesso aos arquivos de midia privada (parte MIDIA_PRIVADA do lote de regras de acesso), em
# PostgreSQL descartavel: compara o estado anterior com o novo. Quem atende o contato continua
# abrindo o que abria, inclusive o acervo antigo (pasta por tipo, recebido e enviado); arquivo de
# contato que a pessoa nao atende nao abre; midia de mensagem apagada do acervo antigo nao abre.
# O pre-estado do Supabase (schema auth, papeis, storage, RLS) e recriado a mao, como nos
# harnesses irmaos.
set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
lote="$repo_root/supabase/migrations/20261227120000_lote_regras_de_acesso.sql"
migrations_dir="$(mktemp -d)"
migration_file="midia_privada.sql"
bash "$repo_root/scripts/db-audit/parte-da-migration.sh" "$lote" MIDIA_PRIVADA > "$migrations_dir/$migration_file"
postgres_image="${STORAGE_MEDIA_ACL_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="storage-media-acl-$$"
test_password="storage_media_acl_test_only"

cleanup() { rm -rf -- "$migrations_dir"; docker rm -f -v "$container_name" >/dev/null 2>&1 || true; }
trap cleanup EXIT
fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
psql_test() { docker exec -i "$container_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }

start_postgres() {
  for attempt in 1 2 3; do
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
    if ! docker run -d --name "$container_name" -e POSTGRES_PASSWORD="$test_password" "$postgres_image" >/dev/null; then
      printf 'WARN: PostgreSQL container failed to start (attempt %s/3)\n' "$attempt" >&2
      continue
    fi
    for _ in $(seq 1 15); do
      if docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
        sleep 1
        if docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
          return 0
        fi
      fi
      sleep 1
    done
    printf 'WARN: PostgreSQL bootstrap was not stable (attempt %s/3)\n' "$attempt" >&2
    docker logs "$container_name" >&2 || true
  done
  return 1
}

start_postgres || fail 'PostgreSQL de teste nao iniciou'

# == infraestrutura que o Supabase fornece (auth, papeis, storage) ==============?
psql_test >/dev/null <<'SQL'
CREATE SCHEMA auth;
CREATE SCHEMA storage;

CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )::text
$$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $guard$; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if; end $guard$; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end $guard$; end if; end $guard$;
ALTER ROLE service_role BYPASSRLS;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;

-- storage.foldername: mesma semantica do Storage (todos os segmentos menos o nome do arquivo).
CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)]
$$;

CREATE TYPE public.app_role AS ENUM ('admin', 'supervisor', 'agent');
CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid NOT NULL, is_active boolean DEFAULT true);
CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL);
CREATE TABLE public.queues (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
CREATE TABLE public.queue_members (
  queue_id uuid NOT NULL REFERENCES public.queues(id),
  profile_id uuid NOT NULL REFERENCES public.profiles(id),
  is_active boolean DEFAULT true
);
CREATE TABLE public.contacts (
  id uuid PRIMARY KEY,
  assigned_to uuid REFERENCES public.profiles(id),
  queue_id uuid REFERENCES public.queues(id)
);
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contacts(id),
  sender text NOT NULL,
  message_type text NOT NULL,
  media_url text,
  is_deleted boolean DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin', 'supervisor'))
$$;

-- Helpers REAIS reaproveitados pela migration (definicao igual a da main).
CREATE FUNCTION public.get_profile_id_for_user(_user_id uuid) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id FROM public.profiles p WHERE p.user_id = _user_id LIMIT 1
$$;
CREATE FUNCTION public.get_visible_agent_ids(_user_id uuid) RETURNS SETOF uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.get_profile_id_for_user(_user_id)
$$;
CREATE FUNCTION public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT _user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.contacts AS contact
      WHERE contact.id = _contact_id
        AND (
          public.is_admin_or_supervisor(_user_id)
          OR contact.assigned_to IN (SELECT public.get_visible_agent_ids(_user_id))
          OR EXISTS (
            SELECT 1 FROM public.queue_members AS member
            WHERE member.queue_id = contact.queue_id
              AND member.profile_id = public.get_profile_id_for_user(_user_id)
              AND member.is_active = true
          )
        )
    )
$$;

CREATE TABLE storage.buckets (
  id text PRIMARY KEY,
  name text NOT NULL,
  public boolean DEFAULT false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
CREATE TABLE storage.objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id text NOT NULL,
  name text NOT NULL
);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated, service_role;
GRANT SELECT ON storage.objects TO anon;
GRANT SELECT ON public.contacts, public.messages, public.queue_members, public.profiles TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_contact_visible_to_user(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_visible_agent_ids(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_profile_id_for_user(uuid) TO authenticated, service_role;

-- RLS real de contacts/messages (20260413133214 + 20260909200000, resumido ao que a policy de
-- storage avalia: `authenticated` so enxerga a mensagem dos contatos visiveis para ele).
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "contacts_select_by_visibility" ON public.contacts FOR SELECT TO authenticated
  USING (public.is_contact_visible_to_user(id, auth.uid()) IS TRUE);
CREATE POLICY "messages_select_by_visibility" ON public.messages FOR SELECT TO authenticated
  USING (public.is_contact_visible_to_user(contact_id, auth.uid()) IS TRUE);

-- == pre-estado REAL (antes da migration) ======================================
-- Policies de 20261011003024 e de 20261113170400, corpo identico ao da producao.
CREATE POLICY "Users can read assigned whatsapp media" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'whatsapp-media'
  AND (
    is_admin_or_supervisor(auth.uid())
    OR (storage.foldername(name))[1] IN (
      SELECT c.id::text FROM public.contacts c
      WHERE c.assigned_to IN (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.messages m
      JOIN public.contacts c ON c.id = m.contact_id
      WHERE m.media_url IS NOT NULL
        AND (
          right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
            = '/' || objects.bucket_id || '/' || objects.name
          OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0
          OR right(m.media_url, length('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')))
            = '/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')
          OR position('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20') || '?' IN m.media_url) > 0
        )
        AND c.assigned_to IN (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid())
    )
    OR (storage.foldername(name))[1] = auth.uid()::text
  )
);

CREATE POLICY "Users can read assigned audio messages" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'audio-messages'
  AND (
    is_admin_or_supervisor(auth.uid())
    OR (storage.foldername(name))[1] IN (
      SELECT c.id::text FROM public.contacts c
      WHERE c.assigned_to IN (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.messages m
      JOIN public.contacts c ON c.id = m.contact_id
      WHERE m.media_url IS NOT NULL
        AND (
          right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
            = '/' || objects.bucket_id || '/' || objects.name
          OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0
          OR right(m.media_url, length('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')))
            = '/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20')
          OR position('/' || objects.bucket_id || '/' || replace(objects.name, ' ', '%20') || '?' IN m.media_url) > 0
        )
        AND c.assigned_to IN (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid())
    )
  )
);

CREATE POLICY "whatsapp media readable via visible message" ON storage.objects FOR SELECT TO authenticated
USING (
  objects.bucket_id = ANY (ARRAY['whatsapp-media'::text, 'audio-messages'::text])
  AND EXISTS (
    SELECT 1 FROM public.messages m
    WHERE m.media_url IS NOT NULL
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

-- Atores. UA = id de USUARIO do atendente A; PA = id de PROFILE de A (contatos usam o profile).
-- Fila F: A nao e membro ativo, B e.
INSERT INTO public.profiles (id, user_id) VALUES
  ('10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a'),
  ('10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b'),
  ('10000000-0000-0000-0000-00000000000d', '20000000-0000-0000-0000-00000000000d');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('20000000-0000-0000-0000-00000000000a', 'agent'),
  ('20000000-0000-0000-0000-00000000000b', 'agent'),
  ('20000000-0000-0000-0000-00000000000d', 'admin');
INSERT INTO public.queues (id) VALUES ('40000000-0000-0000-0000-0000000000f1');
INSERT INTO public.queue_members (queue_id, profile_id, is_active) VALUES
  ('40000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000b', true);

-- C1 = contato de A (fila sem responsavel, como no acervo real).
-- C2 = contato de B, dentro da fila F (A nao e membro; B e).
INSERT INTO public.contacts (id, assigned_to, queue_id) VALUES
  ('50000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-00000000000a', NULL),
  ('50000000-0000-0000-0000-0000000000c2', '10000000-0000-0000-0000-00000000000b', '40000000-0000-0000-0000-0000000000f1');

-- Objetos. O acervo real grava `<contact_uuid>/<arquivo>` e o legado grava `<tipo>/<arquivo>`.
-- O ultimo objeto usa o id de USUARIO de A como pasta (ramo que a E001 tira).
INSERT INTO storage.objects (bucket_id, name) VALUES
  ('whatsapp-media', '50000000-0000-0000-0000-0000000000c1/a/midia-recebida.jpeg'),
  ('whatsapp-media', '50000000-0000-0000-0000-0000000000c1/a/enviada.pdf'),
  ('whatsapp-media', 'stickers/figurinha-legada.webp'),
  ('whatsapp-media', 'image/foto-legada.jpg'),
  ('whatsapp-media', 'image/enviada-antiga.jpg'),
  ('whatsapp-media', 'image/recebida-apagada.jpg'),
  ('whatsapp-media', '50000000-0000-0000-0000-0000000000c2/a/midia-do-contato-de-b.jpeg'),
  ('whatsapp-media', '50000000-0000-0000-0000-0000000000c2/a/segredo-de-b.pdf'),
  ('whatsapp-media', '20000000-0000-0000-0000-00000000000a/audio-do-contato-c2.ogg'),
  ('audio-messages', '50000000-0000-0000-0000-0000000000c2/a/audio-de-b.ogg');

-- Mensagens. As de SAIDA (sender='agent') do atendente A apontam para o caminho canonico do
-- PROPRIO contato dele; a de B tambem aponta para o proprio caminho de B. (estado anterior
-- montado para a comparacao.)
INSERT INTO public.messages (contact_id, sender, message_type, media_url) VALUES
  ('50000000-0000-0000-0000-0000000000c1', 'contact', 'image',
   'https://teste.supabase.co/storage/v1/object/public/whatsapp-media/50000000-0000-0000-0000-0000000000c1/a/midia-recebida.jpeg'),
  ('50000000-0000-0000-0000-0000000000c1', 'agent', 'document',
   'https://teste.supabase.co/storage/v1/object/public/whatsapp-media/50000000-0000-0000-0000-0000000000c1/a/enviada.pdf'),
  ('50000000-0000-0000-0000-0000000000c1', 'contact', 'sticker',
   'https://teste.supabase.co/storage/v1/object/public/whatsapp-media/stickers/figurinha-legada.webp'),
  ('50000000-0000-0000-0000-0000000000c1', 'contact', 'image',
   'https://teste.supabase.co/storage/v1/object/public/whatsapp-media/image/foto-legada.jpg'),
  ('50000000-0000-0000-0000-0000000000c2', 'contact', 'image',
   'https://teste.supabase.co/storage/v1/object/public/whatsapp-media/50000000-0000-0000-0000-0000000000c2/a/midia-do-contato-de-b.jpeg'),
  -- Mensagens de saida cujo arquivo e de outro contato.
  ('50000000-0000-0000-0000-0000000000c1', 'agent', 'text',
   'https://teste.supabase.co/storage/v1/object/public/whatsapp-media/50000000-0000-0000-0000-0000000000c2/a/segredo-de-b.pdf'),
  ('50000000-0000-0000-0000-0000000000c1', 'agent', 'audio',
   'https://teste.supabase.co/storage/v1/object/public/audio-messages/50000000-0000-0000-0000-0000000000c2/a/audio-de-b.ogg');
INSERT INTO public.messages (contact_id, sender, message_type, media_url, is_deleted, created_at) VALUES
  ('50000000-0000-0000-0000-0000000000c1', 'agent', 'image',
   'https://teste.supabase.co/storage/v1/object/public/whatsapp-media/image/enviada-antiga.jpg', false, '2026-09-10'),
  ('50000000-0000-0000-0000-0000000000c1', 'contact', 'image',
   'https://teste.supabase.co/storage/v1/object/public/whatsapp-media/image/recebida-apagada.jpg', true, '2026-09-10');
SQL

user_a="SET ROLE authenticated; SET request.jwt.claim.role='authenticated'; SET request.jwt.claim.sub='20000000-0000-0000-0000-00000000000a';"
user_b="SET ROLE authenticated; SET request.jwt.claim.role='authenticated'; SET request.jwt.claim.sub='20000000-0000-0000-0000-00000000000b';"
user_d="SET ROLE authenticated; SET request.jwt.claim.role='authenticated'; SET request.jwt.claim.sub='20000000-0000-0000-0000-00000000000d';"
anon_session="SET ROLE anon; SET request.jwt.claim.role='anon';"

visible() { psql_test -Atqc "$1 SELECT count(*) FROM storage.objects WHERE name='$2';"; }

# == RED: estado anterior (a prova perde o sentido se estes ja derem 0) ======
[[ "$(visible "$user_a" '50000000-0000-0000-0000-0000000000c2/a/segredo-de-b.pdf')" == '1' ]] \
  || fail 'RED: A ja nao lia o arquivo de B de contato que nao atende'
[[ "$(visible "$user_a" '20000000-0000-0000-0000-00000000000a/audio-do-contato-c2.ogg')" == '1' ]] \
  || fail 'RED: A ja nao lia o objeto cuja pasta e o id de USUARIO dele'
[[ "$(visible "$user_a" '50000000-0000-0000-0000-0000000000c2/a/audio-de-b.ogg')" == '1' ]] \
  || fail 'RED: A ja nao lia o audio de B pela pasta `audio` = message_type'
# Baseline que TEM de sobreviver a migration.
[[ "$(visible "$user_a" '50000000-0000-0000-0000-0000000000c1/a/midia-recebida.jpeg')" == '1' ]] \
  || fail 'RED: A nao lia a midia recebida do proprio contato antes da migration'
[[ "$(visible "$user_a" 'stickers/figurinha-legada.webp')" == '1' ]] \
  || fail 'RED: A nao lia o acervo legado de stickers antes da migration'
[[ "$(visible "$user_a" 'image/enviada-antiga.jpg')" == '1' ]] \
  || fail 'RED: A nao lia a midia enviada do acervo antigo antes da migration'
[[ "$(visible "$user_a" 'image/recebida-apagada.jpg')" == '1' ]] \
  || fail 'RED: a midia de mensagem apagada ja nao abria antes da migration'

# == GREEN: aplica a migration de verdade (ON_ERROR_STOP=1) ====================?
[[ -f "$migrations_dir/$migration_file" ]] || fail "migration ausente: $migration_file"
printf '  - aplicando %s\n' "$migration_file" >&2
psql_test < "$migrations_dir/$migration_file" >/dev/null

# == GREEN 1: acesso so pelo contato dono ========================================
[[ "$(visible "$user_a" '50000000-0000-0000-0000-0000000000c2/a/segredo-de-b.pdf')" == '0' ]] \
  || fail 'A continua lendo o arquivo de B de contato que nao atende'
[[ "$(visible "$user_a" '20000000-0000-0000-0000-00000000000a/audio-do-contato-c2.ogg')" == '0' ]] \
  || fail 'A continua lendo o objeto cuja pasta e o id de USUARIO dele'
[[ "$(visible "$user_a" '50000000-0000-0000-0000-0000000000c2/a/audio-de-b.ogg')" == '0' ]] \
  || fail 'A continua lendo o audio de B pela pasta `audio` = message_type'
[[ "$(visible "$user_a" '50000000-0000-0000-0000-0000000000c2/a/midia-do-contato-de-b.jpeg')" == '0' ]] \
  || fail 'A le a midia recebida de um contato que nao e dele'

# == GREEN 2: ninguem perde o que ja lia ========================================
for path in \
  '50000000-0000-0000-0000-0000000000c1/a/midia-recebida.jpeg' \
  '50000000-0000-0000-0000-0000000000c1/a/enviada.pdf' \
  'stickers/figurinha-legada.webp' \
  'image/foto-legada.jpg' \
  'image/enviada-antiga.jpg' ; do
  [[ "$(visible "$user_a" "$path")" == '1' ]] || fail "A perdeu acesso ao proprio acervo: $path"
done
[[ "$(visible "$user_b" '50000000-0000-0000-0000-0000000000c2/a/midia-do-contato-de-b.jpeg')" == '1' ]] \
  || fail 'B perdeu acesso a midia do contato dele (ramo de membro da fila)'
[[ "$(visible "$user_b" '50000000-0000-0000-0000-0000000000c2/a/audio-de-b.ogg')" == '1' ]] \
  || fail 'B perdeu acesso ao audio do contato dele'
[[ "$(visible "$user_b" '50000000-0000-0000-0000-0000000000c1/a/enviada.pdf')" == '0' ]] \
  || fail 'B passou a ler o arquivo do contato de A'

[[ "$(visible "$user_a" 'image/recebida-apagada.jpg')" == '0' ]] \
  || fail 'midia de mensagem apagada do acervo antigo continua abrindo'
[[ "$(visible "$user_b" 'image/enviada-antiga.jpg')" == '0' ]] \
  || fail 'B passou a ler o acervo antigo do contato de A'

# == GREEN 3: admin continua vendo tudo; anon nada ==============================
[[ "$(visible "$user_d" '50000000-0000-0000-0000-0000000000c2/a/segredo-de-b.pdf')" == '1' ]] \
  || fail 'admin perdeu acesso ao arquivo do contato'
[[ "$(visible "$anon_session" '50000000-0000-0000-0000-0000000000c1/a/midia-recebida.jpeg')" == '0' ]] \
  || fail 'anon passou a ler midia privada'

# == GREEN 4: formato do locator ================================================
[[ "$(psql_test -Atqc "SELECT public.is_canonical_outbound_media_locator('50000000-0000-0000-0000-0000000000c1/a/enviada.pdf');")" == 't' ]] \
  || fail 'locator canonico real recusado'
for bad in \
  '50000000-0000-0000-0000-0000000000c1/a/enviada.pdf?x=/whatsapp-media/outro/arquivo.pdf' \
  '50000000-0000-0000-0000-0000000000c1/../outro/arquivo.pdf' \
  '50000000-0000-0000-0000-0000000000c1/%2e%2e/outro.pdf' \
  '50000000-0000-0000-0000-0000000000c1/a%2Fb.pdf' \
  'stickers/figurinha.webp' \
  '50000000-0000-0000-0000-0000000000c1' ; do
  [[ "$(psql_test -Atqc "SELECT public.is_canonical_outbound_media_locator('$bad');")" == 'f' ]] \
    || fail "locator aceitou caminho nao canonico: $bad"
done

# == GREEN 5: replay idempotente (DROP + CREATE das policies) ====================
psql_test < "$migrations_dir/$migration_file" >/dev/null || fail 'a migration nao e reaplicavel'
[[ "$(visible "$user_a" '50000000-0000-0000-0000-0000000000c2/a/segredo-de-b.pdf')" == '0' ]] \
  || fail 'a regra anterior voltou no replay'

printf 'OK: storage media ACL\n'
