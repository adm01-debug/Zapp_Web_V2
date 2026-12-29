#!/usr/bin/env bash
# rpc_departamento_reconstruivel
#
# Producao tem public.add_department_member, public.remove_department_member e
# public.delete_department_invite sem NENHUMA migration no repo. Este contrato
# prova que a migration 20261214090000_rpc_departamento_reconstruivel.sql
# reconstroi as tres com o mesmo contrato de producao:
#   - SECURITY DEFINER com search_path fixo em public;
#   - leitura do chamador por public.current_profile_id();
#   - gate de papel admin/supervisor (agente comum recebe not_authorized);
#   - auto-remocao recusada (cannot_remove_self);
#   - auditoria em department_audit_logs (member_added, member_removed, invite_revoked);
#   - ACL: authenticated/service_role executam, anon nao.
# Alem disso: aplicar 2x nao quebra (idempotente) e a MUTACAO (sem o gate de papel)
# faz o contrato FALHAR.
#
# Uso: bash scripts/db-audit/rpc-departamento-reconstruivel.test.sh
#      RPC_DEPARTAMENTO_TEST_POSTGRES_IMAGE=postgres:17-alpine (default)

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261214090000_rpc_departamento_reconstruivel.sql"
postgres_image="${RPC_DEPARTAMENTO_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-rpc-departamento-test-$$"
passed=0

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-rpc-departamento-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
ok()   { printf '[OK] %s\n' "$1"; ((passed += 1)); }

psql_q() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
q1() { psql_q -c "$1"; }

assert_eq() { # label esperado obtido
  if [[ "$3" == "$2" ]]; then ok "$1: $3"; else fail "$1: esperado '$2', obtido '$3'"; fi
}

[[ -f "$migration" ]] || fail "migration ausente: $migration"
grep -q "create or replace function public.add_department_member" "$migration" || fail "sem add_department_member"
grep -q "create or replace function public.remove_department_member" "$migration" || fail "sem remove_department_member"
grep -q "create or replace function public.delete_department_invite" "$migration" || fail "sem delete_department_invite"
ok "estatico: as tres RPCs estao no arquivo"

docker run -d --name "$container_name" -e POSTGRES_PASSWORD=postgres "$postgres_image" >/dev/null
for _ in $(seq 1 40); do docker exec "$container_name" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
docker exec "$container_name" pg_isready -U postgres >/dev/null || fail "postgres nao subiu"

# Shim minimo do que as RPCs tocam (nada de producao aqui).
psql_q <<'SQL'
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $guard$;
create table public.profiles (id uuid primary key, name text, role text, department_id uuid);
create table public.departments (id uuid primary key, name text);
create table public.department_invitations (id uuid primary key, department_id uuid not null, email text);
create table public.department_audit_logs (id bigserial primary key, department_id uuid, action text, profile_id uuid, details jsonb);
create or replace function public.current_profile_id() returns uuid language sql stable as $$
  select nullif(current_setting('test.profile_id', true), '')::uuid
$$;
insert into public.departments (id, name) values ('11111111-1111-1111-1111-111111111111', 'Comercial');
insert into public.profiles (id, name, role) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Gestor', 'admin'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Agente', 'agent'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Alvo', 'agent');
insert into public.department_invitations (id, department_id, email)
  values ('dddddddd-dddd-dddd-dddd-dddddddddddd', '11111111-1111-1111-1111-111111111111', 'x@y.z');
SQL

# ANTES (estado do defeito): as RPCs nao existem.
assert_eq "antes: add_department_member ausente" "0" "$(q1 "select count(*) from pg_proc where proname='add_department_member'")"

psql_q < "$migration"
ok "migration aplicada"
psql_q < "$migration"
ok "migration reaplicada (idempotente)"

assert_eq "depois: 3 RPCs criadas" "3" \
  "$(q1 "select count(*) from pg_proc where proname in ('add_department_member','remove_department_member','delete_department_invite')")"
assert_eq "depois: todas SECURITY DEFINER" "3" \
  "$(q1 "select count(*) from pg_proc where proname in ('add_department_member','remove_department_member','delete_department_invite') and prosecdef")"
