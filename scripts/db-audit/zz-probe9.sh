export DOCKER_SHIM_STATE_DIR=/tmp/shim-simJ
rm -rf /tmp/shim-simJ
export PATH="/tmp/wrapbin:$PATH"
export POSTGRES_SERVICE_HOST=localhost POSTGRES_SERVICE_PORT=55499 POSTGRES_SERVICE_USER=postgres POSTGRES_SERVICE_PASS=shim_test_password
Q() { PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "$1"; }
R() { Q "select coalesce(string_agg(rolname,','),'(vazio)') from pg_roles where rolname in ('anon','authenticated','service_role')"; }
Q "DROP ROLE IF EXISTS anon; DROP ROLE IF EXISTS authenticated; DROP ROLE IF EXISTS service_role;" >/dev/null 2>&1
echo "0) $(R)"
bash scripts/db-audit/city-whitelist-network-policy.test.sh >/tmp/p9a.log 2>&1; echo "1) city exit=$? -> $(R)"
bash scripts/db-audit/external-projects-cadastro.test.sh >/tmp/p9b.log 2>&1; echo "2) cadastro exit=$? -> $(R)"
bash scripts/db-audit/secdef-guard-check.test.sh >/tmp/p9c.log 2>&1; echo "3) secdef exit=$? -> $(R)"; grep -m1 ERROR /tmp/p9c.log
