#!/usr/bin/env bash
# W56: teste offline do docker-shim.
# Nao precisa de Docker real nem de Postgres real — usa stubs no PATH.
# Cobre: run, logs, exec psql, rm, pull, tag, image inspect, SKIP_DOCKER_SHIM.
set -Eeuo pipefail

SHIM="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/docker-shim"
TMPDIR_TEST="$(mktemp -d)"
STATE_DIR="$TMPDIR_TEST/state"
BIN_DIR="$TMPDIR_TEST/bin"
mkdir -p "$STATE_DIR" "$BIN_DIR"

PASS=0
FAIL=0

ok() { printf '[OK]   %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf '[FAIL] %s\n' "$1" >&2; FAIL=$((FAIL+1)); }
check() {
  local desc="$1" expected="$2" actual="$3"
  if [[ "$actual" == *"$expected"* ]]; then ok "$desc"
  else fail "$desc: esperado '$expected', obtido '$actual'"; fi
}

cleanup() { rm -rf "$TMPDIR_TEST"; }
trap cleanup EXIT INT TERM

# ── fake docker (DOCKER_REAL) ─────────────────────────────────────────────────
# Só usado quando o shim passa a chamada adiante (SKIP_DOCKER_SHIM=1 ou
# comando desconhecido sem estado). Grava o que recebeu em $TMPDIR_TEST/docker.log
cat > "$BIN_DIR/docker" << 'ENDFAKE'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$TMPDIR_TEST_LOG/docker.log"
# Container declarado ausente: o shim nao pode limpar roles em nome dele.
if [[ "${1:-}" == "container" && "${2:-}" == "inspect" ]]; then
  case "${*: -1}" in
    missing_container) exit 1 ;;
    killed_container) printf 'true\n'; exit 0 ;;   # docker kill nao remove o container
    running_container) printf 'true\n'; exit 0 ;;
    *) printf 'false\n'; exit 0 ;;
  esac
fi
exit 0
ENDFAKE
# O heredoc nao expande $TMPDIR_TEST dentro — injetar via sed
sed -i "s|\$TMPDIR_TEST_LOG|$TMPDIR_TEST|g" "$BIN_DIR/docker"
chmod +x "$BIN_DIR/docker"

# ── fake psql ─────────────────────────────────────────────────────────────────
# Simula as chamadas do shim:
#   SELECT rolname FROM pg_roles  → lista fixa de roles
#   CREATE DATABASE / DROP DATABASE / DDL    → exit 0 (silencioso)
#   qualquer outra -c ou -f  → exit 0 (silencioso)
cat > "$BIN_DIR/psql" << 'ENDPSQL'
#!/usr/bin/env bash
# Detecta a query pelo ultimo argumento -c
query=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    -c) shift; query="$1";;
    *) ;;
  esac
  shift 2>/dev/null || shift
done
# Registra toda query que o shim manda ao cluster: os testes conferem tanto o
# DROP ROLE do cleanup quanto a criacao das fixtures de role no `run`.
if [[ -n "$query" ]]; then
  printf '%s\n' "$query" >> "$TMPDIR_TEST_LOG/psql.log"
fi
if printf '%s' "$query" | grep -qi "rolname"; then
  printf 'postgres\n'
  printf 'supabase_admin\n'
fi
exit 0
ENDPSQL
sed -i "s|\$TMPDIR_TEST_LOG|$TMPDIR_TEST|g" "$BIN_DIR/psql"
chmod +x "$BIN_DIR/psql"

export PATH="$BIN_DIR:$PATH"

# Variaveis de ambiente do shim
export DOCKER_REAL="$BIN_DIR/docker"
export POSTGRES_SERVICE_HOST="127.0.0.1"
export POSTGRES_SERVICE_PORT="5432"
export POSTGRES_SERVICE_PASS="testpass"
export POSTGRES_SERVICE_USER="postgres"
export DOCKER_SHIM_STATE_DIR="$STATE_DIR"

# ── 1. docker run --name ──────────────────────────────────────────────────────
out="$("$SHIM" run --name my_container postgres:17-alpine)"
check "run: retorna shimid" "shimid_my_container" "$out"
[[ -f "$STATE_DIR/my_container.db" ]] \
  && ok "run: cria arquivo de estado .db" \
  || fail "run: nao criou arquivo de estado .db"
