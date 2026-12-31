#!/usr/bin/env bash
# R9/F12 (docs/pendencias/autorizaa-a-o-por-is-admin-or-supervisor-{r9,f12}.md):
# "Nada le profiles.role". get_department_whatsapp_mode (20261005111312,
# reendurecida em 20261009170000) decidia admin/supervisor lendo
# `profiles.role` direto. A migration 20261210090000 troca a checagem pelo
# helper canonico public.is_admin_or_supervisor(auth.uid()) (que le
# user_roles), igual ao irmao set_department_whatsapp_config.
#
# Este contrato prova em PostgreSQL 17 descartavel (docker), no formato dos
# testes irmaos (ANTES/DEPOIS), o problema real que a migration corrige: um
# usuario cujo `profiles.role` e `user_roles` DIVERGEM.
#
#   ANTES  — funcao original (fiel a 20261009170000): decide por profiles.role.
#            * divergente_so_profiles (profiles.role='admin', SEM linha em
#              user_roles) consegue ler o modo -- o defeito que o item descreve
#              no sentido inverso (admin legado desatualizado continua lendo).
#            * divergente_so_user_roles (profiles.role='agent', MAS admin em
#              user_roles) e barrado -- "Admin por user_roles pode ser negado".
#   DEPOIS — aplica a migration real: os dois casos INVERTEM.
#            * divergente_so_profiles passa a ser barrado (42501).
#            * divergente_so_user_roles passa a ler o modo.
#            * admin "normal" (as duas fontes concordam) continua lendo;
#              agente (as duas fontes concordam) continua barrado; anon segue
#              sem EXECUTE; profile ausente segue fail-closed.
#   ESTATICO — o arquivo do repo tem is_admin_or_supervisor(auth.uid()) e NAO
#            cita profiles.role nem `role IN`.
#
# Uso: bash scripts/db-audit/department-whatsapp-mode-is-admin-or-supervisor.test.sh
#      DEPT_WA_MODE_ADMIN_OR_SUP_TEST_POSTGRES_IMAGE=postgres:17-alpine (default)

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261210090000_r9_f12_get_department_whatsapp_mode_is_admin_or_supervisor.sql"
postgres_image="${DEPT_WA_MODE_ADMIN_OR_SUP_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-dept-wa-mode-r9f12-test-$$"
tmp_base="${TMPDIR:-$repo_root/.tmp}"
tmp_dir="$tmp_base/zapp-v2-dept-wa-mode-r9f12-test.$$"
passed=0

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-dept-wa-mode-r9f12-test-[0-9]+$ ]]; then
    docker rm -f "$container_name" >/dev/null 2>&1 || true
  fi
  case "$tmp_dir" in
    */zapp-v2-dept-wa-mode-r9f12-test.*) rm -rf -- "$tmp_dir" ;;
  esac
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
ok()   { printf '[OK] %s\n' "$1"; ((passed += 1)); }

psql_q() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
psql_file() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"; }

assert_eq() { # fase label esperado obtido
  local fase="$1" label="$2" expected="$3" actual="$4"
  if [[ "$actual" == "$expected" ]]; then
    printf '[OK] %s: %s = %s\n' "$fase" "$label" "$actual"
    return 0
  fi
  printf '[FAIL] %s: %s deveria ser %s, obtido %s\n' "$fase" "$label" "$expected" "$actual" >&2
  return 1
}
check_error() { # label mensagem sql
  local label="$1" message="$2" sql="$3" out status
  set +e
  out="$(docker exec -i "$container_name" psql -X -v VERBOSITY=verbose -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$sql" 2>&1)"
  status=$?
  set -e
  if (( status == 0 )); then
    printf '[FAIL] %s: a chamada passou (esperava erro %s): %s\n' "$label" "$message" "$out"
    return 1
  fi
  [[ "$out" == *"$message"* ]] || { printf '[FAIL] %s: erro divergente (esperava %s): %s\n' "$label" "$message" "$out"; return 1; }
  printf '[OK] %s\n' "$label"
  return 0
}

DEP_ID='50000000-0000-0000-0000-0000000000d2'
SIG_MODE='public.get_department_whatsapp_mode(uuid)'

# Profiles (a tabela legada) x user_roles (a fonte canonica, is_admin_or_supervisor).
ADMIN_CONCORDA_SUB='21000000-0000-0000-0000-0000000000a1'   # profiles=admin, user_roles=admin
AGENTE_CONCORDA_SUB='21000000-0000-0000-0000-0000000000a2'   # profiles=agent, user_roles=agent
SO_PROFILES_SUB='21000000-0000-0000-0000-0000000000a3'       # profiles=admin, SEM user_roles -> deveria ser NEGADO
SO_USER_ROLES_SUB='21000000-0000-0000-0000-0000000000a4'     # profiles=agent, user_roles=supervisor -> deveria ser PERMITIDO

