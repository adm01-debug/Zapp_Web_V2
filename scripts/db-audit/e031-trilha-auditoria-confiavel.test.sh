#!/usr/bin/env bash
#
# E031 - trilha de auditoria confiavel e completa: prova, em PostgreSQL 17 descartavel, o
# contrato da migration 20261223190000_x364_trilha_auditoria_confiavel.sql.
#
# Cenarios que o teste obriga a valer (papeis reais: authenticated + claim `sub`):
#   1. acao fora da allowlist NAO grava (o cliente nao forja prova de auditoria);
#   2. acao da lista grava, com ator = auth.uid();
#   3. details acima de 4 KB e cortado (nunca entra inteiro);
#   4. teto de 60/min por usuario+acao, com retorno neutro (sem erro e sem linha extra);
#   5. `login` grava 1x por dia;
#   6. cada uma das 8 tabelas administrativas gera 1 linha na trilha;
#   7. a linha traz SO OS NOMES dos campos (nem token, nem telefone, nem e-mail);
#   8. `profiles` audita so os campos de acesso (nome/avatar nao entram);
#   9. sem JWT o ator fica nulo e actor_kind diz a origem.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
mig="$repo_root/supabase/migrations/20261223190000_x364_trilha_auditoria_confiavel.sql"
postgres_image="${E031_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-e031-trilha-test-$$"
passed=0

admin_user="11111111-1111-1111-1111-111111111111"
agent_user="22222222-2222-2222-2222-222222222222"

cleanup() {
  if [[ "$container_name" =~ ^zapp-e031-trilha-test-[0-9]+$ ]]; then
    docker rm -f "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
ok() { passed=$((passed + 1)); printf '[ok] %s\n' "$1"; }

psql_script() { docker exec -i "$container_name" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres; }
psql_query() { docker exec "$container_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"; }

as_user() {
  local sub="$1" sql="$2"
  docker exec -i "$container_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres <<SQL
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '$sub';
$sql
COMMIT;
SQL
}

assert_eq() {
  local label="$1" expected="$2" actual="$3"
  if [[ "$expected" != "$actual" ]]; then
    fail "$label: esperado [$expected], veio [$actual]"
  fi
  ok "$label"
}

# --- 0. banco descartavel ----------------------------------------------------------------
docker run -d --name "$container_name" -e POSTGRES_PASSWORD=postgres "$postgres_image" >/dev/null
for _ in $(seq 1 60); do
  if docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1 || fail "Postgres descartavel nao subiu"

psql_script >/dev/null <<'SQL'
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  details jsonb DEFAULT '{}'::jsonb,
  user_agent text,
  ip_address text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Block direct audit log inserts" ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (false);

-- Formas minimas das 8 tabelas vigiadas (só as colunas que o gatilho le).
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY, is_active boolean, access_level text, max_chats integer,
  can_download boolean, full_name text, avatar_url text,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles all" ON public.profiles FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.agent_visibility_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), agent_id uuid, target_user_id uuid,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE public.agent_visibility_grants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "grants all" ON public.agent_visibility_grants FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.global_settings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), key text, value text);
ALTER TABLE public.global_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "gs all" ON public.global_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.ip_whitelist (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ip_address text, description text);
ALTER TABLE public.ip_whitelist ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ipw all" ON public.ip_whitelist FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.blocked_ips (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ip_address text, reason text);
ALTER TABLE public.blocked_ips ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bi all" ON public.blocked_ips FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.blocked_countries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), country_code text);
ALTER TABLE public.blocked_countries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bc all" ON public.blocked_countries FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.geo_blocking_settings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), enabled boolean);
ALTER TABLE public.geo_blocking_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "gbs all" ON public.geo_blocking_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.rate_limit_configs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), endpoint text, max_requests integer);
ALTER TABLE public.rate_limit_configs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rlc all" ON public.rate_limit_configs FOR ALL TO authenticated USING (true) WITH CHECK (true);

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
SQL

# --- 1. a migration em teste --------------------------------------------------------------
psql_script >/dev/null < "$mig"

# --- 2. acao fora da allowlist nao grava --------------------------------------------------
as_user "$agent_user" "SELECT public.log_audit_event('acao_forjada_pelo_cliente');" >/dev/null
assert_eq "acao fora da allowlist nao entra na trilha" "0" \
  "$(psql_query "SELECT count(*) FROM public.audit_logs WHERE action = 'acao_forjada_pelo_cliente';")"

# --- 3. acao da lista grava com ator ------------------------------------------------------
as_user "$agent_user" "SELECT public.log_audit_event('login', 'user', '$agent_user');" >/dev/null
assert_eq "acao da allowlist grava" "1" \
  "$(psql_query "SELECT count(*) FROM public.audit_logs WHERE action = 'login' AND user_id = '$agent_user';")"

# --- 4. details cortado em 4 KB -----------------------------------------------------------
as_user "$agent_user" "SELECT public.log_audit_event('client_error', 'app', null, jsonb_build_object('dump', repeat('x', 9000)));" >/dev/null
assert_eq "details acima de 4 KB e cortado" "t" \
  "$(psql_query "SELECT (details ? 'truncated') FROM public.audit_logs WHERE action = 'client_error' ORDER BY created_at DESC LIMIT 1;")"
