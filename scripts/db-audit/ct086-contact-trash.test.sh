#!/usr/bin/env bash
# CT-086 -- prova o DDL da lixeira de contatos num PostgreSQL descartavel:
#   supabase/migrations/20261213120000_ct086_lixeira_restaurar_contato.sql
#
# Prova, contra o ARQUIVO real da migration (nao uma copia):
#   1. RED -> GREEN: antes do arquivo, `restore_contact`/`restore_contacts`/
#      `list_deleted_contacts` nao existem; depois existem, SECURITY DEFINER e STABLE.
#   2. ACL: anon e PUBLIC ficam sem EXECUTE; authenticated/service_role recebem.
#   3. Comportamento: a lixeira lista so `deleted_at IS NOT NULL`, ordena por data,
#      traz quem excluiu (auditoria + profiles), filtra por busca e respeita o teto de 200.
#   4. Permissao PARIDADE com o delete: admin restaura qualquer contato; agente restaura
#      o proprio e e recusado no de outro; sem sessao ninguem restaura.
#   5. Nao apaga nada: restaurar so zera `deleted_at`; linhas ativas ficam intactas.
#   6. Reaplicavel: rodar o arquivo duas vezes nao quebra.
#
# O pre-estado (schema auth, roles da API, profiles, contacts, help de permissao e
# contact_deletion_audit) e STUB, como nos harnesses irmaos: e infraestrutura da
# plataforma anterior a migration, nao o objeto sob teste.
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration_file="$repo_root/supabase/migrations/20261213120000_ct086_lixeira_restaurar_contato.sql"
postgres_image="${CT086_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="ct086-contact-trash-test-$$"
test_password="ct086_test_only"

ADMIN_UID='aaaaaaaa-0000-0000-0000-000000000001'
AGENT_UID='bbbbbbbb-0000-0000-0000-000000000002'

