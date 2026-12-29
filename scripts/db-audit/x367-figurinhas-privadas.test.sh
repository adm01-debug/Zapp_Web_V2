#!/usr/bin/env bash
# X367 — prova, em PostgreSQL descartável, a migration
# 20261226120000_x367_storage_figurinhas_privadas.sql:
#
#   RED   — antes da migration: `public.stickers` lê/edita/apaga a figurinha PESSOAL de outro
#           usuário (SELECT/UPDATE/DELETE com `USING (true)`) e o bucket `stickers` /
#           `custom-emojis` lista a pasta de qualquer usuário para qualquer autenticado;
#   GREEN — depois da migration:
#             * B não vê a figurinha pessoal de A, mas vê a compartilhada;
#             * B não edita nem apaga a linha de A (0 linhas afetadas);
#             * A edita e apaga a própria figurinha;
#             * admin continua moderando as compartilhadas;
#             * no Storage, B não lista a pasta de A, mas lista a própria; admin lista tudo.
#
# O pre-estado (schema auth, papeis, storage) é recriado à mão, como nos harnesses irmãos.
set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
migrations_dir="$repo_root/supabase/migrations"
migration_file="20261226120000_x367_storage_figurinhas_privadas.sql"
postgres_image="${X367_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="x367-storage-$$"
test_password="x367_test_only"

cleanup() { docker rm -f -v "$container_name" >/dev/null 2>&1 || true; }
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

CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)]
$$;

CREATE TYPE public.app_role AS ENUM ('admin', 'supervisor', 'agent');
CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid NOT NULL);
CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL);
GRANT SELECT ON public.profiles TO authenticated;

CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin', 'supervisor'))
$$;
CREATE FUNCTION public.current_profile_id() RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1
$$;
REVOKE EXECUTE ON FUNCTION public.current_profile_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_profile_id() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) TO authenticated;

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
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;

-- Tabela `stickers` com a estrutura vigente (owner_id de 20260409003146).
CREATE TABLE public.stickers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  image_url text NOT NULL,
  category text DEFAULT 'geral',
  uploaded_by text,
  is_favorite boolean DEFAULT false,
  use_count integer DEFAULT 0,
  owner_id uuid,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE public.stickers ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stickers TO authenticated;

-- ── pre-estado REAL: policies de 20260317234558 e 20260511233306 ─────────────
CREATE POLICY "Authenticated users can view stickers" ON public.stickers FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert stickers" ON public.stickers FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update stickers" ON public.stickers FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated users can delete stickers" ON public.stickers FOR DELETE TO authenticated USING (true);

CREATE POLICY "Anyone can view stickers" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'stickers');
CREATE POLICY "Public read for custom emojis" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'custom-emojis');
CREATE POLICY "Auth upload stickers owned" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'stickers' AND (is_admin_or_supervisor(auth.uid()) OR (storage.foldername(name))[1] = auth.uid()::text));

-- Atores: A e B agentes, D admin. profiles.id <> profiles.user_id de propósito.
INSERT INTO public.profiles (id, user_id) VALUES
  ('10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a'),
  ('10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b'),
  ('10000000-0000-0000-0000-00000000000d', '20000000-0000-0000-0000-00000000000d');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('20000000-0000-0000-0000-00000000000a', 'agent'),
  ('20000000-0000-0000-0000-00000000000b', 'agent'),
  ('20000000-0000-0000-0000-00000000000d', 'admin');

INSERT INTO public.stickers (id, name, image_url, owner_id, category) VALUES
  ('40000000-0000-0000-0000-000000000001', 'pessoal do A', 'https://x/stickers/20000000-0000-0000-0000-00000000000a/a.webp', '10000000-0000-0000-0000-00000000000a', 'pessoal'),
  ('40000000-0000-0000-0000-000000000002', 'compartilhada', 'https://x/stickers/shared/b.webp', NULL, 'geral');

INSERT INTO storage.objects (bucket_id, name) VALUES
  ('stickers', '20000000-0000-0000-0000-00000000000a/a.webp'),
  ('stickers', '20000000-0000-0000-0000-00000000000b/b.webp'),
  ('custom-emojis', '20000000-0000-0000-0000-00000000000a/emoji.png');
SQL

user_a="SET ROLE authenticated; SET request.jwt.claim.role='authenticated'; SET request.jwt.claim.sub='20000000-0000-0000-0000-00000000000a';"
user_b="SET ROLE authenticated; SET request.jwt.claim.role='authenticated'; SET request.jwt.claim.sub='20000000-0000-0000-0000-00000000000b';"
user_d="SET ROLE authenticated; SET request.jwt.claim.role='authenticated'; SET request.jwt.claim.sub='20000000-0000-0000-0000-00000000000d';"

# ── RED ───────────────────────────────────────────────────────────────────────
[[ "$(psql_test -Atqc "$user_b SELECT count(*) FROM public.stickers WHERE owner_id='10000000-0000-0000-0000-00000000000a';")" == '1' ]] \
  || fail 'RED: B já não lia a figurinha pessoal de A (a prova perdeu o sentido)'
[[ "$(psql_test -Atqc "$user_b SELECT count(*) FROM storage.objects WHERE bucket_id='stickers';")" == '2' ]] \
  || fail 'RED: B já não listava as duas pastas do bucket stickers'

