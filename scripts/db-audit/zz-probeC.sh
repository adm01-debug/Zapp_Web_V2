export DOCKER_SHIM_STATE_DIR=/tmp/shim-simN
rm -rf /tmp/shim-simN
export PATH="/tmp/wrapbin:$PATH"
export POSTGRES_SERVICE_HOST=localhost POSTGRES_SERVICE_PORT=55499 POSTGRES_SERVICE_USER=postgres POSTGRES_SERVICE_PASS=shim_test_password
Q() { PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "$1"; }
R() { Q "select coalesce(string_agg(rolname,','),'(vazio)') from pg_roles where rolname in ('anon','authenticated','service_role')"; }
Q "DROP ROLE IF EXISTS anon; DROP ROLE IF EXISTS authenticated; DROP ROLE IF EXISTS service_role;" >/dev/null 2>&1
boot() {
  name="$1"
  docker run --rm -d --name "$name" -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null
  echo "  apos run $name: state=$(ls /tmp/shim-simN | tr '\n' ' ') roles=$(R)"
}
boot c1
Q "CREATE ROLE anon NOLOGIN" >/dev/null
echo "  anon criado: $(R)"
docker rm -f -v c1 >/dev/null 2>&1
echo "  apos rm c1: $(R)"
boot c2
echo "  snapshot c2 tem anon? $(grep -cxE 'anon' /tmp/shim-simN/c2.roles || echo 0)"
