export DOCKER_SHIM_STATE_DIR=/tmp/shim-simP
rm -rf /tmp/shim-simP
export PATH="/tmp/wrapbin:$PATH"
export POSTGRES_SERVICE_HOST=localhost POSTGRES_SERVICE_PORT=55499 POSTGRES_SERVICE_USER=postgres POSTGRES_SERVICE_PASS=shim_test_password
Q() { PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "$1"; }
R() { Q "select coalesce(string_agg(rolname,','),'(vazio)') from pg_roles where rolname in ('anon','authenticated','service_role')"; }
Q "DROP ROLE IF EXISTS anon; DROP ROLE IF EXISTS authenticated; DROP ROLE IF EXISTS service_role;" >/dev/null 2>&1
docker run --rm -d --name c1 -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null 2>&1
sleep 7
echo "1) run + wait 7s: $(R)"
Q "CREATE ROLE anon NOLOGIN" >/dev/null
echo "2) anon criado: $(R)"
docker rm -f -v c1 >/dev/null 2>&1
echo "3) apos rm: $(R)"
