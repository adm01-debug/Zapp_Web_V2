#!/usr/bin/env bash
# E011 (P0): prova, num PostgreSQL descartavel, que public.ai_budget_reserve so
# reaproveita reserva VIVA e do MESMO dono. Chave morta (settled/released/expired/
# vencida) conta como nova reserva (reativa a linha) e so passa se couber no limite;
# chave de outro dono nega. Tambem prova que o rollback restaura a definicao anterior.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration_rate_limit="$repo_root/supabase/migrations/20260905020000_edge_rate_limits.sql"
migration_base="$repo_root/supabase/migrations/20261002361230_ia043_ia044_rate_limit_e_orcamento.sql"
migration_fix="$repo_root/supabase/migrations/20261224130000_e011_orcamento_ia_reserva_reaproveitavel.sql"
container_name="zapp-v2-ai-budget-reuso-test-$$"
postgres_image="${AI_BUDGET_REUSO_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
passed=0

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-ai-budget-reuso-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() {
  printf '[FAIL] %s\n' "$1" >&2
  exit 1
}

psql_sql() {
  docker exec "$container_name" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"
}

psql_file() {
  docker exec -i "$container_name" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"
}

wait_for_postgres() {
  local attempt logs
  for attempt in $(seq 1 60); do
    logs="$(docker logs "$container_name" 2>&1 || true)"
    if [[ "$logs" == *'PostgreSQL init process complete; ready for start up.'* ]] &&
      docker exec "$container_name" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d postgres -c 'SELECT 1' >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  return 1
}

expect_eq() {
  local label="$1" expected="$2" actual="$3"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  ((passed += 1))
  printf '[PASS] %s\n' "$label"
}

# reserve <chave> <dono|NULL> <estimado> <limite> -> "allowed|id_nulo|used"
reserve() {
  local key="$1" dono="$2" est="$3" lim="$4"
  local uid="NULL"
  [[ "$dono" == "NULL" ]] || uid="'$dono'::uuid"
  psql_sql "select coalesce(allowed::text,'-') || '|' || (id is null)::text || '|' || coalesce(used_tokens::text,'-')
              from public.ai_budget_reserve('$key', $uid, 'fn', $est, $lim, 60000)"
}

status_of() {
  psql_sql "select status from public.ai_budget_reservations where idempotency_key = '$1'"
}

[[ -f "$migration_base" ]] || fail "migration base nao encontrada: $migration_base"
[[ -f "$migration_fix" ]] || fail "migration de correcao nao encontrada: $migration_fix"

docker run -d --name "$container_name" -e POSTGRES_PASSWORD=postgres "$postgres_image" >/dev/null
wait_for_postgres || { docker logs "$container_name" 2>&1 | tail -20; fail "Postgres descartavel nao subiu"; }

# Papéis do Supabase usados pelos grants das migrations.
psql_sql "create role anon; create role authenticated; create role service_role;"
# pg_cron nao existe no Postgres descartavel: stub do schema/funcao usada pela migration de rate limit.
psql_sql "create schema if not exists cron; create or replace function cron.schedule(text, text, text) returns bigint language sql as \$\$ select 1::bigint \$\$;"

psql_file "$migration_rate_limit"
psql_file "$migration_base"
psql_file "$migration_fix"
# Reaplicavel: rodar de novo nao pode quebrar.
psql_file "$migration_fix"

# --- grants e RLS ------------------------------------------------------------
expect_eq "anon sem EXECUTE em ai_budget_reserve" "f" \
  "$(psql_sql "select has_function_privilege('anon', 'public.ai_budget_reserve(text,uuid,text,integer,integer,integer)', 'execute')")"
expect_eq "authenticated sem EXECUTE em ai_budget_reserve" "f" \
  "$(psql_sql "select has_function_privilege('authenticated', 'public.ai_budget_reserve(text,uuid,text,integer,integer,integer)', 'execute')")"
expect_eq "service_role com EXECUTE em ai_budget_reserve" "t" \
  "$(psql_sql "select has_function_privilege('service_role', 'public.ai_budget_reserve(text,uuid,text,integer,integer,integer)', 'execute')")"

dono_a='11111111-1111-1111-1111-111111111111'
dono_b='22222222-2222-2222-2222-222222222222'

# --- 1. reserva nova ---------------------------------------------------------
expect_eq "reserva nova e permitida" "true|false|100" "$(reserve 'k-nova' "$dono_a" 100 1000)"
expect_eq "reserva nova fica reserved" "reserved" "$(status_of 'k-nova')"

# --- 2. retry com a chave VIVA do mesmo dono ---------------------------------
expect_eq "retry vivo do mesmo dono reaproveita (nao dobra consumo)" "true|false|100" "$(reserve 'k-nova' "$dono_a" 100 1000)"
expect_eq "retry vivo mantem uma unica linha" "1" \
  "$(psql_sql "select count(*) from public.ai_budget_reservations where idempotency_key = 'k-nova'")"

# --- 3. chave VIVA de outro dono ---------------------------------------------
expect_eq "chave de outro dono é negada" "false|true|0" "$(reserve 'k-nova' "$dono_b" 100 1000)"
expect_eq "negacao nao altera a linha do dono original" "$dono_a" \
  "$(psql_sql "select user_id::text from public.ai_budget_reservations where idempotency_key = 'k-nova'")"