db_name="$(cat "$STATE_DIR/my_container.db")"
check "run: nome sanitizado comeca com shim_" "shim_" "$db_name"

# ── 2. docker logs ────────────────────────────────────────────────────────────
logs_out="$("$SHIM" logs my_container)"
check "logs: emite 'database system is ready'" "database system is ready to accept connections" "$logs_out"
check "logs: emite texto de initdb" "PostgreSQL init process complete" "$logs_out"

# ── 3. docker exec ... psql ───────────────────────────────────────────────────
# Deve passar o psql apontando para o DB do shim; exit 0
"$SHIM" exec -i my_container psql -c "SELECT 1;" \
  && ok "exec psql: sai com 0" \
  || fail "exec psql: saiu com erro"

# ── 4. docker exec comando nao-psql → erro ────────────────────────────────────
if "$SHIM" exec -i my_container bash -c "echo x" 2>/dev/null; then
  fail "exec nao-psql: devia falhar"
else
  ok "exec nao-psql: falha esperada"
fi

# ── 5. docker rm ─────────────────────────────────────────────────────────────
"$SHIM" rm -f my_container \
  && ok "rm: sai com 0" \
  || fail "rm: saiu com erro"
[[ ! -f "$STATE_DIR/my_container.db" ]] \
  && ok "rm: remove arquivo de estado .db" \
  || fail "rm: nao removeu arquivo de estado .db"

# ── 5b. docker rm de container CRIADO FORA do shim (SKIP_DOCKER_SHIM=1) ───────
# E47: esses contratos criam `anon`/`authenticated`/`service_role` de fixture no
# init, e role vive no catalogo do cluster compartilhado -- nao no container. O rm
# do dono e o unico ponto em que ninguem mais usa as roles, entao o shim desfaz o
# efeito global antes de delegar. Sem isso o proximo `CREATE ROLE anon` morre com
# `role "anon" already exists` (run 49680710644).
>"$TMPDIR_TEST/psql.log"
"$SHIM" rm -f real_skip_container \
  && ok "rm sem estado: sai com 0" \
  || fail "rm sem estado: saiu com erro"
for role in anon authenticated service_role; do
  grep -q "DROP ROLE IF EXISTS \"$role\"" "$TMPDIR_TEST/psql.log" \
    && ok "rm sem estado: remove a role de fixture $role" \
    || fail "rm sem estado: nao removeu a role de fixture $role"
done
grep -q "rm -f real_skip_container" "$TMPDIR_TEST/docker.log" \
  && ok "rm sem estado: delega o rm ao DOCKER_REAL" \
  || fail "rm sem estado: nao delegou o rm"

# Container que nao existe: nada a limpar, e o rm ainda vai ao real.
>"$TMPDIR_TEST/psql.log"
"$SHIM" rm -f missing_container 2>/dev/null || true
[[ ! -s "$TMPDIR_TEST/psql.log" ]] \
  && ok "rm de container inexistente: nao mexe em roles" \
  || fail "rm de container inexistente: mexeu em roles"

# Container apenas parado (container kill, nao removido) com `rm -f`: o dono
# remove o container, entao a limpeza das roles ali e o caso esperado -- o que
# nao pode acontecer e `docker kill` sozinho (teste abaixo).
>"$TMPDIR_TEST/psql.log"
"$SHIM" rm -f killed_container 2>/dev/null || true
grep -q 'DROP ROLE IF EXISTS "anon"' "$TMPDIR_TEST/psql.log" \
  && ok "rm -f de container existente: limpa as roles (o container sai do cluster)" \
  || fail "rm -f de container existente: nao limpou as roles"

# `DROP ROLE` nao tem `CASCADE` na gramatica do PostgreSQL: com ele o comando
# devolve `syntax error at or near "CASCADE"` e sai 1, o role sobrevive e o
# proximo contrato morre em `role "anon" already exists`. Como o psql deste
# harness e um dublê que so registra a query, a assercao acima passava com o
# SQL invalido -- por isso a forma precisa ser conferida aqui.
! grep -qi 'DROP ROLE[^;]*CASCADE' "$TMPDIR_TEST/psql.log" \
  && ok "rm -f: DROP ROLE sem CASCADE (CASCADE seria erro de sintaxe)" \
  || fail "rm -f: DROP ROLE com CASCADE -- SQL invalido, o role nao cai"