assert_eq "depois: search_path fixo" "3" \
  "$(q1 "select count(*) from pg_proc where proname in ('add_department_member','remove_department_member','delete_department_invite') and proconfig::text like '%search_path=public%'")"
assert_eq "depois: anon sem EXECUTE" "0" \
  "$(q1 "select count(*) from pg_proc where proname in ('add_department_member','remove_department_member','delete_department_invite') and has_function_privilege('anon', oid, 'execute')")"
assert_eq "depois: authenticated com EXECUTE" "3" \
  "$(q1 "select count(*) from pg_proc where proname in ('add_department_member','remove_department_member','delete_department_invite') and has_function_privilege('authenticated', oid, 'execute')")"

dep() { q1 "set test.profile_id = '$1'; select public.$2;" ; }

assert_eq "sem sessao: not_authenticated" "false" \
  "$(q1 "set test.profile_id = ''; select (public.add_department_member('11111111-1111-1111-1111-111111111111','cccccccc-cccc-cccc-cccc-cccccccccccc')->>'ok')")"
assert_eq "agente: not_authorized" "not_authorized" \
  "$(q1 "set test.profile_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'; select public.add_department_member('11111111-1111-1111-1111-111111111111','cccccccc-cccc-cccc-cccc-cccccccccccc')->>'error'")"
assert_eq "gestor: adiciona" "true" \
  "$(q1 "set test.profile_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'; select public.add_department_member('11111111-1111-1111-1111-111111111111','cccccccc-cccc-cccc-cccc-cccccccccccc')->>'ok'")"
assert_eq "gestor: membro gravado" "11111111-1111-1111-1111-111111111111" \
  "$(q1 "select department_id::text from public.profiles where id='cccccccc-cccc-cccc-cccc-cccccccccccc'")"
assert_eq "gestor: auditou member_added" "1" \
  "$(q1 "select count(*) from public.department_audit_logs where action='member_added'")"
assert_eq "gestor: nao remove a si mesmo" "cannot_remove_self" \
  "$(q1 "set test.profile_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'; select public.remove_department_member('11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')->>'error'")"
assert_eq "gestor: remove membro" "true" \
  "$(q1 "set test.profile_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'; select public.remove_department_member('11111111-1111-1111-1111-111111111111','cccccccc-cccc-cccc-cccc-cccccccccccc')->>'ok'")"
assert_eq "gestor: auditou member_removed" "1" \
  "$(q1 "select count(*) from public.department_audit_logs where action='member_removed'")"
assert_eq "convite inexistente: invite_not_found" "invite_not_found" \
  "$(q1 "set test.profile_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'; select public.delete_department_invite('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee')->>'error'")"
assert_eq "gestor: revoga convite" "true" \
  "$(q1 "set test.profile_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'; select public.delete_department_invite('dddddddd-dddd-dddd-dddd-dddddddddddd')->>'ok'")"
assert_eq "convite apagado" "0" \
  "$(q1 "select count(*) from public.department_invitations")"
assert_eq "gestor: auditou invite_revoked" "1" \
  "$(q1 "select count(*) from public.department_audit_logs where action='invite_revoked'")"

# MUTACAO: copia sem o gate de papel — o agente passaria e o contrato falha.
mutant="$(mktemp)"
sed "s/role IN ('admin', 'supervisor')/role IN ('admin', 'supervisor', 'agent')/g" "$migration" > "$mutant"
psql_q <<'SQL'
drop function public.add_department_member(uuid, uuid);
drop function public.remove_department_member(uuid, uuid);
drop function public.delete_department_invite(uuid);
SQL
psql_q < "$mutant"
mut=$(q1 "set test.profile_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'; select public.add_department_member('11111111-1111-1111-1111-111111111111','cccccccc-cccc-cccc-cccc-cccccccccccc')->>'ok'")
rm -f "$mutant"
if [[ "$mut" == "true" ]]; then ok "mutacao sem gate: agente passou (contrato detecta a regressao)"; else fail "mutacao nao reproduziu o defeito"; fi

printf '\n%d verificacoes OK\n' "$passed"
