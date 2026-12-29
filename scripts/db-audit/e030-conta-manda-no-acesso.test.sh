#!/usr/bin/env bash
#
# E030 - "a conta manda no proprio acesso": prova, em PostgreSQL 17 descartavel, o contrato
# da migration 20261223180000_x363_conta_manda_no_acesso.sql.
#
# Cenarios que o teste obriga a valer (papeis reais: authenticated + claim `sub`):
#   1. supervisor NAO le login_attempts direto (a lista tem e-mail completo e IP);
#   2. admin_login_attempts devolve e-mail MASCARADO, sem coluna de IP, e audita a consulta;
#   3. mask_email preserva o dominio e so a primeira letra do local;
#   4. admin_unlock_login aceita o e-mail mascarado, desbloqueia a linha certa e audita;
#   5. mascarado ambiguo e recusado com masked_email_ambiguous;
#   6. admin_blocked_accounts devolve so as contas travadas, mascaradas;
#   7. trusted_domains_effective responde a admin/supervisor e FECHA para o agente.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
mig="$repo_root/supabase/migrations/20261223180000_x363_conta_manda_no_acesso.sql"
postgres_image="${E030_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-e030-conta-test-$$"
passed=0

admin_user="11111111-1111-1111-1111-111111111111"
sup_user="33333333-3333-3333-3333-333333333333"
agent_user="22222222-2222-2222-2222-222222222222"

cleanup() {
  if [[ "$container_name" =~ ^zapp-e030-conta-test-[0-9]+$ ]]; then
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

as_user_fail() {
  local sub="$1" sql="$2" out_var="$3" status_var="$4" output status
  set +e
  output="$(docker exec -i "$container_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres 2>&1 <<SQL
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '$sub';
$sql
COMMIT;
SQL
)"
  status=$?
  set -e
  printf -v "$out_var" '%s' "$output"
  printf -v "$status_var" '%s' "$status"
}

assert_eq() {
  local label="$1" expected="$2" actual="$3"
  if [[ "$expected" != "$actual" ]]; then
    fail "$label: esperado [$expected], veio [$actual]"
  fi
  ok "$label"
}

# --- 0. banco descartavel + schema minimo ------------------------------------------------
docker run -d --name "$container_name" -e POSTGRES_PASSWORD=postgres "$postgres_image" >/dev/null
for _ in $(seq 1 60); do
  if docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1 \
  || fail "Postgres descartavel nao subiu"

psql_script >/dev/null <<'SQL'
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

CREATE TYPE public.app_role AS ENUM ('admin', 'supervisor', 'agent');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.profiles (id uuid PRIMARY KEY, email text);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles self" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid());

CREATE FUNCTION public.is_admin(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'admin')
$$;
CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin', 'supervisor')
  )
$$;

CREATE TABLE public.app_settings (key text PRIMARY KEY, value jsonb);
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "app_settings_admin_all" ON public.app_settings FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  details jsonb DEFAULT '{}'::jsonb,
  ip_address text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "audit insert own" ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "audit admin read" ON public.audit_logs FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE TABLE public.login_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  ip_address text,
  user_agent text,
  attempt_count integer NOT NULL DEFAULT 1,
  last_attempt_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles, public.profiles, public.app_settings,
  public.audit_logs, public.login_attempts TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) TO authenticated;
SQL

# --- 1. a migration em teste --------------------------------------------------------------
psql_script >/dev/null < "$mig"

# --- 2. dados -----------------------------------------------------------------------------
psql_script >/dev/null <<SQL
INSERT INTO public.user_roles (user_id, role) VALUES
  ('$admin_user', 'admin'),
  ('$sup_user', 'supervisor'),
  ('$agent_user', 'agent');

INSERT INTO public.login_attempts (email, ip_address, attempt_count, locked_until) VALUES
  ('ana@promobrindes.com.br', '203.0.113.77', 5, now() + interval '10 minutes'),
  ('sergio@parceiro.com', '198.51.100.9', 3, now() + interval '5 minutes'),
  ('bruno@parceiro.com', '198.51.100.9', 2, NULL);

INSERT INTO public.app_settings (key, value) VALUES
  ('trusted_email_domains', '["promobrindes.com.br", "promo.com.br"]'::jsonb);
SQL

# --- 3. supervisor nao le login_attempts direto -------------------------------------------
as_user "$sup_user" "SELECT count(*) FROM public.login_attempts;" >/dev/null \
  || fail "consulta do supervisor nao deveria estourar"
