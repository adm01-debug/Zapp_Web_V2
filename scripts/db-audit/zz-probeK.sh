export DOCKER_SHIM_STATE_DIR=/tmp/shim-simV
rm -rf /tmp/shim-simV
export PATH="/tmp/wrapbin:$PATH"
export POSTGRES_SERVICE_HOST=localhost POSTGRES_SERVICE_PORT=55499 POSTGRES_SERVICE_USER=postgres POSTGRES_SERVICE_PASS=shim_test_password
Q() { PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "$1"; }
R() { Q "select coalesce(string_agg(rolname,','),'(vazio)') from pg_roles where rolname in ('anon','authenticated','service_role')"; }
Q "DROP ROLE IF EXISTS anon; DROP ROLE IF EXISTS authenticated; DROP ROLE IF EXISTS service_role;" >/dev/null 2>&1
N1=prov-c1; N2=prov-c2
echo "0) $(R)"
docker run --rm -d --name $N1 -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null 2>&1
echo "1) apos run N1: $(R) snap=$(grep -cxE 'anon|authenticated|service_role' /tmp/shim-simV/$N1.roles)"
Q "CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;" >/dev/null 2>&1
echo "2) roles criados: $(R)"
docker run --rm -d --name $N2 -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null 2>&1
echo "3) apos run N2 (snapshot do N2): $(R) snap2=$(grep -cxE 'anon|authenticated|service_role' /tmp/shim-simV/$N2.roles)"
docker rm -f -v $N1 >/dev/null 2>&1
echo "4) apos rm N1: $(R)"
docker rm -f -v $N2 >/dev/null 2>&1
echo "5) apos rm N2: $(R)"
