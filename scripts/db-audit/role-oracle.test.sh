#!/usr/bin/env bash
# x358: os oraculos de papel (has_role, is_admin, is_admin_or_supervisor) so respondem sobre o
# proprio chamador, e o UPDATE de email_messages tem WITH CHECK.
#
# Aplica a parte PAPEL_PROPRIO da migration REAL (20261227120000_lote_regras_de_acesso.sql)
# num PostgreSQL 17 descartavel e chama as funcoes com papel real (SET ROLE + claims do JWT).
# Vermelho→verde: com ROLE_ORACLE_RED=1 a migration NAO e aplicada e o harness tem de falhar,
# porque o estado anterior nao atende ao contrato.
#
# AUSENCIA DE MEDICAO CONTA COMO FALHA: cada caso registra sua execucao em CASES_SEEN.

set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
lote="$repo_root/supabase/migrations/20261227120000_lote_regras_de_acesso.sql"
migration="$(mktemp)"
bash "$repo_root/scripts/db-audit/parte-da-migration.sh" "$lote" PAPEL_PROPRIO > "$migration"
postgres_image="${ROLE_ORACLE_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="role-oracle-test-$$"
test_password="role_oracle_test_only"

cleanup() { rm -f -- "$migration"; docker rm -f -v "$container_name" >/dev/null 2>&1 || true; }
trap cleanup EXIT

fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
pass() { printf 'PASS: %s\n' "$1"; }
psql_test() { docker exec -i "$container_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
psql_exec() { psql_test -Atq; }
psql_val() { psql_test -Atqc "$1"; }
psql_raw() { docker exec -i "$container_name" psql -X -Atq -U postgres -d postgres -c "$1" 2>&1 || true; }

declare -A CASES_SEEN=()
declare -a CASES_EXPECTED=(
  self_allowed third_party_denied null_subject_denied
  admin_self_ok supervisor_self_ok admin_third_party_denied
  is_admin_third_party_denied service_role_internal_ok definer_internal_ok
  policies_three_roles email_move_denied email_own_update_ok acl_guard
)
case_done() { CASES_SEEN["$1"]=1; }

expect() {
  local label="$1" got="$2" want="$3"
  if [[ "$got" == "$want" ]]; then pass "$label"; else fail "$label (esperado '$want', obtido '$got')"; fi
}

start_postgres() {
  for attempt in 1 2 3; do
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
    if ! docker run -d --name "$container_name" -e POSTGRES_PASSWORD="$test_password" "$postgres_image" >/dev/null; then
      printf 'WARN: container PostgreSQL nao subiu (tentativa %s/3)\n' "$attempt" >&2
      continue
    fi
    for _ in $(seq 1 30); do
      if docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
        sleep 1
        if docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
          return 0
        fi
      fi
      sleep 1
    done
    printf 'WARN: PostgreSQL descartavel nao estabilizou (tentativa %s/3)\n' "$attempt" >&2
  done
  return 1
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration ausente: $migration"

start_postgres || fail 'PostgreSQL de teste nao iniciou'

RED_MODE="${ROLE_ORACLE_RED:-0}"

# ---------------------------------------------------------------------------
# Schema minimo + estado ANTERIOR dos tres oraculos (o corpo vigente na main).
# ---------------------------------------------------------------------------
psql_test >/dev/null <<'SQL'
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), 'anon')
$$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $guard$; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if; end $guard$; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end $guard$; end if; end $guard$;

CREATE TYPE public.app_role AS ENUM ('admin', 'supervisor', 'agent');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);

-- Estado anterior (main): corpo de 20261113172000 / 20260830080000 / 20251215025014.
CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$function$;
CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin', 'supervisor'))
$function$;
CREATE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'admin'::public.app_role)
$function$;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_admin_or_supervisor(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;

CREATE TABLE public.gmail_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL
);
CREATE TABLE public.email_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gmail_account_id uuid NOT NULL REFERENCES public.gmail_accounts(id),
  is_read boolean NOT NULL DEFAULT false
);
ALTER TABLE public.gmail_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own accounts" ON public.gmail_accounts
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Users can view messages of own accounts" ON public.email_messages
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.gmail_accounts ga WHERE ga.id = gmail_account_id AND ga.user_id = auth.uid()));
-- Estado anterior da policy de UPDATE: so USING, sem WITH CHECK.
CREATE POLICY "Users can update messages of own accounts" ON public.email_messages
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.gmail_accounts ga WHERE ga.id = gmail_account_id AND ga.user_id = auth.uid()));