if psql_query "SELECT details::text FROM public.audit_logs WHERE action = 'client_error'" | grep -q 'xxxxxxxxxx'; then
  fail "o dump inteiro entrou na trilha"
fi
ok "o dump nao entra inteiro"

# --- 5. teto de 60/min com retorno neutro -------------------------------------------------
as_user "$agent_user" "SELECT public.log_audit_event('logout');" >/dev/null || fail "a chamada acima do teto nao pode estourar"
for _ in $(seq 1 65); do
  as_user "$agent_user" "SELECT public.log_audit_event('logout');" >/dev/null
done
gravados="$(psql_query "SELECT count(*) FROM public.audit_logs WHERE action = 'logout' AND user_id = '$agent_user';")"
assert_eq "teto de 60/min respeitado" "60" "$gravados"

# --- 6. login 1x por dia -----------------------------------------------------------------
as_user "$agent_user" "SELECT public.log_audit_event('login');" >/dev/null
assert_eq "segundo login do dia nao grava" "1" \
  "$(psql_query "SELECT count(*) FROM public.audit_logs WHERE action = 'login' AND user_id = '$agent_user';")"

# --- 7. cada uma das 8 tabelas gera trilha ------------------------------------------------
as_user "$admin_user" "INSERT INTO public.ip_whitelist (ip_address, description) VALUES ('203.0.113.10', 'escritorio');" >/dev/null
as_user "$admin_user" "INSERT INTO public.blocked_ips (ip_address, reason) VALUES ('198.51.100.7', 'abuso');" >/dev/null
as_user "$admin_user" "INSERT INTO public.blocked_countries (country_code) VALUES ('XX');" >/dev/null
as_user "$admin_user" "INSERT INTO public.geo_blocking_settings (enabled) VALUES (true);" >/dev/null
as_user "$admin_user" "INSERT INTO public.rate_limit_configs (endpoint, max_requests) VALUES ('/catalogo', 30);" >/dev/null
as_user "$admin_user" "INSERT INTO public.global_settings (key, value) VALUES ('api_token', 'segredo-super-secreto');" >/dev/null
as_user "$admin_user" "INSERT INTO public.agent_visibility_grants (agent_id, target_user_id) VALUES (gen_random_uuid(), gen_random_uuid());" >/dev/null
as_user "$admin_user" "INSERT INTO public.profiles (id, is_active, access_level) VALUES (gen_random_uuid(), true, 'agent');" >/dev/null
as_user "$admin_user" "UPDATE public.profiles SET access_level = 'supervisor' WHERE access_level = 'agent';" >/dev/null

for t in ip_whitelist blocked_ips blocked_countries geo_blocking_settings rate_limit_configs global_settings agent_visibility_grants profiles; do
  n="$(psql_query "SELECT count(*) FROM public.audit_logs WHERE entity_type = '$t';")"
  if [[ "$n" =~ ^[0-9]+$ ]] && (( n >= 1 )); then ok "trilha de $t ($n)"; else fail "nenhuma trilha de $t"; fi
done

# --- 8. sem valor sensivel ----------------------------------------------------------------
if psql_query "SELECT details::text FROM public.audit_logs" | grep -q 'segredo-super-secreto'; then
  fail "o VALOR da configuracao vazou para a trilha"
fi
ok "valor de global_settings nao vaza"
if psql_query "SELECT details::text FROM public.audit_logs" | grep -qE '203\.0\.113\.10|198\.51\.100\.7'; then
  fail "valor de IP vazou para a trilha"
fi
ok "valor de IP nao vaza"
assert_eq "a alteracao de config guarda so o NOME do campo" "t" \
  "$(psql_query "SELECT (details -> 'changed_fields') ? 'access_level' FROM public.audit_logs WHERE entity_type = 'profiles' AND action = 'profiles_update' LIMIT 1;")"

# --- 9. profiles: campo fora dos de acesso nao entra --------------------------------------
as_user "$admin_user" "UPDATE public.profiles SET full_name = 'Fulano Alterado';" >/dev/null
assert_eq "UPDATE so de nome nao gera trilha" "1" \
  "$(psql_query "SELECT count(*) FROM public.audit_logs WHERE entity_type = 'profiles' AND action = 'profiles_update';")"

# --- 10. sem JWT: ator nulo e origem declarada -------------------------------------------
psql_script >/dev/null <<'SQL'
INSERT INTO public.blocked_countries (country_code) VALUES ('YY');
SQL
assert_eq "escrita sem JWT marca a origem" "service_role_or_direct_sql" \
  "$(psql_query "SELECT details ->> 'actor_kind' FROM public.audit_logs WHERE entity_type = 'blocked_countries' AND details ->> 'operation' = 'insert' ORDER BY created_at DESC LIMIT 1;")"

printf '\n[E031] %s verificacoes passaram\n' "$passed"