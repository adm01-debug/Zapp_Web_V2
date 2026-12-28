#!/usr/bin/env bash
# E006/E007 (plano de pendencias 300): a outbox do inbound e a resolucao atrasada do opt-out.
#
# ANTES da migration 20261224100000_inbound_message_effects_outbox_optout.sql, o efeito
# colateral do opt-out vivia SO na edge function, depois do ingest. Quando a fonte
# autoritativa (public.talkx_match_optout) falhava, a mensagem ja estava gravada e a
# resolucao se perdia: a reentrega caia em 'updated'/'duplicate' e nao refazia nada.
#
# Roda o contrato real (supabase/tests/indeterminate_optout_outbox.sql, T1..T8) em
# PostgreSQL 17 descartavel, num unico banco/transacao que termina em ROLLBACK:
#   VERDE   -> T1..T8 passam com a migration aplicada;
#   VERMELHO-> o mesmo arquivo com -v sem_migration=1 tem de falhar em T1 (42883:
#              o ingest de 13 args nao existe) -- prova que o contrato nao passa "de graca".
# NENHUMA credencial de producao entra aqui.
#
# Uso: bash scripts/db-audit/inbound-effects-replay.test.sh
#      INBOUND_EFFECTS_TEST_POSTGRES_IMAGE=postgres:17-alpine  (default)

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="supabase/migrations/20261224100000_inbound_message_effects_outbox_optout.sql"
migration_optout="supabase/migrations/20261002581230_talkx_v4_x029_optout.sql"
contract="supabase/tests/indeterminate_optout_outbox.sql"
postgres_image="${INBOUND_EFFECTS_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-inbound-effects-test-$$"

cleanup() { docker rm -f "$container_name" >/dev/null 2>&1 || true; }
trap cleanup EXIT

fail() { echo "FAIL: $*" >&2; exit 1; }

[[ -f "$repo_root/$migration" ]] || fail "migration ausente: $migration"
[[ -f "$repo_root/$migration_optout" ]] || fail "migration ausente: $migration_optout"
[[ -f "$repo_root/$contract" ]] || fail "contrato ausente: $contract"

if ! command -v docker >/dev/null 2>&1; then
  fail "docker nao encontrado no PATH"
fi

docker run --rm -d --name "$container_name" \
  -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null

for _ in $(seq 1 60); do
  if docker exec "$container_name" pg_isready -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec "$container_name" pg_isready -U postgres >/dev/null 2>&1 \
  || fail "postgres descartavel nao subiu"

docker exec "$container_name" mkdir -p /repo
docker cp "$repo_root/." "$container_name:/repo/"

run_contract() {
  docker exec -i -w /repo "$container_name" psql -X -v ON_ERROR_STOP=1 \
    -U postgres -d postgres -v mig="$migration" -v mig_optout="$migration_optout" \
    -f "$contract" "$@"
}

# 1) VERMELHO sem a migration: T1 tem de falhar (contrato nao passa de graca).
if run_contract -v sem_migration=1 >/tmp/inbound-effects-red.$$.log 2>&1; then
  echo "--- saida do modo vermelho ---" >&2
  tail -20 /tmp/inbound-effects-red.$$.log >&2
  rm -f "/tmp/inbound-effects-red.$$.log"
  fail "o contrato passou SEM a migration (o teste nao prova nada)"
fi
if ! grep -q "TODOS OS CENARIOS" /tmp/inbound-effects-red.$$.log; then
  red_ok=1
else
  red_ok=0
fi
rm -f "/tmp/inbound-effects-red.$$.log"
[[ "$red_ok" = "1" ]] || fail "modo vermelho chegou ao fim do contrato sem a migration"

# 2) VERDE com a migration real.
if ! run_contract >/tmp/inbound-effects-green.$$.log 2>&1; then
  echo "--- saida do modo verde ---" >&2
  grep -E "FALHOU|ERROR" /tmp/inbound-effects-green.$$.log | head -10 >&2
  rm -f "/tmp/inbound-effects-green.$$.log"
  fail "contrato T1..T8 falhou com a migration aplicada"
fi
if ! grep -q "### TODOS OS CENARIOS (T1-T8) PASSARAM ###" /tmp/inbound-effects-green.$$.log; then
  rm -f "/tmp/inbound-effects-green.$$.log"
  fail "o contrato terminou sem a marca final"
fi
rm -f "/tmp/inbound-effects-green.$$.log"

echo "OK: inbound effects replay (E006/E007)"
