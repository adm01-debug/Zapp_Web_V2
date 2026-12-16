set -Eeuo pipefail
S=/tmp/shim-simC
rm -rf $S
export PATH="/tmp/wrapbin:$PATH"
export DOCKER_SHIM_STATE_DIR=$S
export POSTGRES_SERVICE_HOST=localhost POSTGRES_SERVICE_PORT=55499 POSTGRES_SERVICE_USER=postgres POSTGRES_SERVICE_PASS=shim_test_password
Q() { PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "$1"; }
R() { Q "select coalesce(string_agg(rolname,','),'(vazio)') from pg_roles where rolname in ('anon','authenticated','service_role')"; }
/usr/bin/docker rm -f fora-z >/dev/null 2>&1 || true
/usr/bin/docker run --rm -d --name fora-z -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null 2>&1
sleep 6
echo "roles no cluster logo apos fora-z: $(R)"
Q "DROP ROLE IF EXISTS anon; DROP ROLE IF EXISTS authenticated; DROP ROLE IF EXISTS service_role;" >/dev/null 2>&1
echo "apagadas: $(R)"
docker run --rm -d --name zzq -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null
grep -cE '^(anon|authenticated|service_role)$' $S/zzq.roles || true
Q "CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;" >/dev/null
echo "recriadas: $(R)"
docker rm -f -v zzq >/dev/null 2>&1 || true
echo "depois do rm via shim: $(R)"
/usr/bin/docker rm -f fora-z >/dev/null 2>&1 || true
