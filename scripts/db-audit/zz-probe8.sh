set -Eeuo pipefail
export DOCKER_SHIM_STATE_DIR=/tmp/shim-simH
rm -rf /tmp/shim-simH
export PATH="/tmp/wrapbin:$PATH"
export POSTGRES_SERVICE_HOST=localhost POSTGRES_SERVICE_PORT=55499 POSTGRES_SERVICE_USER=postgres POSTGRES_SERVICE_PASS=shim_test_password
Q() { PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "$1"; }
R() { Q "select coalesce(string_agg(rolname,','),'(vazio)') from pg_roles where rolname in ('anon','authenticated','service_role')"; }
echo "0) base: $(R)"
echo "1) external-projects-cadastro:"
bash scripts/db-audit/external-projects-cadastro.test.sh >/tmp/p8a.log 2>&1; echo "   exit=$? -> $(R)"
echo "2) secdef-guard-check:"
bash scripts/db-audit/secdef-guard-check.test.sh >/tmp/p8b.log 2>&1; echo "   exit=$? -> $(R)"; tail -2 /tmp/p8b.log
echo "3) external-projetos-ecossistema:"
bash scripts/db-audit/external-projetos-ecossistema.test.sh >/tmp/p8c.log 2>&1; echo "   exit=$? -> $(R)"