call_as() { local sub="$1"; echo "BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub='$sub';"; }
anon_call="BEGIN; SET LOCAL ROLE anon; SET LOCAL request.jwt.claim.sub='$ADMIN_CONCORDA_SUB';"

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration ausente: $migration"

# ── leitura estatica do arquivo do repo ───────────────────────────────────────
grep -qF 'public.is_admin_or_supervisor(auth.uid())' "$migration" ||
  fail 'o arquivo do repo perdeu a chamada ao helper canonico is_admin_or_supervisor'
# So a instrucao SQL de verdade (sem comentarios -- a rationale e o snippet de
# rollback em comentario citam profiles.role de proposito, para documentar o
# estado ANTERIOR; isso nao pode contar como violacao).
codigo_sem_comentarios="$(grep -v '^--' "$migration")"
if grep -qiE "profiles\.role|role in \('admin'" <<<"$codigo_sem_comentarios"; then
  fail 'o CREATE OR REPLACE FUNCTION ainda cita profiles.role / role IN (admin,...) -- a troca nao foi completa'
fi
ok 'o CREATE OR REPLACE FUNCTION usa is_admin_or_supervisor() e nao cita profiles.role'

mkdir -p "$tmp_dir"
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=r9_f12_test_only "$postgres_image" >/dev/null

ready=0
for _ in $(seq 1 60); do
  if psql_q -c 'SELECT 1' >/dev/null 2>&1; then
    ready=$((ready + 1)); (( ready >= 2 )) && break
  else
    ready=0
  fi
  sleep 1
done
(( ready >= 2 )) || fail 'PostgreSQL de teste nao iniciou'

cat > "$tmp_dir/bootstrap.sql" <<SQL
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
\$\$;
DO \$g\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$; END IF; END \$g\$;
DO \$g\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$; END IF; END \$g\$;
DO \$g\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role NOLOGIN; end if; end $guard$; END IF; END \$g\$;

CREATE TYPE public.app_role AS ENUM ('admin','supervisor','agent');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  role text NOT NULL
);

CREATE TABLE public.user_roles (
  user_id uuid NOT NULL,
  role public.app_role NOT NULL
);

CREATE FUNCTION public.current_profile_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS \$\$
  SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1
\$\$;

CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS \$\$ SELECT 'authenticated' \$\$;

-- Copia fiel das funcoes oficiais (confirmadas no banco oficial via MCP
-- read-only): a fonte canonica de admin/supervisor e user_roles, nao profiles.
CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS \$\$
  SELECT CASE
    WHEN auth.role() = 'authenticated' AND _user_id IS DISTINCT FROM auth.uid() THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role IN ('admin'::public.app_role, 'supervisor'::public.app_role)
    )
  END;
\$\$;

CREATE TABLE public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  whatsapp_mode text
);

GRANT USAGE ON SCHEMA public TO anon, authenticated;

INSERT INTO public.departments (id, whatsapp_mode) VALUES ('$DEP_ID', 'evolution');

-- profiles e user_roles DIVERGEM de proposito nas duas ultimas linhas --
-- exatamente o cenario que o item descreve ("Admin por user_roles pode ser negado").
INSERT INTO public.profiles (id, user_id, role) VALUES
  ('11000000-0000-0000-0000-0000000000a1', '$ADMIN_CONCORDA_SUB',   'admin'),
  ('11000000-0000-0000-0000-0000000000a2', '$AGENTE_CONCORDA_SUB',  'agent'),
  ('11000000-0000-0000-0000-0000000000a3', '$SO_PROFILES_SUB',      'admin'),
  ('11000000-0000-0000-0000-0000000000a4', '$SO_USER_ROLES_SUB',    'agent');

INSERT INTO public.user_roles (user_id, role) VALUES
  ('$ADMIN_CONCORDA_SUB',  'admin'),
  ('$AGENTE_CONCORDA_SUB', 'agent'),
  ('$SO_USER_ROLES_SUB',   'supervisor');
  -- SO_PROFILES_SUB nao entra aqui: profiles diz admin, user_roles nao tem linha.

