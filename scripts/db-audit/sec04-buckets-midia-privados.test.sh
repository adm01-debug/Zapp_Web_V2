#!/usr/bin/env bash
# SEC-SAIDAS_DE_INFORMACAO-04 (docs/audits/SEGURANCA_SAIDAS_DE_INFORMACAO_2026-10-07.md:169).
#
# Prova, em PostgreSQL 17 descartavel, que `audio-memes`, `custom-emojis` e
# `stickers` deixaram de ser servidos SEM sessao (public = false) e que a leitura
# autorizada continua funcionando — a policy de SELECT por bucket_id nao depende
# da flag, entao o app (que assina o locator) nao perde acesso.
#
# RED   — antes da migration os tres nascem public = true: a URL e a credencial.
# GREEN — depois da migration os tres sao public = false, `avatars` e os demais
#         buckets privados nao mudam, e o usuario com sessao (policy de SELECT do
#         bucket) continua listando o objeto.
set -Eeuo pipefail
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration_file="$repo_root/supabase/migrations/20261217021000_sec04_buckets_midia_privados.sql"
postgres_image="${SEC04_BUCKETS_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-sec04-buckets-$RANDOM-$$"
test_password="sec04_buckets_test_only"
cleanup() { docker rm -f -v "$container_name" >/dev/null 2>&1 || true; }
trap cleanup EXIT
fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
psql_test() { docker exec -i "$container_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
[[ -f "$migration_file" ]] || fail 'migration do SEC-04 nao existe'
for attempt in 1 2 3; do
  docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  if ! docker run -d --name "$container_name" -e POSTGRES_PASSWORD="$test_password" "$postgres_image" >/dev/null; then
    printf 'WARN: container falhou (%s/3)\n' "$attempt" >&2; continue
  fi
  ready=false
  if bash "$repo_root/scripts/db-audit/wait-postgres-final-start.sh" "$container_name" 30; then
    ready=true
  fi
  [[ "$ready" == true ]] && break
done
[[ "$ready" == true ]] || fail 'PostgreSQL 17 descartavel nao ficou pronto'
psql_test >/dev/null <<'SQL'
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
DO $__guard__$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$; END IF; END $__guard__$;
DO $__guard__$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$; END IF; END $__guard__$;
-- storage minimo: os buckets e a tabela de objetos, com a policy de SELECT por bucket
-- (mesmo desenho da policy real: filtra bucket_id, nao a flag public).
CREATE SCHEMA storage;
CREATE TABLE storage.buckets (id text PRIMARY KEY, name text NOT NULL, public boolean NOT NULL DEFAULT false);
CREATE TABLE storage.objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id text NOT NULL REFERENCES storage.buckets(id),
  name text NOT NULL
);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage TO authenticated, anon;
GRANT SELECT ON storage.objects TO authenticated, anon;
ALTER TABLE storage.objects FORCE ROW LEVEL SECURITY;
-- estado efetivo pre-migration: os tres buckets publicos.
INSERT INTO storage.buckets(id, name, public) VALUES
  ('audio-memes', 'audio-memes', true),
  ('custom-emojis', 'custom-emojis', true),
  ('stickers', 'stickers', true),
  ('avatars', 'avatars', false),
  ('whatsapp-media', 'whatsapp-media', false);
INSERT INTO storage.objects(bucket_id, name) VALUES ('stickers', 'u1/figurinha.webp');
SQL
psql_test >/dev/null <<'SQL'
CREATE POLICY "Anyone can view stickers"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'stickers');
SQL
publico() { psql_test -Atqc "SELECT public FROM storage.buckets WHERE id = '$1'"; }
# --- red-first: a URL e a credencial antes da migration ---
for b in audio-memes custom-emojis stickers; do
  [[ "$(publico "$b")" == 't' ]] || fail "harness invalido: $b deveria nascer publico"
done
printf '[OK] red-first: antes do SEC-04 os tres buckets sao servidos sem sessao.\n'
# --- aplica a migration (e prova idempotencia) ---
psql_test < "$migration_file" >/dev/null || fail 'migration do SEC-04 nao aplicou'
psql_test < "$migration_file" >/dev/null || fail 'migration do SEC-04 nao e idempotente'
# --- os tres fecharam ---
for b in audio-memes custom-emojis stickers; do
  [[ "$(publico "$b")" == 'f' ]] || fail "SEC-04: $b continua publico"
done
# --- nenhum outro bucket foi tocado ---
[[ "$(publico avatars)" == 'f' ]] || fail 'SEC-04: avatars mudou de estado'
[[ "$(publico whatsapp-media)" == 'f' ]] || fail 'SEC-04: whatsapp-media mudou de estado'
# --- leitura autorizada continua: a policy nao depende da flag ---
lidos="$(psql_test -Atqc "BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = '60000000-0000-0000-0000-000000000001'; SELECT count(*) FROM storage.objects WHERE bucket_id = 'stickers'; COMMIT;")"
[[ "$lidos" == '1' ]] || fail 'SEC-04: usuario autenticado perdeu a leitura de stickers'
# --- anon nao le (sem public e sem sessao) ---
anonimo="$(psql_test -Atqc "BEGIN; SET LOCAL ROLE anon; SELECT count(*) FROM storage.objects WHERE bucket_id = 'stickers'; COMMIT;")"
[[ "$anonimo" == '0' ]] || fail 'SEC-04: leitura anonima de stickers ainda resolve'
printf '[OK] SEC-04: audio-memes, custom-emojis e stickers nao sao mais servidos sem sessao.\n'