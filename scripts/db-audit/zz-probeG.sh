export DOCKER_SHIM_STATE_DIR=/tmp/shim-simR
rm -rf /tmp/shim-simR
export PATH="/tmp/wrapbin:$PATH"
export POSTGRES_SERVICE_HOST=localhost POSTGRES_SERVICE_PORT=55499 POSTGRES_SERVICE_USER=postgres POSTGRES_SERVICE_PASS=shim_test_password
Q() { PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "$1"; }
Q "DROP ROLE IF EXISTS anon" >/dev/null 2>&1
docker run --rm -d --name c1 -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null 2>&1
Q "CREATE ROLE anon NOLOGIN" >/dev/null
echo "1) anon=$(Q "select count(*) from pg_roles where rolname='anon'") snap=$(grep -cxE 'anon' /tmp/shim-simR/c1.roles) hasstate=$( [ -f /tmp/shim-simR/c1.roles ] && echo sim )"
docker rm -f -v c1 >/dev/null 2>&1
echo "2) apos rm: anon=$(Q "select count(*) from pg_roles where rolname='anon'") state=$(ls /tmp/shim-simR 2>/dev/null | tr '\n' ' ')"
grep -c "rm" /tmp/shimcalls.log
