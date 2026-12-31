#!/usr/bin/env bash
# PLPG-04: get_identity_matrix() falhava SEMPRE com 42804, porque auth.users.email e
# varchar(255) e a coluna de retorno e text (aba Identidades da administracao).
#
# BLOCO A (antes): corpo da 20260904320000 -> admin recebe 42804.
# BLOCO B (depois): admin/supervisor recebem as linhas; agente e anon seguem barrados;
#   dono, ACL, SECURITY DEFINER e search_path nao mudam; reaplicar e inofensivo.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
before="$repo_root/supabase/migrations/20260904320000_fix_critical_security_functions.sql"
migration="$repo_root/supabase/migrations/20261226141200_get_identity_matrix_email_text.sql"
postgres_image="${IDENTITY_MATRIX_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-identity-matrix-test-$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-identity-matrix-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }

psql_sql() { docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"; }
psql_file() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"; }

# Executa $2 como o papel $1, com o sub do JWT = $3.
as_sql() {
  printf "SET ROLE %s; SELECT set_config('request.jwt.claim.sub','%s',false); %s" "$1" "$3" "$2"
}

expect_error() {
  local label="$1" needle="$2" sql="$3" output status
  set +e
  output="$(docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c '\set VERBOSITY verbose' -c "$sql" 2>&1)"; status=$?
  set -e
  (( status == 0 )) && { printf '%s\n' "$output" >&2; fail "$label: deveria falhar, mas passou"; }
  [[ "$output" == *"$needle"* ]] || { printf '%s\n' "$output" >&2; fail "$label: esperava '$needle' no erro"; }
  printf '[PASS] %s\n' "$label"
}
expect_value() {
  local label="$1" expected="$2" sql="$3" actual
  actual="$(psql_sql "$sql" | tail -n1)"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  printf '[PASS] %s\n' "$label"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null

ready_checks=0
for _ in $(seq 1 90); do
  if psql_sql 'SELECT 1' >/dev/null 2>&1; then
    ready_checks=$((ready_checks + 1)); (( ready_checks >= 2 )) && break
  else ready_checks=0; fi
  sleep 1
done
(( ready_checks >= 2 )) || fail 'PostgreSQL descartavel nao ficou pronto'

ADMIN='11111111-1111-1111-1111-111111111111'
SUPERVISOR='22222222-2222-2222-2222-222222222222'
AGENT='33333333-3333-3333-3333-333333333333'

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"; cleanup' EXIT INT TERM

cat > "$tmp_dir/pre.sql" <<SQL
do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end \$guard\$;
do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end \$guard\$;
CREATE ROLE service_role NOLOGIN BYPASSRLS;

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
  AS \$\$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
-- email com o MESMO tipo do banco oficial: varchar(255).
CREATE TABLE auth.users (
  id uuid PRIMARY KEY, email character varying(255), last_sign_in_at timestamptz,
  banned_until timestamptz, created_at timestamptz NOT NULL
);

CREATE TYPE public.app_role AS ENUM ('admin','supervisor','agent');
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY, user_id uuid NOT NULL UNIQUE, name text, is_active boolean,
  role text, access_level text
);
CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL);
CREATE TABLE public.permissions (id uuid PRIMARY KEY, name text NOT NULL);
CREATE TABLE public.role_permissions (role public.app_role NOT NULL, permission_id uuid NOT NULL);
CREATE TABLE public.contacts (contact_type text); -- exigida pela 2a funcao da migration antiga
CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
  AS \$\$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin','supervisor')) \$\$;

INSERT INTO auth.users VALUES
  ('$ADMIN',      'admin@exemplo.test', now(), NULL, '2026-01-01'),
  ('$SUPERVISOR', 'sup@exemplo.test',   NULL,  NULL, '2026-01-02'),
  ('$AGENT',      NULL,                 NULL,  now() + interval '1 day', '2026-01-03');
INSERT INTO public.profiles VALUES
  ('a0000000-0000-0000-0000-000000000001', '$ADMIN', 'Admin', true, 'admin', 'full');
INSERT INTO public.user_roles VALUES ('$ADMIN','admin'), ('$ADMIN','agent'), ('$SUPERVISOR','supervisor'), ('$AGENT','agent');
INSERT INTO public.permissions VALUES ('b0000000-0000-0000-0000-000000000001','inbox.view_all');
INSERT INTO public.role_permissions VALUES ('admin','b0000000-0000-0000-0000-000000000001');
SQL

psql_file "$tmp_dir/pre.sql"
psql_file "$before"
# Estado do banco oficial: search_path com pg_temp e sem EXECUTE para PUBLIC/anon.
psql_sql "ALTER FUNCTION public.get_identity_matrix() SET search_path TO 'public', 'pg_temp';
  REVOKE EXECUTE ON FUNCTION public.get_identity_matrix() FROM PUBLIC, anon;
  GRANT EXECUTE ON FUNCTION public.get_identity_matrix() TO authenticated, service_role;"

META="SELECT proowner::regrole::text || '|' || proacl::text || '|' || prosecdef::text || '|' || provolatile::text || '|' || proconfig::text || '|' || pg_get_function_result(oid) FROM pg_proc WHERE oid = 'public.get_identity_matrix()'::regprocedure"
meta_antes="$(psql_sql "$META")"

echo '── BLOCO A: ANTES da migration (o defeito) ──'
expect_error 'A1 admin recebe 42804 (varchar(255) x text)' '42804' \
  "$(as_sql authenticated 'SELECT * FROM public.get_identity_matrix();' "$ADMIN")"

echo '── Aplicando a migration (duas vezes) ──'
psql_file "$migration"
psql_file "$migration"

echo '── BLOCO B: DEPOIS da migration ──'
expect_value 'B1 admin recebe todas as contas, na ordem de criacao' \
  'admin@exemplo.test,sup@exemplo.test,<nulo>' \
  "$(as_sql authenticated "SELECT string_agg(coalesce(email,'<nulo>'), ',') FROM public.get_identity_matrix();" "$ADMIN")"
expect_value 'B2 papeis, permissoes e banimento preservados' \
  'admin,agent/inbox.view_all/false;supervisor/-/false;agent/-/true' \
  "$(as_sql authenticated "SELECT string_agg(concat_ws('/', user_roles_list, coalesce(effective_permissions,'-'), CASE WHEN is_banned THEN 'true' ELSE 'false' END), ';') FROM public.get_identity_matrix();" "$ADMIN")"
expect_value 'B3 supervisor tambem recebe' '3' \
  "$(as_sql authenticated 'SELECT count(*) FROM public.get_identity_matrix();' "$SUPERVISOR")"
expect_error 'B4 agente segue recusado (42501)' 'admin or supervisor role required' \
  "$(as_sql authenticated 'SELECT * FROM public.get_identity_matrix();' "$AGENT")"
expect_error 'B5 authenticated sem JWT segue recusado' 'admin or supervisor role required' \
  "$(as_sql authenticated 'SELECT * FROM public.get_identity_matrix();' '')"
expect_error 'B6 anon segue sem EXECUTE' 'permission denied for function get_identity_matrix' \
  "$(as_sql anon 'SELECT * FROM public.get_identity_matrix();' "$ADMIN")"
expect_value 'B7 dono, ACL, SECURITY DEFINER, volatilidade, search_path e assinatura iguais' \
  "$meta_antes" "$META"

printf '\n[OK] get_identity_matrix verificado\n'
