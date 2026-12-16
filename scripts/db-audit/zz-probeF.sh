export DOCKER_SHIM_STATE_DIR=/tmp/shim-simQ
rm -rf /tmp/shim-simQ
export PATH="/tmp/wrapbin:$PATH"
export POSTGRES_SERVICE_HOST=localhost POSTGRES_SERVICE_PORT=55499 POSTGRES_SERVICE_USER=postgres POSTGRES_SERVICE_PASS=shim_test_password
Q() { PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "$1"; }
Q "DROP ROLE IF EXISTS anon" >/dev/null 2>&1
docker run --rm -d --name c1 -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null 2>&1
Q "CREATE ROLE anon NOLOGIN" >/dev/null
echo "antes: $(Q "select count(*) from pg_roles where rolname='anon'") snap=$(grep -cxE 'anon' /tmp/shim-simQ/c1.roles)"
BASH_XTRACEFD=9 bash -x scripts/db-audit/docker-shim rm -f -v c1 9>/tmp/shimtrace.log >/dev/null 2>&1
echo "depois: $(Q "select count(*) from pg_roles where rolname='anon'")"
grep -nE "comm -23|DROP ROLE|old=|cur=" /tmp/shimtrace.log | head -5
sed -n "$(grep -n 'comm -23' /tmp/shimtrace.log | head -1 | cut -d: -f1),+4p" /tmp/shimtrace.log