cleanup() { docker rm -f -v "$container_name" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM
fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
ok() { printf '  ok: %s\n' "$1" >&2; }

psql_test() { docker exec -i "$container_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
psql_at() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }

assert_eq() {
  local got="$1" expected="$2" msg="$3"
  [[ "$got" == "$expected" ]] || fail "$msg (esperado: $expected, obtido: $got)"
  ok "$msg"
}

# Executa como o papel authenticated REAL, com a claim do usuario no bloco.
as_user() {
  local uid="$1" sql="$2"
  psql_at <<SQL
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='$uid';
$sql;
COMMIT;
SQL
}

expect_error() {
  local uid="$1" sql="$2" trecho="$3" msg="$4"
  local out
  if out=$(as_user "$uid" "$sql" 2>&1); then
    fail "$msg (nao houve erro)"
  fi
  grep -qi "$trecho" <<<"$out" || fail "$msg (erro inesperado: $out)"
  ok "$msg"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration_file" ]] || fail "migration ausente: $migration_file"

start_postgres() {
  for attempt in 1 2 3; do
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
    docker run -d --name "$container_name" -e POSTGRES_PASSWORD="$test_password" "$postgres_image" >/dev/null || continue
    for _ in $(seq 1 20); do
      if docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
        sleep 1
        docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1 && return 0
      fi
      sleep 1
    done
  done
  return 1
}
start_postgres || fail 'PostgreSQL de teste nao iniciou'

# -- pre-estado da plataforma ---------------------------------------------------
psql_test >/dev/null <<SQL
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
\$\$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;

CREATE TABLE public.profiles (id uuid PRIMARY KEY, full_name text);
CREATE TABLE public.contacts (
  id uuid PRIMARY KEY,
  name text,
  phone text,
  email text,
  contact_type text,
  company text,
  assigned_to uuid,
  queue_id uuid,
  avatar_url text,
  deleted_at timestamptz
);
CREATE TABLE public.contact_deletion_audit (
  id bigserial PRIMARY KEY,
  contact_id uuid,
  deleted_at_from timestamptz,
  deleted_at_to timestamptz,
  performed_by uuid,
  performed_at timestamptz DEFAULT now()
);

-- Helpers de permissao no MESMO contrato das versoes vigentes (5 args, admin=booleano).
CREATE FUNCTION public.get_visible_agent_ids(p_user uuid) RETURNS SETOF uuid
  LANGUAGE sql STABLE AS \$\$ SELECT p_user::uuid \$\$;
CREATE FUNCTION public.get_profile_id_for_user(p_user uuid) RETURNS uuid
  LANGUAGE sql STABLE AS \$\$ SELECT p_user::uuid \$\$;
CREATE FUNCTION public.is_admin_or_supervisor(p_user uuid) RETURNS boolean
  LANGUAGE sql STABLE AS \$\$ SELECT p_user = '$ADMIN_UID'::uuid \$\$;
CREATE FUNCTION public.can_edit_contact(
  p_assigned_to uuid, p_queue_id uuid, p_visible uuid[], p_profile uuid, p_admin boolean
) RETURNS boolean LANGUAGE sql IMMUTABLE AS \$\$
  SELECT coalesce(p_admin, false) OR (p_assigned_to IS NOT DISTINCT FROM p_profile)
\$\$;
GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_visible_agent_ids(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_profile_id_for_user(uuid) TO authenticated;

INSERT INTO public.profiles (id, full_name) VALUES
  ('$ADMIN_UID', 'Admin Teste'),
  ('$AGENT_UID', 'Agente Teste');
SQL

# -- 1. RED: sem a migration as funcoes nao existem -------------------------------
assert_eq "$(psql_at -c "SELECT to_regprocedure('public.restore_contact(uuid)') IS NULL")" "t" \
  'RED: restore_contact nao existe antes da migration'
assert_eq "$(psql_at -c "SELECT to_regprocedure('public.list_deleted_contacts(text,integer,integer)') IS NULL")" "t" \
  'RED: list_deleted_contacts nao existe antes da migration'

# -- 2. GREEN: aplica o arquivo real ---------------------------------------------
printf '  aplicando %s\n' "$(basename "$migration_file")" >&2
psql_test < "$migration_file" >/dev/null
assert_eq "$(psql_at -c "SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('restore_contact','restore_contacts','list_deleted_contacts')")" "3" \
  'GREEN: as tres funcoes existem depois da migration'
assert_eq "$(psql_at -c "SELECT bool_and(prosecdef) FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('restore_contact','restore_contacts','list_deleted_contacts')")" "t" \
  'as tres funcoes sao SECURITY DEFINER (a lixeira precisa furar a policy de SELECT)'
assert_eq "$(psql_at -c "SELECT provolatile FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='list_deleted_contacts'")" "s" \
  'list_deleted_contacts e STABLE'

# -- 3. ACL ---------------------------------------------------------------------
assert_eq "$(psql_at -c "SELECT pg_catalog.has_function_privilege('anon','public.restore_contact(uuid)','EXECUTE')")" "f" \
  'anon sem EXECUTE em restore_contact'
assert_eq "$(psql_at -c "SELECT pg_catalog.has_function_privilege('anon','public.list_deleted_contacts(text,integer,integer)','EXECUTE')")" "f" \
  'anon sem EXECUTE em list_deleted_contacts'
assert_eq "$(psql_at -c "SELECT pg_catalog.has_function_privilege('authenticated','public.restore_contacts(uuid[])','EXECUTE')")" "t" \
  'authenticated com EXECUTE em restore_contacts'
assert_eq "$(psql_at -c "SELECT coalesce(bool_or(a.grantee = 0), false)::text FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a WHERE p.oid = 'public.restore_contact(uuid)'::regprocedure")" "false" \
  'PUBLIC sem EXECUTE em restore_contact'

# -- 4. Dados de trabalho -------------------------------------------------------
psql_test >/dev/null <<SQL
INSERT INTO public.contacts (id, name, phone, email, company, assigned_to, deleted_at) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Ana Souza',  '11999990001', 'ana@x.com',  'Promo', '$AGENT_UID', now() - interval '1 hour'),
  ('22222222-2222-2222-2222-222222222222', 'Bruno Lima', '11999990002', 'bruno@x.com','Promo', '$ADMIN_UID', now() - interval '2 hour'),
  ('33333333-3333-3333-3333-333333333333', 'Carla Ativa','11999990003', NULL,         'Outra', '$AGENT_UID', NULL),
  ('44444444-4444-4444-4444-444444444444', 'Davi Agente','11999990004', NULL,         NULL,    '$AGENT_UID', now() - interval '3 hour');
INSERT INTO public.contact_deletion_audit (contact_id, deleted_at_from, deleted_at_to, performed_by) VALUES
  ('11111111-1111-1111-1111-111111111111', now() - interval '1 hour', now() - interval '1 hour', '$ADMIN_UID');
SQL

# Lista: so lixeira, ordenada por deleted_at DESC, com autor da exclusao.
assert_eq "$(as_user "$ADMIN_UID" 'SELECT string_agg(name, chr(44) ORDER BY deleted_at DESC) FROM public.list_deleted_contacts()')" \
  'Ana Souza,Bruno Lima,Davi Agente' \
  'admin ve os tres contatos da lixeira, do mais recente ao mais antigo'
assert_eq "$(as_user "$ADMIN_UID" 'SELECT count(*) FROM public.list_deleted_contacts()')" "3" \
  'a lixeira nao mostra contato ativo'
assert_eq "$(as_user "$ADMIN_UID" "SELECT deleted_by_name FROM public.list_deleted_contacts() WHERE name='Ana Souza'")" "Admin Teste" \
  'a lixeira mostra quem excluiu (auditoria + profiles)'
assert_eq "$(as_user "$ADMIN_UID" "SELECT string_agg(name, ',') FROM public.list_deleted_contacts(p_search => 'bru')")" "Bruno Lima" \
  'busca por nome filtra a lixeira'
assert_eq "$(as_user "$ADMIN_UID" "SELECT count(*) FROM public.list_deleted_contacts(p_limit => 0)")" "1" \
  'p_limit 0 e elevado ao minimo de 1'
assert_eq "$(as_user "$ADMIN_UID" "SELECT count(*) FROM public.list_deleted_contacts(p_limit => 5000)")" "3" \
  'p_limit acima do teto continua funcionando (teto 200)'

# Permissao de listagem: agente comum nao abre a lixeira.
expect_error "$AGENT_UID" 'SELECT count(*) FROM public.list_deleted_contacts()' \
  'admin ou supervisor' 'agente comum e recusado na lixeira'

# Restauracao: admin restaura qualquer contato e o registro sai da lixeira.
assert_eq "$(as_user "$ADMIN_UID" "SELECT public.restore_contact('11111111-1111-1111-1111-111111111111')")" \
  '11111111-1111-1111-1111-111111111111' 'admin restaura um contato e recebe o id'
assert_eq "$(psql_at -c "SELECT deleted_at IS NULL FROM public.contacts WHERE id='11111111-1111-1111-1111-111111111111'")" "t" \
  'restaurar zerou deleted_at (nada foi apagado)'
assert_eq "$(as_user "$ADMIN_UID" 'SELECT count(*) FROM public.list_deleted_contacts()')" "2" \
  'o contato restaurado saiu da lixeira'

# Contato ja ativo nao e "restaurado" (nao ha o que desfazer).
expect_error "$ADMIN_UID" "SELECT public.restore_contact('33333333-3333-3333-3333-333333333333')" \
  'nao encontrado na lixeira' 'restaurar contato ativo e recusado'

# Lote: devolve quantas linhas voltaram e nao mexe em quem ja esta ativo.
assert_eq "$(as_user "$ADMIN_UID" "SELECT public.restore_contacts(ARRAY['22222222-2222-2222-2222-222222222222','33333333-3333-3333-3333-333333333333']::uuid[])")" "1" \
  'restore_contacts devolve so as linhas que realmente voltaram'
assert_eq "$(psql_at -c "SELECT count(*) FROM public.contacts WHERE deleted_at IS NULL")" "3" \
  'nenhuma linha extra foi tocada no lote'
assert_eq "$(as_user "$ADMIN_UID" "SELECT public.restore_contacts(NULL::uuid[])")" "0" \
  'lista nula devolve 0 sem erro'

# Paridade com o delete: agente restaura o proprio, nao o de outro.
psql_test >/dev/null <<SQL
UPDATE public.contacts SET deleted_at = now() WHERE id IN
  ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222');
SQL
expect_error "$AGENT_UID" "SELECT public.restore_contact('22222222-2222-2222-2222-222222222222')" \
  'nao encontrado na lixeira' 'agente nao restaura contato de outro'
assert_eq "$(psql_at -c "SELECT deleted_at IS NOT NULL FROM public.contacts WHERE id='22222222-2222-2222-2222-222222222222'")" "t" \
  'a recusa nao alterou o contato do outro'
assert_eq "$(as_user "$AGENT_UID" "SELECT public.restore_contact('11111111-1111-1111-1111-111111111111')")" \
  '11111111-1111-1111-1111-111111111111' 'agente restaura o proprio contato'

# Sem sessao: nada acontece.
psql_test >/dev/null <<SQL
UPDATE public.contacts SET deleted_at = now() WHERE id='44444444-4444-4444-4444-444444444444';
SQL
expect_error "" "SELECT public.restore_contact('44444444-4444-4444-4444-444444444444')" \
  'Sem sessao autenticada' 'sem sessao autenticada a restauracao e recusada'
expect_error "" 'SELECT count(*) FROM public.list_deleted_contacts()' \
  'Sem sessao autenticada' 'sem sessao autenticada a lixeira e recusada'

# -- 5. Reaplicavel -------------------------------------------------------------
psql_test < "$migration_file" >/dev/null
assert_eq "$(psql_at -c "SELECT count(*) FROM public.contacts WHERE deleted_at IS NOT NULL")" "2" \
  'reaplicar a migration nao altera os dados'

printf 'OK: CT-086 verde (restaurar, lote, lixeira, ACL e paridade de permissao)\n'
