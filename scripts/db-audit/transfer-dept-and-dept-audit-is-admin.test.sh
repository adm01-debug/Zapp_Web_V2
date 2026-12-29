#!/usr/bin/env bash
# R9/F12 (docs/pendencias/autorizaa-a-o-por-is-admin-or-supervisor-{r9,f12}.md):
# "Nada le profiles.role". Dois objetos vivos ainda decidiam admin/supervisor
# lendo `profiles.role` direto, achados por leitura no banco oficial
# (pg_proc/pg_policies, SELECT-only):
#   1. RPC public.transfer_team_conversation_department (usada de verdade por
#      src/hooks/team-chat/useTeamChatMutations.ts:392).
#   2. Policy dept_audit_select_own_dept (SELECT) em public.department_audit_logs.
# A migration 20261209073000 troca os dois para is_admin_or_supervisor()/
# user_roles, igual ao irmao set_department_whatsapp_config.
#
# Contrato em PostgreSQL 17 descartavel (docker): prova o cenario de
# divergencia profiles.role x user_roles em ambos os objetos, ANTES/DEPOIS.
#
# Uso: bash scripts/db-audit/transfer-dept-and-dept-audit-is-admin.test.sh

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261209073000_f12_r9_transfer_dept_dept_audit_is_admin.sql"
postgres_image="${TRANSFER_DEPT_AUDIT_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-transfer-dept-audit-test-$$"
tmp_base="${TMPDIR:-$repo_root/.tmp}"
tmp_dir="$tmp_base/zapp-v2-transfer-dept-audit-test.$$"
passed=0

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-transfer-dept-audit-test-[0-9]+$ ]]; then
    docker rm -f "$container_name" >/dev/null 2>&1 || true
  fi
  case "$tmp_dir" in
    */zapp-v2-transfer-dept-audit-test.*) rm -rf -- "$tmp_dir" ;;
  esac
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
ok()   { printf '[OK] %s\n' "$1"; ((passed += 1)); }

psql_q() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
psql_file() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"; }

assert_eq() {
  local fase="$1" label="$2" expected="$3" actual="$4"
  if [[ "$actual" == "$expected" ]]; then
    printf '[OK] %s: %s = %s\n' "$fase" "$label" "$actual"; return 0
  fi
  printf '[FAIL] %s: %s deveria ser %s, obtido %s\n' "$fase" "$label" "$expected" "$actual" >&2; return 1
}
check_error() {
  local label="$1" message="$2" sql="$3" out status
  set +e
  out="$(docker exec -i "$container_name" psql -X -v VERBOSITY=verbose -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$sql" 2>&1)"
  status=$?
  set -e
  if (( status == 0 )); then printf '[FAIL] %s: a chamada passou (esperava erro %s): %s\n' "$label" "$message" "$out"; return 1; fi
  [[ "$out" == *"$message"* ]] || { printf '[FAIL] %s: erro divergente (esperava %s): %s\n' "$label" "$message" "$out"; return 1; }
  printf '[OK] %s\n' "$label"; return 0
}

CONV_ID='60000000-0000-0000-0000-0000000000c1'
DEP_A='50000000-0000-0000-0000-0000000000d1'
DEP_B='50000000-0000-0000-0000-0000000000d2'

SO_PROFILES_SUB='22000000-0000-0000-0000-0000000000a1'   # profiles=admin, SEM user_roles -> deveria ser NEGADO
SO_USER_ROLES_SUB='22000000-0000-0000-0000-0000000000a2' # profiles=agent, user_roles=supervisor -> deveria ser PERMITIDO
call_as() { local sub="$1"; echo "BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub='$sub';"; }

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration ausente: $migration"

codigo_sem_comentarios="$(grep -v '^--' "$migration")"
grep -qF 'public.is_admin_or_supervisor(auth.uid())' <<<"$codigo_sem_comentarios" ||
  fail 'o arquivo perdeu a chamada ao helper canonico is_admin_or_supervisor em algum dos dois objetos'
if grep -qiE "p\.role in \('admin'|p\.role = any" <<<"$codigo_sem_comentarios"; then
  fail 'o SQL executavel ainda decide por p.role (profiles.role) -- a troca nao foi completa'
fi
ok 'o SQL executavel dos dois objetos usa is_admin_or_supervisor() e nao decide por profiles.role'

mkdir -p "$tmp_dir"
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=r9_f12_test_only "$postgres_image" >/dev/null
ready=0
for _ in $(seq 1 60); do
  if psql_q -c 'SELECT 1' >/dev/null 2>&1; then ready=$((ready + 1)); (( ready >= 2 )) && break; else ready=0; fi
  sleep 1
done
(( ready >= 2 )) || fail 'PostgreSQL de teste nao iniciou'

cat > "$tmp_dir/bootstrap.sql" <<SQL
CREATE SCHEMA auth;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS \$\$ SELECT 'authenticated' \$\$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
\$\$;
DO \$g\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$; END IF; END \$g\$;
DO \$g\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$; END IF; END \$g\$;
DO \$g\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role NOLOGIN; end if; end $guard$; END IF; END \$g\$;

CREATE TYPE public.app_role AS ENUM ('admin','supervisor','agent');

CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid NOT NULL, role text NOT NULL, department_id uuid);
CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL);

CREATE FUNCTION public.current_profile_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS \$\$
  SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1
\$\$;

CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS \$\$
  SELECT CASE
    WHEN auth.role() = 'authenticated' AND _user_id IS DISTINCT FROM auth.uid() THEN false
    ELSE EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin'::public.app_role,'supervisor'::public.app_role))
  END;
\$\$;

