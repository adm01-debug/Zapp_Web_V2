export DOCKER_SHIM_STATE_DIR=/tmp/shim-simM
rm -rf /tmp/shim-simM
export PATH="/tmp/wrapbin:$PATH"
export POSTGRES_SERVICE_HOST=localhost POSTGRES_SERVICE_PORT=55499 POSTGRES_SERVICE_USER=postgres POSTGRES_SERVICE_PASS=shim_test_password
Q() { PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "$1"; }
R() { Q "select coalesce(string_agg(rolname,','),'(vazio)') from pg_roles where rolname in ('anon','authenticated','service_role')"; }
dump() { for f in /tmp/shim-simM/*.roles; do echo "   $f: $(grep -cE '^(anon|authenticated|service_role)$' "$f")"; done; }
Q "DROP ROLE IF EXISTS anon; DROP ROLE IF EXISTS authenticated; DROP ROLE IF EXISTS service_role;" >/dev/null 2>&1
bash scripts/db-audit/city-whitelist-network-policy.test.sh > /tmp/pB.log 2>&1
echo "roles depois: $(R)"
dump
grep -nE "CREATE ROLE|DROP ROLE" /tmp/pB.log | head -3
