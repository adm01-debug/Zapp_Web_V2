set -Eeuo pipefail
export DOCKER_SHIM_STATE_DIR=/tmp/shim-simF
rm -rf /tmp/shim-simF
export PATH="/tmp/wrapbin:$PATH"
export POSTGRES_SERVICE_HOST=localhost POSTGRES_SERVICE_PORT=55499 POSTGRES_SERVICE_USER=postgres POSTGRES_SERVICE_PASS=shim_test_password
Q() { PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "$1"; }
R() { Q "select coalesce(string_agg(rolname,','),'(vazio)') from pg_roles where rolname in ('anon','authenticated','service_role')"; }
CLEAN="DROP ROLE IF EXISTS anon; DROP ROLE IF EXISTS authenticated; DROP ROLE IF EXISTS service_role;"
Q "$CLEAN" >/dev/null 2>&1
/usr/bin/docker run --rm -d --name fv -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null 2>&1
sleep 6
echo "logo apos fv: $(R)"
Q "$CLEAN" >/dev/null 2>&1
docker run --rm -d --name ct3 -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null
echo "snapshot ct3: $(grep -cE '^(anon|authenticated|service_role)$' /tmp/shim-simF/ct3.roles || echo 0)"
Q "CREATE ROLE anon LOGIN PASSWORD 'x'; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;" >/dev/null
echo "antes do rm: $(R)"
docker rm -f -v ct3 >/dev/null 2>&1
echo "depois do rm: $(R)"
/usr/bin/docker rm -f fv >/dev/null 2>&1 || true
