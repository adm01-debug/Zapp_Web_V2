export DOCKER_SHIM_STATE_DIR=/tmp/shim-simU
rm -rf /tmp/shim-simU
export PATH="/tmp/wrapbin:$PATH"
export POSTGRES_SERVICE_HOST=localhost POSTGRES_SERVICE_PORT=55499 POSTGRES_SERVICE_USER=postgres POSTGRES_SERVICE_PASS=shim_test_password
Q() { PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "$1"; }
Q "DROP ROLE IF EXISTS anon; DROP ROLE IF EXISTS authenticated; DROP ROLE IF EXISTS service_role;" >/dev/null 2>&1
bash scripts/db-audit/city-whitelist-network-policy.test.sh >/tmp/city2.log 2>&1
echo "roles na hora da mutacao: $(grep -nE 'role .* already exists|MUTA|anon' /tmp/city2.log | head -3)"
grep -nE "rm \|docker-shim:|DROP ROLE" /tmp/shimtrace.log 2>/dev/null | head -3
echo "--- quantos rm no log de calls (ultimos):"
tail -40 /tmp/shimcalls.log | grep -c "CALL: rm"
