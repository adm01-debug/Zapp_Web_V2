#!/usr/bin/env bash
# Contrato executavel da E004: os tokens do Gmail ficam fora do alcance do
# usuario comum.
#
# Antes: `authenticated` tinha SELECT na tabela `gmail_accounts` inteira, com
# `access_token_encrypted` e `refresh_token_encrypted` incluidos. A policy de
# 20260404175012 esconde a LINHA, nao a COLUNA ? qualquer GRANT/policy nova
# reabre o token.
#
# O que este teste prova, em PostgreSQL descartavel e com os papeis reais:
#   A. depois da migration, `authenticated` nao le as colunas de token;
#   B. as colunas nao sensiveis e a view `gmail_accounts_safe` seguem legiveis;
#   C. `service_role` le tudo (e assim que as edge functions pegam o token);
#   D. `anon` nao tem SELECT nenhum;
#   E. INSERT/UPDATE/DELETE de `authenticated` nao foram tocados;
#   F. o rollback restaura a ACL anterior;
#   G. reaplicar a migration nao muda nada (idempotente).

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
lote="$repo_root/supabase/migrations/20261227120000_lote_regras_de_acesso.sql"
migration="$(mktemp)"
bash "$repo_root/scripts/db-audit/parte-da-migration.sh" "$lote" GMAIL_COLUNAS > "$migration"
postgres_image="${GMAIL_TOKEN_COLUMNS_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-gmail-cols-test-$$"
tmp_dir="$(mktemp -d /tmp/zapp-v2-gmail-cols.XXXXXX)"

cleanup() {
  rm -f -- "$migration"
  case "$tmp_dir" in /tmp/zapp-v2-gmail-cols.*) rm -rf -- "$tmp_dir" ;; esac
  if [[ "$container_name" =~ ^zapp-v2-gmail-cols-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
psql_sql() { docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"; }
psql_file() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"; }

expect_value() {
  local label="$1" expected="$2" sql="$3" actual
  actual="$(psql_sql "$sql" | tail -n1)"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  printf '[PASS] %s\n' "$label"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null
ready_checks=0
for _ in $(seq 1 90); do
  if psql_sql 'SELECT 1' >/dev/null 2>&1; then
    ready_checks=$((ready_checks + 1)); (( ready_checks >= 3 )) && break
  else ready_checks=0; fi
  sleep 1
done
(( ready_checks >= 3 )) || fail 'PostgreSQL descartavel nao estabilizou'

cat > "$tmp_dir/pre.sql" <<'SQL'
do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end \$guard\$;
do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end \$guard\$;
CREATE ROLE service_role NOLOGIN BYPASSRLS;

-- Estado anterior a E004: a tabela como nasceu (20260403105341) mais as colunas
-- cifradas de 20260411014322, com o SELECT de tabela que o Supabase concede por
-- padrao aos papeis da API.
CREATE TABLE public.gmail_accounts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  email_address TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  last_sync_at TIMESTAMPTZ,
  last_error TEXT,
  access_token_encrypted BYTEA,
  refresh_token_encrypted BYTEA,
  token_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(email_address)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.gmail_accounts TO authenticated;
GRANT ALL ON public.gmail_accounts TO service_role;
-- (anon nunca teve grant na tabela)

CREATE VIEW public.gmail_accounts_safe AS
SELECT id, user_id, email_address, is_active, sync_status, last_sync_at,
       last_error, token_expires_at, created_at, updated_at
FROM public.gmail_accounts;
GRANT SELECT ON public.gmail_accounts_safe TO authenticated;

INSERT INTO public.gmail_accounts (user_id, email_address, access_token_encrypted, refresh_token_encrypted)
VALUES ('00000000-0000-0000-0000-000000000001', 'vendas@promo.test', '\x01'::bytea, '\x02'::bytea);
SQL

psql_file "$tmp_dir/pre.sql" >/dev/null

expect_value 'A0 (antes) authenticated ve a coluna de token' 't' \
  "SELECT (has_column_privilege('authenticated','public.gmail_accounts','refresh_token_encrypted','SELECT'))::boolean"

psql_file "$migration" >/dev/null

expect_value 'A1 authenticated NAO ve access_token_encrypted' 'f' \
  "SELECT (has_column_privilege('authenticated','public.gmail_accounts','access_token_encrypted','SELECT'))::boolean"
expect_value 'A2 authenticated NAO ve refresh_token_encrypted' 'f' \
  "SELECT (has_column_privilege('authenticated','public.gmail_accounts','refresh_token_encrypted','SELECT'))::boolean"
expect_value 'A3 authenticated ainda tem SELECT de tabela? nao' 'f' \
  "SELECT (has_table_privilege('authenticated','public.gmail_accounts','SELECT'))::boolean"

expect_value 'B1 authenticated le as colunas nao sensiveis' 't' \
  "SELECT bool_and(has_column_privilege('authenticated','public.gmail_accounts', c, 'SELECT')::boolean) FROM unnest(ARRAY['id','user_id','email_address','is_active','sync_status','last_sync_at','last_error','token_expires_at','created_at','updated_at']) AS c"
expect_value 'B2 a view gmail_accounts_safe segue legivel' 'vendas@promo.test' \
  "SET ROLE authenticated; SELECT email_address FROM public.gmail_accounts_safe LIMIT 1"

expect_value 'C1 service_role le o token' 't' \
  "SELECT (has_column_privilege('service_role','public.gmail_accounts','refresh_token_encrypted','SELECT'))::boolean"
expect_value 'C2 service_role le a tabela' 't' \
  "SELECT (has_table_privilege('service_role','public.gmail_accounts','SELECT'))::boolean"

expect_value 'D1 anon nao tem SELECT nenhum' 'f' \
  "SELECT (has_any_column_privilege('anon','public.gmail_accounts','SELECT'))::boolean"

expect_value 'E1 authenticated ainda insere' 't' \
  "SELECT (has_table_privilege('authenticated','public.gmail_accounts','INSERT'))::boolean"
expect_value 'E2 authenticated ainda atualiza' 't' \
  "SELECT (has_table_privilege('authenticated','public.gmail_accounts','UPDATE'))::boolean"
expect_value 'E3 authenticated ainda remove' 't' \
  "SELECT (has_table_privilege('authenticated','public.gmail_accounts','DELETE'))::boolean"

# F: rollback escrito no cabecalho da migration
cat > "$tmp_dir/rollback.sql" <<'SQL'
REVOKE SELECT (
  id, user_id, email_address, is_active, sync_status, last_sync_at,
  last_error, token_expires_at, created_at, updated_at
) ON public.gmail_accounts FROM anon, authenticated;
GRANT SELECT ON public.gmail_accounts TO anon, authenticated;
SQL
psql_file "$tmp_dir/rollback.sql" >/dev/null
expect_value 'F1 rollback devolve o SELECT de tabela' 't' \
  "SELECT (has_column_privilege('authenticated','public.gmail_accounts','refresh_token_encrypted','SELECT'))::boolean"

psql_file "$migration" >/dev/null
psql_file "$migration" >/dev/null
expect_value 'G1 reaplicar e idempotente' 'f' \
  "SELECT (has_column_privilege('authenticated','public.gmail_accounts','access_token_encrypted','SELECT'))::boolean"

printf 'OK: gmail token columns (E004)\n'