-- Sujeitos: u1 admin, u2 supervisor, u3 agente, u4 agente.
INSERT INTO public.user_roles (user_id, role) VALUES
  ('20000000-0000-0000-0000-000000000001', 'admin'),
  ('20000000-0000-0000-0000-000000000002', 'supervisor'),
  ('20000000-0000-0000-0000-000000000003', 'agent'),
  ('20000000-0000-0000-0000-000000000004', 'agent');

INSERT INTO public.gmail_accounts (id, user_id) VALUES
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003'),
  ('30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000004');
INSERT INTO public.email_messages (id, gmail_account_id, is_read) VALUES
  ('40000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000003', false),
  ('40000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000004', false);

GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT SELECT, UPDATE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.role() TO anon, authenticated, service_role;
SQL

if [[ "$RED_MODE" == "1" ]]; then
  printf 'AVISO: ROLE_ORACLE_RED=1 — a migration NAO sera aplicada (estado anterior).\n' >&2
else
  psql_test -f - < "$migration" >/dev/null || fail 'migration x358 nao aplicou'
  pass '(0) migration aplicada'
fi

# Helper: chama a funcao como um usuario logado (claim sub) e devolve o valor.
as_user() {
  local uid="$1" sql="$2"
  psql_val "BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.role='authenticated'; SET LOCAL request.jwt.claim.sub='$uid'; SELECT $sql; COMMIT;" | head -1
}

u1='20000000-0000-0000-0000-000000000001'
u2='20000000-0000-0000-0000-000000000002'
u3='20000000-0000-0000-0000-000000000003'
u4='20000000-0000-0000-0000-000000000004'

# (1) O oraculo responde sobre o proprio chamador.
expect '(1a) agente ve o proprio papel (agent)' "$(as_user "$u3" "public.has_role('$u3'::uuid, 'agent'::public.app_role)")" 't'
expect '(1b) admin ve o proprio papel (admin)' "$(as_user "$u1" "public.has_role('$u1'::uuid, 'admin'::public.app_role)")" 't'
expect '(1c) agente ve o proprio is_admin_or_supervisor falso' "$(as_user "$u3" "public.is_admin_or_supervisor('$u3'::uuid)")" 'f'
case_done self_allowed

# (2) Perguntar pelo papel de terceiro nao devolve nada.
expect '(2a) agente nao descobre que u1 e admin' "$(as_user "$u3" "public.has_role('$u1'::uuid, 'admin'::public.app_role)")" 'f'
expect '(2b) agente nao descobre que u2 e supervisor' "$(as_user "$u3" "public.is_admin_or_supervisor('$u2'::uuid)")" 'f'
expect '(2c) agente nao descobre que u1 e admin via is_admin' "$(as_user "$u3" "public.is_admin('$u1'::uuid)")" 'f'
expect '(2d) outro agente nao descobre colega agente' "$(as_user "$u3" "public.has_role('$u4'::uuid, 'agent'::public.app_role)")" 'f'
case_done third_party_denied

# (3) Sujeito nulo nao abre nada para chamada de aplicacao.
expect '(3) sujeito nulo devolve false' "$(as_user "$u3" "public.is_admin_or_supervisor(NULL::uuid)")" 'f'
case_done null_subject_denied

# (4) Admin e supervisor continuam enxergando o proprio estado.
expect '(4a) admin segue admin' "$(as_user "$u1" "public.is_admin('$u1'::uuid)")" 't'
case_done admin_self_ok
expect '(4b) supervisor segue admin-ou-supervisor' "$(as_user "$u2" "public.is_admin_or_supervisor('$u2'::uuid)")" 't'
expect '(4c) supervisor NAO vira admin' "$(as_user "$u2" "public.is_admin('$u2'::uuid)")" 'f'
case_done supervisor_self_ok
expect '(4d) admin nao descobre papel de outro usuario' "$(as_user "$u1" "(NOT public.is_admin('$u3'::uuid)) AND (NOT public.is_admin_or_supervisor('$u3'::uuid))")" 't'
case_done admin_third_party_denied
expect '(4e) is_admin de agente sobre terceiro devolve false' "$(as_user "$u3" "public.is_admin('$u1'::uuid)")" 'f'
case_done is_admin_third_party_denied