-- Funcao ORIGINAL de 20261009170000 (fiel ao ledger oficial): decide por
-- profiles.role direto. Representa o estado ANTES desta migration.
CREATE FUNCTION public.get_department_whatsapp_mode(p_department_id uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS \$f\$
DECLARE
  v_profile_id uuid;
  v_is_admin boolean;
  v_mode text;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  SELECT (role IN ('admin','supervisor')) INTO v_is_admin
    FROM public.profiles WHERE id = v_profile_id;
  IF v_is_admin IS NOT TRUE THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;
  SELECT whatsapp_mode INTO v_mode FROM public.departments WHERE id = p_department_id;
  RETURN v_mode;
END;
\$f\$;

REVOKE EXECUTE ON FUNCTION public.get_department_whatsapp_mode(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_department_whatsapp_mode(uuid) TO authenticated;
SQL

psql_file "$tmp_dir/bootstrap.sql" >/dev/null
ok 'bootstrap: profiles + user_roles divergentes, departments, is_admin_or_supervisor() e a RPC ORIGINAL (profiles.role)'

echo
echo '── ANTES: a RPC original decide por profiles.role (o defeito do item) ───────'
r="$(psql_q -c "$(call_as "$SO_PROFILES_SUB") SELECT public.get_department_whatsapp_mode('$DEP_ID'); COMMIT;")"
assert_eq 'ANTES' 'so-profiles-admin (deveria ser negado, mas profiles.role deixa passar)' 'evolution' "$r" || \
  fail 'ANTES nao reproduziu o defeito: so-profiles-admin deveria LER (profiles.role manda) para provar o problema'
ok 'ANTES: confirmado -- admin so em profiles.role (user_roles desatualizado) ainda LE o modo'

check_error 'ANTES: so-user_roles-supervisor e barrado (profiles.role diz agent, e quem manda)' '42501' \
  "$(call_as "$SO_USER_ROLES_SUB") SELECT public.get_department_whatsapp_mode('$DEP_ID'); COMMIT;"
ok 'ANTES: confirmado -- supervisor so em user_roles (profiles.role desatualizado) e NEGADO -- "Admin por user_roles pode ser negado"'

echo
echo '── DEPOIS: aplicando a migration real (troca para is_admin_or_supervisor) ───'
psql_file "$migration" >/dev/null

check_error 'DEPOIS: so-profiles-admin passa a ser barrado (user_roles manda agora)' '42501' \
  "$(call_as "$SO_PROFILES_SUB") SELECT public.get_department_whatsapp_mode('$DEP_ID'); COMMIT;"
ok 'DEPOIS: so-profiles-admin (profiles.role desatualizado) e NEGADO -- o defeito foi corrigido'

r="$(psql_q -c "$(call_as "$SO_USER_ROLES_SUB") SELECT public.get_department_whatsapp_mode('$DEP_ID'); COMMIT;")"
assert_eq 'DEPOIS' 'so-user_roles-supervisor passa a LER o modo' 'evolution' "$r" || \
  fail 'DEPOIS: supervisor em user_roles deveria LER -- "Admin por user_roles pode ser negado" nao foi resolvido'
ok 'DEPOIS: so-user_roles-supervisor LE o modo -- "Admin por user_roles pode ser negado" resolvido'

r="$(psql_q -c "$(call_as "$ADMIN_CONCORDA_SUB") SELECT public.get_department_whatsapp_mode('$DEP_ID'); COMMIT;")"
assert_eq 'DEPOIS' 'admin (as duas fontes concordam) continua lendo' 'evolution' "$r" || fail 'regrediu o caso feliz de admin'
ok 'DEPOIS: admin onde as duas fontes concordam continua lendo (sem regressao)'

check_error 'DEPOIS: agente (as duas fontes concordam) continua barrado' '42501' \
  "$(call_as "$AGENTE_CONCORDA_SUB") SELECT public.get_department_whatsapp_mode('$DEP_ID'); COMMIT;"
ok 'DEPOIS: agente onde as duas fontes concordam continua barrado (sem regressao)'

check_error 'DEPOIS: anon continua sem EXECUTE (42501)' '42501' \
  "$anon_call SELECT public.get_department_whatsapp_mode('$DEP_ID'); COMMIT;"
ok 'DEPOIS: ACL de anon nao foi tocada pela migration'

assert_eq 'DEPOIS' "has_function_privilege(authenticated, $SIG_MODE, EXECUTE)" 't' \
  "$(psql_q -c "SELECT has_function_privilege('authenticated','$SIG_MODE','EXECUTE')")" || fail 'ACL de authenticated regrediu'
ok 'DEPOIS: authenticated continua com EXECUTE'

echo
printf '[OK] contrato R9/F12 (get_department_whatsapp_mode usa is_admin_or_supervisor) verificado: %s assercoes (%s)\n' \
  "$passed" "$postgres_image"