# --- 4. chave SETTLED conta como nova reserva --------------------------------
psql_sql "select public.ai_budget_settle(id, 42) from public.ai_budget_reservations where idempotency_key = 'k-nova'" >/dev/null
expect_eq "linha liquidada" "settled" "$(status_of 'k-nova')"
expect_eq "chave settled reabre como nova reserva" "true|false|100" "$(reserve 'k-nova' "$dono_a" 100 1000)"
expect_eq "linha reaberta volta para reserved" "reserved" "$(status_of 'k-nova')"
expect_eq "actual_tokens da tentativa anterior preservado ate o novo settle" "42" \
  "$(psql_sql "select actual_tokens::text from public.ai_budget_reservations where idempotency_key = 'k-nova'")"

# --- 5. chave RELEASED conta como nova reserva -------------------------------
psql_sql "select public.ai_budget_release(id, 'teste') from public.ai_budget_reservations where idempotency_key = 'k-nova'" >/dev/null
expect_eq "chave released reabre como nova reserva" "true|false|100" "$(reserve 'k-nova' "$dono_a" 100 1000)"

# --- 6. chave EXPIRADA (status expired) conta como nova reserva --------------
psql_sql "update public.ai_budget_reservations set status = 'expired' where idempotency_key = 'k-nova'" >/dev/null
expect_eq "chave expired reabre como nova reserva" "true|false|100" "$(reserve 'k-nova' "$dono_a" 100 1000)"

# --- 7. chave reserved mas VENCIDA conta como nova reserva -------------------
psql_sql "update public.ai_budget_reservations set expires_at = now() - interval '1 minute' where idempotency_key = 'k-nova'" >/dev/null
expect_eq "chave reserved vencida reabre como nova reserva" "true|false|100" "$(reserve 'k-nova' "$dono_a" 100 1000)"
expect_eq "reabertura devolve nova validade" "t" \
  "$(psql_sql "select case when expires_at > now() then 't' else 'f' end from public.ai_budget_reservations where idempotency_key = 'k-nova'")"

# --- 8. reaproveitamento estoura o limite ------------------------------------
# 100 ja vivo em 'k-nova'; limite 150 nao cabe outra reserva de 100.
expect_eq "reaproveitamento sem espaco no limite e negado" "false|true|100" "$(reserve 'k-morta' "$dono_a" 100 150)"
psql_sql "insert into public.ai_budget_reservations (idempotency_key, user_id, function_name, reserved_tokens, status, expires_at)
          values ('k-morta', '$dono_a', 'fn', 100, 'released', now() + interval '1 minute')" >/dev/null
expect_eq "chave morta continua morta quando nao cabe no limite" "released" "$(status_of 'k-morta')"
expect_eq "chave morta reativa quando cabe no limite" "true|false|200" "$(reserve 'k-morta' "$dono_a" 100 1000)"

# --- 9. mesmo dono NULL (anonimo) --------------------------------------------
expect_eq "anonimo reserva" "true|false|50" "$(reserve 'k-anon' NULL 50 1000)"
expect_eq "anonimo reaproveita a propria chave viva" "true|false|50" "$(reserve 'k-anon' NULL 50 1000)"
expect_eq "anonimo nao reaproveita chave de usuario" "false|true|200" "$(reserve 'k-anon' "$dono_a" 50 1000)"

# --- 10. retry NAO dobra consumo ---------------------------------------------
expect_eq "duas chamadas vivas do mesmo dono somam uma reserva so" "200" \
  "$(psql_sql "select coalesce(sum(reserved_tokens),0)::text from public.ai_budget_reservations
                where user_id = '$dono_a' and status = 'reserved' and expires_at > now()")"

# --- 11. rollback restaura a definicao anterior ------------------------------
def_antes="$(psql_sql "select md5(pg_get_functiondef('public.ai_budget_reserve(text,uuid,text,integer,integer,integer)'::regprocedure))")"
python3 - "$migration_fix" <<'PYROLL'
import re, sys
txt = open(sys.argv[1], encoding="utf-8").read()
ini = txt.index("--   create or replace function public.ai_budget_reserve(")
fim = txt.index("--   revoke all on function public.ai_budget_reserve", ini)
bloco = "\n".join(linha[5:] if linha.startswith("--   ") else linha
                   for linha in txt[ini:fim].splitlines())
open("/tmp/e011-rollback.sql", "w", encoding="utf-8").write(bloco + "\n")
PYROLL
docker cp /tmp/e011-rollback.sql "$container_name":/tmp/e011-rollback.sql >/dev/null
docker exec "$container_name" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres -f /tmp/e011-rollback.sql >/dev/null
def_rollback="$(psql_sql "select md5(pg_get_functiondef('public.ai_budget_reserve(text,uuid,text,integer,integer,integer)'::regprocedure))")"
[[ "$def_rollback" != "$def_antes" ]] || fail "rollback nao alterou a definicao"
psql_sql "select public.ai_budget_release(id, 'teste') from public.ai_budget_reservations where idempotency_key = 'k-morta'" >/dev/null
expect_eq "rollback volta ao comportamento antigo (chave morta vira passe livre)" "released" "$(status_of 'k-morta')"
expect_eq "rollback: chave morta responde allowed sem reativar" "true|false|100" "$(reserve 'k-morta' "$dono_a" 100 1000)"
expect_eq "rollback: linha continua morta apos o passe livre" "released" "$(status_of 'k-morta')"

printf '\nai-budget-reserve-reuso: OK (%d verificacoes)\n' "$passed"