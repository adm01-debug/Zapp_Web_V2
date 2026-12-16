export DOCKER_SHIM_STATE_DIR=/tmp/shim-simT
rm -rf /tmp/shim-simT
export PATH="/tmp/wrapbin:$PATH"
export POSTGRES_SERVICE_HOST=localhost POSTGRES_SERVICE_PORT=55499 POSTGRES_SERVICE_USER=postgres POSTGRES_SERVICE_PASS=shim_test_password
Q() { PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "$1"; }
R() { Q "select coalesce(string_agg(rolname,','),'(vazio)') from pg_roles where rolname in ('anon','authenticated','service_role')"; }
Q "DROP ROLE IF EXISTS anon; DROP ROLE IF EXISTS authenticated; DROP ROLE IF EXISTS service_role;" >/dev/null 2>&1
echo "0) inicial: $(R)"
bash scripts/db-audit/city-whitelist-network-policy.test.sh >/tmp/city.log 2>&1; echo "city exit=$?"
tail -3 /tmp/city.log
echo "1) apos city: $(R)  state=$(ls /tmp/shim-simT 2>/dev/null | tr '\n' ' ')"
