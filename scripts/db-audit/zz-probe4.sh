set -Eeuo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
source <(sed -n '28,195p' "$HERE/city-whitelist-network-policy.test.sh" | sed 's|"\$(dirname "\${BASH_SOURCE\[0\]}")/../.."|"'$HERE'/../.."|')
export DOCKER_SHIM_STATE_DIR=/tmp/shim-simA
rm -rf /tmp/shim-simA /tmp/shim-simA.released
export POSTGRES_SERVICE_HOST=localhost POSTGRES_SERVICE_PORT=55499 POSTGRES_SERVICE_USER=postgres POSTGRES_SERVICE_PASS=shim_test_password
export PATH="/tmp/wrapbin:$PATH"
Q() { PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "$1"; }
Q "DROP ROLE IF EXISTS anon; DROP ROLE IF EXISTS authenticated; DROP ROLE IF EXISTS service_role;" >/dev/null 2>&1
/usr/bin/docker rm -f fora-y >/dev/null 2>&1 || true
/usr/bin/docker run --rm -d --name fora-y -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null 2>&1
sleep 5
boot_container "$main_container"
echo "### snapshot tem anon? $(grep -c '^anon$' "$DOCKER_SHIM_STATE_DIR/$main_container.roles" || true) de $(wc -l < "$DOCKER_SHIM_STATE_DIR/$main_container.roles")"
psql_file "$base_migration"; psql_file "$migration"
echo "### antes: $(Q "select string_agg(rolname,',') from pg_roles where rolname in ('anon','authenticated','service_role')")"
docker rm -f -v "$main_container" >/dev/null 2>&1 || true
echo "### depois: $(Q "select string_agg(rolname,',') from pg_roles where rolname in ('anon','authenticated','service_role')")"
/usr/bin/docker rm -f fora-y >/dev/null 2>&1 || true