# ── GREEN ─────────────────────────────────────────────────────────────────────
[[ -f "$migrations_dir/$migration_file" ]] || fail "migration ausente: $migration_file"
printf '  · aplicando %s\n' "$migration_file" >&2
psql_test < "$migrations_dir/$migration_file" >/dev/null

# 1. B não vê a pessoal de A, mas vê a compartilhada.
[[ "$(psql_test -Atqc "$user_b SELECT count(*) FROM public.stickers WHERE owner_id='10000000-0000-0000-0000-00000000000a';")" == '0' ]] \
  || fail 'B continua vendo a figurinha pessoal de A'
[[ "$(psql_test -Atqc "$user_b SELECT count(*) FROM public.stickers WHERE owner_id IS NULL;")" == '1' ]] \
  || fail 'B deixou de ver a figurinha compartilhada'
# 2. A vê a própria e a compartilhada.
[[ "$(psql_test -Atqc "$user_a SELECT count(*) FROM public.stickers;")" == '2' ]] \
  || fail "A deveria ver 2 figurinhas: $(psql_test -Atqc "$user_a SELECT count(*) FROM public.stickers;")"

# 3. B não edita nem apaga a de A (0 linhas afetadas, sem erro).
[[ "$(psql_test -Atqc "$user_b UPDATE public.stickers SET name='invadida' WHERE id='40000000-0000-0000-0000-000000000001' RETURNING 1;" | wc -l)" == '0' ]] \
  || fail 'B editou a figurinha pessoal de A'
[[ "$(psql_test -Atqc "$user_b DELETE FROM public.stickers WHERE id='40000000-0000-0000-0000-000000000001' RETURNING 1;" | wc -l)" == '0' ]] \
  || fail 'B apagou a figurinha pessoal de A'
[[ "$(psql_test -Atqc "SELECT count(*) FROM public.stickers WHERE id='40000000-0000-0000-0000-000000000001';")" == '1' ]] \
  || fail 'a figurinha pessoal de A desapareceu'

# 4. A edita e apaga a própria.
[[ "$(psql_test -Atqc "$user_a UPDATE public.stickers SET name='minha' WHERE id='40000000-0000-0000-0000-000000000001' RETURNING 1;" | wc -l)" == '1' ]] \
  || fail 'A não conseguiu editar a própria figurinha'
[[ "$(psql_test -Atqc "$user_a DELETE FROM public.stickers WHERE id='40000000-0000-0000-0000-000000000001' RETURNING 1;" | wc -l)" == '1' ]] \
  || fail 'A não conseguiu apagar a própria figurinha'

# 5. Admin modera a compartilhada.
[[ "$(psql_test -Atqc "$user_d UPDATE public.stickers SET name='revisada' WHERE id='40000000-0000-0000-0000-000000000002' RETURNING 1;" | wc -l)" == '1' ]] \
  || fail 'admin perdeu a moderação da figurinha compartilhada'

# 6. Storage: cada um lista só a própria pasta; admin lista tudo.
[[ "$(psql_test -Atqc "$user_b SELECT count(*) FROM storage.objects WHERE bucket_id='stickers';")" == '1' ]] \
  || fail "B deveria listar só a própria pasta: $(psql_test -Atqc "$user_b SELECT count(*) FROM storage.objects WHERE bucket_id='stickers';")"
[[ "$(psql_test -Atqc "$user_b SELECT count(*) FROM storage.objects WHERE name='20000000-0000-0000-0000-00000000000a/a.webp';")" == '0' ]] \
  || fail 'B continua listando o objeto de A'
[[ "$(psql_test -Atqc "$user_b SELECT count(*) FROM storage.objects WHERE bucket_id='custom-emojis';")" == '0' ]] \
  || fail 'B lista o emoji de A'
[[ "$(psql_test -Atqc "$user_a SELECT count(*) FROM storage.objects WHERE bucket_id='custom-emojis';")" == '1' ]] \
  || fail 'A perdeu o próprio emoji'
[[ "$(psql_test -Atqc "$user_d SELECT count(*) FROM storage.objects WHERE bucket_id='stickers';")" == '2' ]] \
  || fail 'admin deveria listar as 2 pastas'

# 7. Upload continua funcionando na própria pasta e é negado na pasta alheia.
[[ "$(psql_test -Atqc "$user_b INSERT INTO storage.objects (bucket_id, name) VALUES ('stickers','20000000-0000-0000-0000-00000000000b/novo.png') RETURNING 1;" | wc -l)" == '1' ]] \
  || fail 'B não conseguiu gravar na própria pasta'
psql_test -Atqc "$user_b INSERT INTO storage.objects (bucket_id, name) VALUES ('stickers','20000000-0000-0000-0000-00000000000a/clonado.png') RETURNING 1;" >/dev/null 2>&1 || true
[[ "$(psql_test -Atqc "SELECT count(*) FROM storage.objects WHERE name='20000000-0000-0000-0000-00000000000a/clonado.png';")" == '0' ]] \
  || fail 'B gravou objeto na pasta de A'

printf '[OK] X367: figurinha pessoal lida/editada/apagada só pelo dono (admin modera a\n' >&2
printf '     compartilhada) e os buckets stickers/custom-emojis listam apenas a pasta do\n' >&2
printf '     próprio usuário; upload na própria pasta segue funcionando.\n' >&2