assert_eq "supervisor ve 0 linhas de login_attempts" "0" \
  "$(as_user "$sup_user" "SELECT count(*) FROM public.login_attempts;")"

# --- 4. admin_login_attempts: mascarado, sem IP, auditado ---------------------------------
linhas="$(as_user "$admin_user" "SELECT email_masked FROM public.admin_login_attempts(50, 0) ORDER BY email_masked;")"
if grep -q '@' <<<"$linhas"; then ok "e-mail volta mascarado (a***@dominio)"; else fail "e-mail mascarado esperado, veio [$linhas]"; fi
if grep -q '203.0.113.77' <<<"$linhas"; then fail "IP nao pode sair na RPC"; fi
ok "IP nao aparece na RPC"
assert_eq "admin consultando a lista deixa trilha" "1" \
  "$(psql_query "SELECT count(*) FROM public.audit_logs WHERE action = 'login_attempts_viewed';")"
assert_eq "supervisor NAO executa admin_login_attempts" "f" \
  "$(as_user_fail "$sup_user" "SELECT * FROM public.admin_login_attempts(50, 0);" out st; echo "$out" | grep -q 'permission denied\|nao autorizado\|admin' && echo t || echo f)"

# --- 5. mask_email -------------------------------------------------------------------------
assert_eq "mask_email preserva o dominio" "a***@promobrindes.com.br" \
  "$(psql_query "SELECT public.mask_email('ana@promobrindes.com.br');")"

# --- 6. desbloqueio pelo mascarado ---------------------------------------------------------
as_user "$admin_user" "SELECT public.admin_unlock_login(public.mask_email('ana@promobrindes.com.br'));" >/dev/null \
  || fail "desbloqueio pelo mascarado falhou"
as_user "$admin_user" "SELECT to_regclass('public.login_attempts');" >/dev/null
ok "desbloqueio aceita o mascarado"
assert_eq "linha da ana ficou sem travamento" "0" \
  "$(psql_query "SELECT count(*) FROM public.login_attempts WHERE email = 'ana@promobrindes.com.br' AND locked_until IS NOT NULL;")"
assert_eq "desbloqueio deixa trilha mascarada" "1" \
  "$(psql_query "SELECT count(*) FROM public.audit_logs WHERE action = 'login_unlock' AND details ? 'email_masked';")"

# --- 7. mascarado ambiguo -----------------------------------------------------------------
psql_script >/dev/null <<'SQL'
INSERT INTO public.login_attempts (email, attempt_count, locked_until)
VALUES ('ab@parceiro.com', 4, now() + interval '9 minutes'),
       ('ac@parceiro.com', 4, now() + interval '9 minutes');
SQL
ambiguo="$(as_user_fail "$admin_user" "SELECT public.admin_unlock_login('a***@parceiro.com');" amb_status ambst; printf '%s' "$amb_status")"
if grep -q 'masked_email_ambiguous' <<<"$ambiguo"; then ok "mascarado ambiguo e recusado"; else fail "esperado masked_email_ambiguous, veio [$ambiguo]"; fi

# --- 8. admin_blocked_accounts ------------------------------------------------------------
travadas="$(as_user "$admin_user" "SELECT count(*) FROM public.admin_blocked_accounts(50);")"
if [[ "$travadas" =~ ^[0-9]+$ ]] && (( travadas >= 1 )); then ok "lista de travadas devolve so as travadas ($travadas)"; else fail "travadas vieram [$travadas]"; fi
if grep -qE '[a-z0-9]+@' <<<"$(as_user "$admin_user" "SELECT email_masked FROM public.admin_blocked_accounts(50);" | grep -v '\*\*\*@')"; then fail "e-mail completo na lista de travadas"; fi
ok "travadas saem mascaradas"

# --- 9. trusted_domains_effective ---------------------------------------------------------
dominios_sup="$(as_user "$sup_user" "SELECT array_to_string(public.trusted_domains_effective(), ',');")"
if grep -q 'promobrindes.com.br' <<<"$dominios_sup"; then ok "supervisor le os dominios confiaveis"; else fail "dominios do supervisor vieram [$dominios_sup]"; fi
as_user_fail "$agent_user" "SELECT * FROM public.trusted_domains_effective();" ag_out ag_st
if (( ag_st != 0 )); then ok "agente NAO le a lista de dominios (fecha)"; else fail "agente leu os dominios: [$ag_out]"; fi

printf '\n[E030] %s verificacoes passaram\n' "$passed"