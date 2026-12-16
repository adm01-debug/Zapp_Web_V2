set -Eeuo pipefail
S=/tmp/shim-simB
rm -rf $S
export PATH="/tmp/wrapbin:$PATH"
export DOCKER_SHIM_STATE_DIR=$S
export POSTGRES_SERVICE_HOST=localhost POSTGRES_SERVICE_PORT=55499 POSTGRES_SERVICE_USER=postgres POSTGRES_SERVICE_PASS=shim_test_password
Q() { PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "$1"; }
Q "DROP ROLE IF EXISTS anon" >/dev/null 2>&1
Q "CREATE ROLE anon NOLOGIN" >/dev/null
echo "antes: $(Q "select count(*) from pg_roles where rolname='anon'")"
docker run --rm -d --name zzp -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null
echo "snapshot: $(cat $S/zzp.roles | tr '\n' ' ')"
docker rm -f -v zzp >/dev/null 2>&1 || true
echo "depois: $(Q "select count(*) from pg_roles where rolname='anon'")"
