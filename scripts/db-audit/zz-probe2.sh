set -Eeuo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
source <(sed -n '28,195p' "$HERE/city-whitelist-network-policy.test.sh" | sed 's|"\$(dirname "\${BASH_SOURCE\[0\]}")/../.."|"'$HERE'/../.."|')
echo "repo_root=$repo_root"; ls -la "$repo_root/supabase/migrations/20261004182245_resolve_network_policy_rpc.sql"
boot_container "$main_container"
echo "### roles depois do 1o boot:"; PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "select string_agg(rolname,',') from pg_roles where rolname in ('anon','authenticated','service_role')"
psql_file "$base_migration"
psql_file "$migration"
echo "### roles depois das migrations:"; PGPASSWORD=shim_test_password psql -h localhost -p 55499 -U postgres -d postgres -tAc "select string_agg(rolname,',') from pg_roles where rolname in ('anon','authenticated','service_role')"
docker rm -f -v "$main_container" >/dev/null 2>&1 || true