# (5a) Contexto interno (sem JWT de usuario) continua respondendo sobre qualquer sujeito:
# service_role e o corpo de funcao DEFINER dependem disso. Como os oraculos sao SECURITY DEFINER,
# dentro de uma funcao DEFINER o auth.uid() continua sendo o do chamador (claim sub): o probe de terceiro
# deve devolver false, que e o comportamento seguro esperado.
internal="$(psql_val "BEGIN; SET LOCAL ROLE service_role; RESET request.jwt.claim.sub; SELECT public.is_admin_or_supervisor('$u1'::uuid); COMMIT;" | head -1)"
expect '(5a) service_role consulta papel de terceiro' "$internal" 't'
case_done service_role_internal_ok
psql_test >/dev/null <<'SQL'
CREATE FUNCTION public.__probe_definer(p_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $$ SELECT public.is_admin_or_supervisor(p_uid) $$;
GRANT EXECUTE ON FUNCTION public.__probe_definer(uuid) TO authenticated;
SQL
definer="$(as_user "$u3" "public.__probe_definer('$u1'::uuid)")"
expect '(5b) funcao DEFINER nao devolve papel de terceiro a chamador comum' "$definer" 'f'
case_done definer_internal_ok

# (6) As policies que usam os oraculos com auth.uid() seguem com os 3 papeis.
psql_test >/dev/null <<'SQL'
CREATE TABLE public.policy_probe (id integer PRIMARY KEY, visible_to_admin boolean NOT NULL DEFAULT true);
ALTER TABLE public.policy_probe ENABLE ROW LEVEL SECURITY;
INSERT INTO public.policy_probe (id) VALUES (1);
CREATE POLICY "probe sees rows" ON public.policy_probe FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()) OR public.has_role(auth.uid(), 'agent'));
GRANT SELECT ON public.policy_probe TO authenticated;
SQL
for pair in "$u1|admin" "$u2|supervisor" "$u3|agent"; do
  uid="${pair%%|*}"; label="${pair##*|}"
  got="$(as_user "$uid" "count(*) FROM public.policy_probe")"
  if [[ "$got" == "1" ]]; then pass "(6) policy com auth.uid() libera $label"; else fail "(6) policy com auth.uid() barrou $label (obtido '$got')"; fi
done
case_done policies_three_roles

# (7) Agente nao move mensagem de e-mail para conta alheia (WITH CHECK).
move="$(psql_val "BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.role='authenticated'; SET LOCAL request.jwt.claim.sub='$u3'; UPDATE public.email_messages SET gmail_account_id = '30000000-0000-0000-0000-000000000004' WHERE id = '40000000-0000-0000-0000-000000000003'; COMMIT;" 2>&1 | grep -v -e '^BEGIN$' -e '^COMMIT$' | grep -c . || true)"
if [[ -z "$move" ]]; then
  moved="$(psql_val "SELECT count(*) FROM public.email_messages WHERE id = '40000000-0000-0000-0000-000000000003' AND gmail_account_id = '30000000-0000-0000-0000-000000000004'")"
  expect '(7a) agente nao move mensagem para conta alheia' "$moved" '0'
else
  pass '(7a) agente nao move mensagem para conta alheia (bloqueado pela RLS)'
fi
case_done email_move_denied
own="$(psql_val "BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.role='authenticated'; SET LOCAL request.jwt.claim.sub='$u3'; UPDATE public.email_messages SET is_read = true WHERE id = '40000000-0000-0000-0000-000000000003'; COMMIT;" | head -1)"
read_flag="$(psql_val "SELECT is_read FROM public.email_messages WHERE id = '40000000-0000-0000-0000-000000000003'")"
expect '(7b) dono continua marcando a propria mensagem' "$read_flag" 't'
case_done email_own_update_ok

# (8) ACL: visitante nao executa e os 3 oraculos seguem para authenticated.
acl="$(psql_val "SELECT
  has_function_privilege('anon', 'public.has_role(uuid, public.app_role)', 'EXECUTE')::text || '|' ||
  has_function_privilege('anon', 'public.is_admin(uuid)', 'EXECUTE')::text || '|' ||
  has_function_privilege('authenticated', 'public.has_role(uuid, public.app_role)', 'EXECUTE')::text || '|' ||
  has_function_privilege('authenticated', 'public.is_admin_or_supervisor(uuid)', 'EXECUTE')::text || '|' ||
  has_function_privilege('authenticated', 'public.is_admin(uuid)', 'EXECUTE')::text")"
expect '(8) ACL: visitante fechado e oraculos abertos a authenticated' "$acl" 'false|false|true|true|true'
case_done acl_guard

if [[ "$RED_MODE" != "1" ]]; then
  psql_test -f - < "$migration" >/dev/null || fail 'migration x358 nao e replayavel'
  pass '(9) migration replayavel'
fi

missing=()
for c in "${CASES_EXPECTED[@]}"; do
  [[ -n "${CASES_SEEN[$c]:-}" ]] || missing+=("$c")
done
if (( ${#missing[@]} > 0 )); then
  fail "casos nao medidos: ${missing[*]}"
fi
pass "todos os ${#CASES_EXPECTED[@]} casos medidos"