CREATE TABLE public.departments (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
CREATE TABLE public.team_conversations (
  id uuid PRIMARY KEY, type text NOT NULL, department_id uuid, metadata jsonb DEFAULT '{}'::jsonb
);
CREATE TABLE public.department_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), department_id uuid NOT NULL,
  action text NOT NULL, profile_id uuid, details jsonb DEFAULT '{}'::jsonb
);
ALTER TABLE public.department_audit_logs ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.department_audit_logs TO authenticated;
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.profiles, public.user_roles, public.team_conversations, public.departments TO authenticated;
GRANT UPDATE ON public.team_conversations TO authenticated;

INSERT INTO public.departments (id) VALUES ('$DEP_A'), ('$DEP_B');
INSERT INTO public.team_conversations (id, type, department_id) VALUES ('$CONV_ID', 'department', '$DEP_A');
INSERT INTO public.department_audit_logs (department_id, action, profile_id) VALUES ('$DEP_A', 'create_department', NULL);

-- Divergencia de proposito: profiles e user_roles discordam.
INSERT INTO public.profiles (id, user_id, role, department_id) VALUES
  ('12000000-0000-0000-0000-0000000000a1', '$SO_PROFILES_SUB',   'admin', '$DEP_A'),
  ('12000000-0000-0000-0000-0000000000a2', '$SO_USER_ROLES_SUB', 'agent', '$DEP_A');
INSERT INTO public.user_roles (user_id, role) VALUES ('$SO_USER_ROLES_SUB', 'supervisor');
-- SO_PROFILES_SUB nao entra em user_roles.

-- Versao ORIGINAL (fiel ao ledger oficial, decide por profiles.role) -- ANTES.
CREATE FUNCTION public.transfer_team_conversation_department(p_conversation_id uuid, p_to_department_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS \$f\$
DECLARE v_profile_id uuid := public.current_profile_id(); v_conv RECORD;
BEGIN
  IF v_profile_id IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = v_profile_id AND p.role IN ('admin','supervisor')) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  SELECT id, type, department_id, metadata INTO v_conv FROM public.team_conversations WHERE id = p_conversation_id FOR UPDATE;
  UPDATE public.team_conversations SET department_id = p_to_department_id WHERE id = p_conversation_id;
  RETURN jsonb_build_object('ok', true);
END;
\$f\$;

CREATE POLICY dept_audit_select_own_dept ON public.department_audit_logs FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = current_profile_id() AND p.department_id = department_audit_logs.department_id AND p.role = ANY (ARRAY['admin'::text,'supervisor'::text])));

GRANT EXECUTE ON FUNCTION public.transfer_team_conversation_department(uuid,uuid) TO authenticated;
SQL

psql_file "$tmp_dir/bootstrap.sql" >/dev/null
ok 'bootstrap: profiles/user_roles divergentes, team_conversations, department_audit_logs e as versoes ORIGINAIS (profiles.role)'

echo
echo '── ANTES: os dois objetos decidem por profiles.role ─────────────────────'
r="$(psql_q -c "$(call_as "$SO_PROFILES_SUB") SELECT public.transfer_team_conversation_department('$CONV_ID','$DEP_B') ->> 'ok'; COMMIT;")"
assert_eq 'ANTES' 'transfer: so-profiles-admin consegue transferir (deveria ser negado)' 'true' "$r"
r="$(psql_q -c "$(call_as "$SO_PROFILES_SUB") SELECT count(*) FROM public.department_audit_logs; COMMIT;")"
assert_eq 'ANTES' 'dept_audit: so-profiles-admin ve o log (deveria ser negado)' '1' "$r"
check_error 'ANTES: transfer -- so-user_roles-supervisor e barrado (devia poder)' 'not_authorized' \
  "$(call_as "$SO_USER_ROLES_SUB") SELECT public.transfer_team_conversation_department('$CONV_ID','$DEP_B'); COMMIT;"
r="$(psql_q -c "$(call_as "$SO_USER_ROLES_SUB") SELECT count(*) FROM public.department_audit_logs; COMMIT;")"
assert_eq 'ANTES' 'dept_audit: so-user_roles-supervisor NAO ve o log (devia poder)' '0' "$r"
ok 'ANTES: confirmada a divergencia profiles.role x user_roles nos dois objetos'

echo
echo '── DEPOIS: aplicando a migration real ────────────────────────────────────'
psql_file "$migration" >/dev/null

check_error 'DEPOIS: transfer -- so-profiles-admin passa a ser barrado' 'not_authorized' \
  "$(call_as "$SO_PROFILES_SUB") SELECT public.transfer_team_conversation_department('$CONV_ID','$DEP_B'); COMMIT;"
r="$(psql_q -c "$(call_as "$SO_PROFILES_SUB") SELECT count(*) FROM public.department_audit_logs; COMMIT;")"
assert_eq 'DEPOIS' 'dept_audit: so-profiles-admin deixa de ver o log' '0' "$r"

r="$(psql_q -c "$(call_as "$SO_USER_ROLES_SUB") SELECT public.transfer_team_conversation_department('$CONV_ID','$DEP_B') ->> 'ok'; COMMIT;")"
assert_eq 'DEPOIS' 'transfer: so-user_roles-supervisor passa a conseguir transferir' 'true' "$r"
r="$(psql_q -c "$(call_as "$SO_USER_ROLES_SUB") SELECT count(*) FROM public.department_audit_logs; COMMIT;")"
assert_eq 'DEPOIS' 'dept_audit: so-user_roles-supervisor passa a ver o log' '1' "$r"

echo
printf '[OK] contrato R9/F12 (transfer_team_conversation_department + dept_audit_select_own_dept) verificado: %s assercoes (%s)\n' \
  "$passed" "$postgres_image"