# `docker rm` sem -f num container rodando nao remove nada: as roles ficam.
>"$TMPDIR_TEST/psql.log"
"$SHIM" rm running_container 2>/dev/null || true
[[ ! -s "$TMPDIR_TEST/psql.log" ]] \
  && ok "rm sem -f de container rodando: nao mexe em roles" \
  || fail "rm sem -f de container rodando: mexeu em roles"

# ── 6. docker logs de container sem estado → passa pro real ───────────────────
>"$TMPDIR_TEST/docker.log"
"$SHIM" logs unknown_container 2>/dev/null || true
[[ -f "$TMPDIR_TEST/docker.log" ]] \
  && ok "logs container desconhecido: delega ao DOCKER_REAL" \
  || fail "logs container desconhecido: nao delegou"

# ── 7. docker pull → exit 0 sem chamar o real ─────────────────────────────────
>"$TMPDIR_TEST/docker.log"
"$SHIM" pull postgres:17-alpine \
  && ok "pull: sai com 0" \
  || fail "pull: saiu com erro"
# pull nao deve chamar DOCKER_REAL
if [[ -s "$TMPDIR_TEST/docker.log" ]]; then
  fail "pull: chamou DOCKER_REAL indevidamente"
else
  ok "pull: nao chamou DOCKER_REAL"
fi

# ── 8. docker tag → exit 0 sem chamar o real ─────────────────────────────────
>"$TMPDIR_TEST/docker.log"
"$SHIM" tag postgres:17-alpine local/test:latest \
  && ok "tag: sai com 0" \
  || fail "tag: saiu com erro"
if [[ -s "$TMPDIR_TEST/docker.log" ]]; then
  fail "tag: chamou DOCKER_REAL indevidamente"
else
  ok "tag: nao chamou DOCKER_REAL"
fi

# ── 8b. run garante as roles de fixture antes do snapshot ────────────────────
# E47: roles sao do CLUSTER, nao do banco. Se outro contrato ja criou `anon`
# (ou o SKIP_DOCKER_SHIM=1 de uma rodada anterior), o `CREATE ROLE anon` do
# pre.sql morre com `role "anon" already exists` (run 49884748443, job
# 153729555916, passo "Provar guard canonico de gamificacao"). O shim cria as
# tres antes de fotografar os roles, entao o CREATE ROLE dos contratos e no-op
# e elas ficam fora do que o cleanup derruba.
>"$TMPDIR_TEST/psql.log"
"$SHIM" run --name run-garante-fixture postgres:17-alpine >/dev/null 2>&1 || true
for role in anon authenticated service_role; do
  grep -q "rolname = '$role'" "$TMPDIR_TEST/psql.log" \
    && ok "run: garante fixture '$role' antes do snapshot" \
    || fail "run: nao garantiu a fixture '$role' (CREATE ROLE anon do pre.sql quebraria)"
done
"$SHIM" rm -f run-garante-fixture >/dev/null 2>&1 || true

# ── 9. docker image inspect → exit 0 ──────────────────────────────────────────
"$SHIM" image inspect postgres:17-alpine \
  && ok "image inspect: sai com 0" \
  || fail "image inspect: saiu com erro"

# ── 10. SKIP_DOCKER_SHIM=1 → passa tudo pro real ─────────────────────────────
>"$TMPDIR_TEST/docker.log"
SKIP_DOCKER_SHIM=1 "$SHIM" ps -a 2>/dev/null || true
grep -q "ps -a" "$TMPDIR_TEST/docker.log" \
  && ok "SKIP_DOCKER_SHIM=1: delega ao DOCKER_REAL" \
  || fail "SKIP_DOCKER_SHIM=1: nao delegou ao DOCKER_REAL"

# ── 11. docker run sem --name → passa pro real ────────────────────────────────
>"$TMPDIR_TEST/docker.log"
"$SHIM" run postgres:17-alpine 2>/dev/null || true
grep -q "run postgres" "$TMPDIR_TEST/docker.log" \
  && ok "run sem --name: delega ao DOCKER_REAL" \
  || fail "run sem --name: nao delegou ao DOCKER_REAL"

# ── resultado final ───────────────────────────────────────────────────────────
printf '\n%d/%d testes passaram\n' "$PASS" "$((PASS+FAIL))"
if [[ "$FAIL" -gt 0 ]]; then
  printf '[ERRO] %d falha(s)\n' "$FAIL" >&2
  exit 1
fi
exit 0
