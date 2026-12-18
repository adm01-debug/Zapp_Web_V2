#!/usr/bin/env bash
# V06 do docs/talkx/PLANO_TALKX_V3_100_ETAPAS_2026-09-29.md.
#
# Prova, em PostgreSQL 17 descartavel, que talkx_settings passou a ter policy de
# UPDATE e que ela respeita o papel: admin/supervisor persiste, agente NAO.
#
# O primeiro bloco e o red-first: antes da V06 a tabela tinha SO SELECT, entao o
# UPDATE era silenciosamente ignorado (0 linhas) — exatamente o bug do save do
# useTalkXSettings.ts:37-38. Se o harness nao reproduzir o bug ANTES da migration,
# ele nao estaria provando nada.
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration_file="$repo_root/supabase/migrations/20260930112833_talkx_settings_policies_replay_safe.sql"
postgres_image="${TALKX_SETTINGS_RLS_TEST_POSTGRES_IMAGE:-${POSTGRES_TEST_IMAGE:-postgres:17-alpine}}"
container_name="zapp-talkx-settings-rls-$RANDOM-$$"
test_password="talkx_settings_rls_test_only"
admin_uid='30000000-0000-0000-0000-000000000001'
agent_uid='30000000-0000-0000-0000-000000000002'

cleanup() {
  if [[ "$container_name" =~ ^zapp-talkx-settings-rls-[0-9]+-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT
fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
psql_test() { docker exec -i "$container_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }

[[ -f "$migration_file" ]] || fail 'migration da V06 nao existe'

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
CREATE SCHEMA IF NOT EXISTS auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
DO $zap$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END $zap$;
-- X014: a migration de role gates revoga o acesso de anon a talkx_settings.
DO $zap$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $zap$;
CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid UNIQUE, role text NOT NULL);
CREATE FUNCTION public.is_admin_or_supervisor(p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user AND role IN ('admin','supervisor'))
$$;

-- X014: objetos que a migration de role gates cria/ajusta (a tabela de campanha é
-- mínima: o teste de settings não executa as RPCs nem o gatilho).
CREATE TABLE public.talkx_campaigns (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_by uuid, status text NOT NULL DEFAULT 'draft');
CREATE TABLE public.talkx_blacklist (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
CREATE TABLE public.talkx_links (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id uuid);
CREATE TABLE public.talkx_link_clicks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), link_id uuid);

-- estado efetivo pre-V06: tabela criada, RLS ligada, GRANT, e SO a policy de SELECT.
-- X014 (d): anon tinha acesso (espelha 20260930410000:31).
CREATE TABLE public.talkx_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.talkx_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.talkx_settings FROM PUBLIC;
GRANT ALL ON public.talkx_settings TO anon, authenticated;
CREATE POLICY "authenticated_read_talkx_settings"
  ON public.talkx_settings FOR SELECT TO authenticated USING (true);

INSERT INTO public.profiles(id, user_id, role) VALUES
  ('30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'admin'),
  ('30000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002', 'agent');
INSERT INTO public.talkx_settings(key, value) VALUES ('send_window', '{"start":"08:00"}'::jsonb);
SQL

valor() {
  psql_test -Atqc "SELECT value->>'start' FROM public.talkx_settings WHERE key = 'send_window'"
}

update_como() { # $1 = uid, $2 = novo valor
  psql_test -q <<SQL >/dev/null
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '$1';
UPDATE public.talkx_settings SET value = '{"start":"$2"}'::jsonb, updated_at = now() WHERE key = 'send_window';
COMMIT;
SQL
}

# --- red-first: sem a policy de UPDATE, nada persiste (o bug V06) ---
update_como "$admin_uid" '09:00'
[[ "$(valor)" == '08:00' ]] \
  || fail 'harness invalido: o update nao deveria persistir antes da V06'
printf '[OK] red-first: antes da V06 o update e descartado silenciosamente (bug reproduzido).\n'

# --- aplica a V06 (e prova idempotencia: duas vezes) ---
psql_test < "$migration_file" >/dev/null || fail 'V06 nao aplicou'
psql_test < "$migration_file" >/dev/null || fail 'V06 nao e idempotente (segunda aplicacao falhou)'

# --- X014 (d): antes da migration, anon tinha acesso a talkx_settings ---
[[ "$(psql_test -Atqc "SELECT has_table_privilege('anon','public.talkx_settings','SELECT')")" == 't' ]] \
  || fail 'harness invalido: anon deveria ter SELECT em talkx_settings antes da X014'

role_gates_migration="$repo_root/supabase/migrations/20261002381230_talkx_role_gates.sql"
[[ -f "$role_gates_migration" ]] || fail 'migration da X014 nao existe'
psql_test < "$role_gates_migration" >/dev/null || fail 'X014 nao aplicou'
psql_test < "$role_gates_migration" >/dev/null || fail 'X014 nao e replayavel (segunda aplicacao falhou)'

[[ "$(psql_test -Atqc "SELECT has_table_privilege('anon','public.talkx_settings','SELECT')")" == 'f' ]] \
  || fail 'X014: anon ainda le talkx_settings'
[[ "$(psql_test -Atqc "SELECT has_table_privilege('authenticated','public.talkx_settings','SELECT')")" == 't' ]] \
  || fail 'X014: authenticated perdeu a leitura de talkx_settings'

# --- admin/supervisor persiste ---
update_como "$admin_uid" '09:00'
[[ "$(valor)" == '09:00' ]] || fail 'admin nao persistiu apos a V06 (o save continua quebrado)'

# --- agente NAO persiste ---
update_como "$agent_uid" '07:00'
[[ "$(valor)" == '09:00' ]] || fail 'agente conseguiu escrever em talkx_settings'

# --- leitura segue disponivel para authenticated ---
leitura="$(psql_test -q <<SQL
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '$agent_uid';
SELECT value->>'start' FROM public.talkx_settings WHERE key = 'send_window';
COMMIT;
SQL
)"
printf '%s' "$leitura" | grep -q '09:00' || fail 'agente perdeu a leitura de talkx_settings'

printf '[OK] V06: talkx_settings tem leitura para authenticated e UPDATE so para admin/supervisor.\n'
