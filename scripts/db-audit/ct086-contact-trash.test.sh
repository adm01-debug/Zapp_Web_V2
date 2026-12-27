#!/usr/bin/env bash
# CT-086 -- prova o DDL da lixeira de contatos num PostgreSQL descartavel:
#   supabase/migrations/20261213173000_ct086_lixeira_de_contatos.sql
#   supabase/migrations/20261219120000_ct086_desliga_expurgo_lixeira_contatos.sql
#
# A feature foi entregue em 13/12/2026 sem prova de banco (os testes de
# src/services/__tests__ cobrem o SERVICO, nao a migration). Este harness aplica os dois
# ARQUIVOS versionados, em ordem, contra PostgreSQL 17 descartavel, e prova:
#   1. RED -> GREEN: as quatro funcoes nao existem antes e existem depois.
#   2. Autorizacao declarada: SECURITY DEFINER onde precisa, STABLE/ IMMUTABLE corretos.
#   3. ACL: anon e PUBLIC sem EXECUTE; authenticated com EXECUTE.
#   4. Retencao DESLIGADA: contact_trash_purge_after devolve NULL sempre (decisao do dono,
#      15/12/2026: nada e apagado). A coluna existe porque o contrato da lista nao mudou.
#   5. Lista: so soft-deleted, do mais recente ao mais antigo, filtrada pelo predicado
#      de permissao do delete (agente nao ve contato fora do alcance), busca e teto 500;
#      purge_after/days_left vem NULL -- nenhum cliente calcula "faltam 0 dias".
#   6. Restauracao: zera deleted_at (nada e apagado), respeita o mesmo predicado e
#      recusa quando nada e restaurado.
#   7. Expurgo definitivo DESLIGADO: purge_contacts recusa sempre (feature_not_supported),
#      para admin, para agente e para contato vencido, SEM tocar em contacts nem nas
#      tabelas copilot_* -- nem chamando NULL::uuid[].
#   8. Reaplicavel: rodar os dois arquivos duas vezes nao quebra e nao altera dado.
#
# O pre-estado (schema auth, roles da API, profiles, contacts, contact_deletion_audit,
# tabelas de copilot e helpers de permissao) e STUB: infraestrutura da plataforma
# anterior a migration, nao o objeto sob teste.
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration_file="$repo_root/supabase/migrations/20261213173000_ct086_lixeira_de_contatos.sql"
off_migration_file="$repo_root/supabase/migrations/20261219120000_ct086_desliga_expurgo_lixeira_contatos.sql"
postgres_image="${CT086_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="ct086-contact-trash-sem-expurgo-test-$$"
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
# Contrato da LIXEIRA de contatos (CT-086): listar, restaurar e expurgar.
#
# Cobre as 4 funcoes entregues por supabase/migrations/20261213173000_ct086_lixeira_de_contatos.sql:
#   public.contact_trash_purge_after(timestamptz)  -> prazo unico de retencao (30 dias)
#   public.contacts_trash(text, integer, integer)  -> lista da lixeira com dias restantes
#   public.restore_contacts(uuid[])                -> volta o contato (deleted_at = NULL)
#   public.purge_contacts(uuid[])                  -> expurgo definitivo (admin/supervisor + 30 dias)
#
# Regras de negocio verificadas:
#   * quem podia excluir pode restaurar (mesmo predicado can_edit_contact), nem mais nem menos;
#   * a lista nunca vaza contato fora do alcance do agente;
#   * expurgo definitivo exige admin/supervisor e 30 dias completos de lixeira;
#   * expurgo apaga as linhas de copilot_* do contato antes de apagar o contato;
#   * expurgo com vinculo remanescente falha com foreign_key_violation (nao apaga pela metade);
#   * as 4 funcoes sao negadas para anon e para PUBLIC, liberadas para authenticated.
#
# A migration e aplicada a partir do proprio arquivo versionado, sobre um PostgreSQL
# descartavel, com as roles reais (authenticated/anon/service_role) e auth.uid() lendo
# o claim 'sub'. Os predicados auxiliares (can_edit_contact, get_visible_agent_ids,
# get_profile_id_for_user, is_admin_or_supervisor) sao stubs com o MESMO contrato que a
# migration chama — o alvo do teste e o CT-086, nao a aritmetica de permissao deles.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261213173000_ct086_lixeira_de_contatos.sql"
postgres_image="${CT086_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-ct086-contact-trash-$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-ct086-contact-trash-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() {
  printf '[FAIL] %s\n' "$1" >&2
  exit 1
}

pass() {
  printf '[PASS] %s\n' "$1"
}

psql_sql() {
  docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"
}

psql_file() {
  docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"
}

expect_value() {
  local label="$1" expected="$2" sql="$3" actual
  actual="$(psql_sql "$sql" | tail -n1)"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  pass "$label"
}

expect_ok() {
  local label="$1" sql="$2"
  psql_sql "$sql" >/dev/null || fail "$label: deveria ter sucesso"
}

expect_error() {
  local label="$1" expected_msg="$2" sql="$3" output rc
  if output="$(psql_sql "$sql" 2>&1)"; then
    fail "$label: deveria ter falhado, mas passou"
  else
    rc=$?
  fi
  [[ "$rc" -ne 0 ]] || fail "$label: codigo de saida deveria ser diferente de zero"
  case "$output" in
    *"$expected_msg"*) ;;
    *) fail "$label: mensagem '$expected_msg' ausente na saida: $(printf '%s' "$output" | tr '\n' ' ')" ;;
  esac
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration_file" ]] || fail "migration ausente: $migration_file"
[[ -f "$off_migration_file" ]] || fail "migration ausente: $off_migration_file"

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
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null

ready_checks=0
for _ in $(seq 1 90); do
  if psql_sql 'SELECT 1' >/dev/null 2>&1; then
    ready_checks=$((ready_checks + 1))
    if (( ready_checks >= 2 )); then break; fi
  else
    ready_checks=0
  fi
  sleep 1
done
if (( ready_checks < 2 )); then
  printf 'FAIL: PostgreSQL de teste não iniciou (imagem %s)\n' "$postgres_image" >&2
  exit 1
fi

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"; cleanup' EXIT INT TERM

# ── Ambiente: roles reais, auth.uid(), tabelas e stubs dos predicados ────────────
cat > "$tmp_dir/pre.sql" <<'SQL'
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(coalesce(
       nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub',
       nullif(current_setting('request.jwt.claim.sub', true), '')
     ), '')::uuid $$;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE,
  full_name text,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE public.user_roles (
  user_id uuid NOT NULL,
  role text NOT NULL,
  PRIMARY KEY (user_id, role)
);

CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
     WHERE user_id = _user_id AND role IN ('admin', 'supervisor')
  )
$$;

CREATE FUNCTION public.get_visible_agent_ids(_user_id uuid)
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT NULL::uuid WHERE false $$;

CREATE FUNCTION public.get_profile_id_for_user(_user_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT id FROM public.profiles WHERE user_id = _user_id $$;

-- Assinatura de 5 parametros: a versao hoisted (20260929810000) que a migration chama.
CREATE FUNCTION public.can_edit_contact(
  p_assigned_to uuid,
  p_queue_id uuid,
  p_visible uuid[],
  p_profile uuid,
  p_admin boolean
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT coalesce(p_admin, false) OR p_assigned_to IS NOT DISTINCT FROM p_profile $$;

CREATE TABLE public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  phone text,
  company text,
  email text,
  queue_id uuid,
  assigned_to uuid,
  avatar_url text,
  notes text,
  lead_origin text,
  tags text[],
  deleted_at timestamptz,
  anonymized_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.copilot_sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid);
CREATE TABLE public.copilot_feedback (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid);
CREATE TABLE public.copilot_help_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid);
CREATE TABLE public.copilot_outcomes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid);
CREATE TABLE public.copilot_conversation_scores (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid);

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
assert_eq "$(psql_at -c "SELECT to_regprocedure('public.contacts_trash(text,integer,integer)') IS NULL")" "t" \
  'RED: contacts_trash nao existe antes da migration'
assert_eq "$(psql_at -c "SELECT to_regprocedure('public.restore_contacts(uuid[])') IS NULL")" "t" \
  'RED: restore_contacts nao existe antes da migration'
assert_eq "$(psql_at -c "SELECT to_regprocedure('public.purge_contacts(uuid[])') IS NULL")" "t" \
  'RED: purge_contacts nao existe antes da migration'
assert_eq "$(psql_at -c "SELECT to_regprocedure('public.contact_trash_purge_after(timestamptz)') IS NULL")" "t" \
  'RED: contact_trash_purge_after nao existe antes da migration'

# -- 2. GREEN: aplica o arquivo real ---------------------------------------------
printf '  aplicando %s\n' "$(basename "$migration_file")" >&2
psql_test < "$migration_file" >/dev/null
assert_eq "$(psql_at -c "SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('contacts_trash','restore_contacts','purge_contacts','contact_trash_purge_after')")" "4" \
  'GREEN: as quatro funcoes existem depois da migration'
assert_eq "$(psql_at -c "SELECT bool_and(prosecdef) FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('contacts_trash','restore_contacts','purge_contacts')")" "t" \
  'lixeira, restauracao e expurgo sao SECURITY DEFINER'
assert_eq "$(psql_at -c "SELECT provolatile FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='contacts_trash'")" "s" \
  'contacts_trash e STABLE'
assert_eq "$(psql_at -c "SELECT provolatile FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='contact_trash_purge_after'")" "i" \
  'contact_trash_purge_after e IMMUTABLE (prazo unico de retencao)'

# -- 2b. Desliga o expurgo (decisao do dono, 15/12/2026): aplica a migration seguinte.
psql_test < "$off_migration_file" >/dev/null
ok 'migration de desligamento do expurgo aplicou'

# -- 3. ACL ---------------------------------------------------------------------
assert_eq "$(psql_at -c "SELECT pg_catalog.has_function_privilege('anon','public.contacts_trash(text,integer,integer)','EXECUTE')")" "f" \
  'anon sem EXECUTE em contacts_trash'
assert_eq "$(psql_at -c "SELECT pg_catalog.has_function_privilege('anon','public.restore_contacts(uuid[])','EXECUTE')")" "f" \
  'anon sem EXECUTE em restore_contacts'
assert_eq "$(psql_at -c "SELECT pg_catalog.has_function_privilege('anon','public.purge_contacts(uuid[])','EXECUTE')")" "f" \
  'anon sem EXECUTE em purge_contacts'
assert_eq "$(psql_at -c "SELECT pg_catalog.has_function_privilege('authenticated','public.contacts_trash(text,integer,integer)','EXECUTE')")" "t" \
  'authenticated com EXECUTE em contacts_trash'
assert_eq "$(psql_at -c "SELECT pg_catalog.has_function_privilege('authenticated','public.purge_contacts(uuid[])','EXECUTE')")" "t" \
  'authenticated com EXECUTE em purge_contacts (a guarda de admin esta dentro da funcao)'
assert_eq "$(psql_at -c "SELECT coalesce(bool_or(a.grantee = 0), false)::text FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a WHERE p.oid = 'public.restore_contacts(uuid[])'::regprocedure")" "false" \
  'PUBLIC sem EXECUTE em restore_contacts'

# -- 4. Retencao DESLIGADA: nao existe data de expurgo --------------------------
assert_eq "$(psql_at -c "SELECT public.contact_trash_purge_after('2026-01-01T00:00:00Z'::timestamptz) IS NULL")" "t" \
  'contact_trash_purge_after devolve NULL (nada e expurgavel)'
assert_eq "$(psql_at -c "SELECT public.contact_trash_purge_after(NULL) IS NULL")" "t" \
  'prazo de contato sem deleted_at e nulo'

# -- 5. Dados de trabalho -------------------------------------------------------
psql_test >/dev/null <<SQL
INSERT INTO public.contacts (id, name, phone, email, company, assigned_to, deleted_at) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Ana Souza',  '11999990001', 'ana@x.com',  'Promo', '$AGENT_UID', now() - interval '1 hour'),
  ('22222222-2222-2222-2222-222222222222', 'Bruno Lima', '11999990002', 'bruno@x.com','Promo', '$ADMIN_UID', now() - interval '2 hour'),
  ('33333333-3333-3333-3333-333333333333', 'Carla Ativa','11999990003', NULL,         'Outra', '$AGENT_UID', NULL),
  ('44444444-4444-4444-4444-444444444444', 'Davi Agente','11999990004', NULL,         NULL,    '$AGENT_UID', now() - interval '3 hour'),
  ('55555555-5555-5555-5555-555555555555', 'Eva Antiga', '11999990005', NULL,         'Promo', '$ADMIN_UID', now() - interval '45 days');
INSERT INTO public.contact_deletion_audit (contact_id, deleted_at_from, deleted_at_to, performed_by) VALUES
  ('11111111-1111-1111-1111-111111111111', now() - interval '1 hour', now() - interval '1 hour', '$ADMIN_UID');
SQL

# Lista: admin ve a lixeira inteira, do mais recente ao mais antigo.
assert_eq "$(as_user "$ADMIN_UID" 'SELECT string_agg(name, chr(44) ORDER BY deleted_at DESC) FROM public.contacts_trash()')" \
  'Ana Souza,Bruno Lima,Davi Agente,Eva Antiga' \
  'admin ve a lixeira inteira, do mais recente ao mais antigo'
assert_eq "$(as_user "$ADMIN_UID" "SELECT count(*) FROM public.contacts_trash() WHERE name='Carla Ativa'")" "0" \
  'a lixeira nunca mostra contato ativo'
assert_eq "$(as_user "$ADMIN_UID" "SELECT coalesce(purge_after::text, '-') || '|' || coalesce(days_left::text, '-') FROM public.contacts_trash() WHERE name='Ana Souza'")" "-|-" \
  'purge_after e days_left vem NULL: nenhum cliente calcula prazo'
assert_eq "$(as_user "$ADMIN_UID" "SELECT count(*) FROM public.contacts_trash() WHERE days_left IS NOT NULL")" "0" \
  'nenhuma linha da lixeira sai com days_left preenchido (inclusive a vencida)'
assert_eq "$(as_user "$ADMIN_UID" "SELECT string_agg(name, ',') FROM public.contacts_trash(p_search => 'bru')")" "Bruno Lima" \
  'busca por nome filtra a lixeira'
assert_eq "$(as_user "$ADMIN_UID" "SELECT string_agg(name, ',') FROM public.contacts_trash(p_search => '11999 990005')")" "" \
  'busca com espaco no telefone nao casa o telefone armazenado'
assert_eq "$(as_user "$ADMIN_UID" "SELECT string_agg(name, ',') FROM public.contacts_trash(p_search => '11999990005')")" "Eva Antiga" \
  'busca por telefone filtra a lixeira'
assert_eq "$(as_user "$ADMIN_UID" "SELECT count(*) FROM public.contacts_trash(p_limit => 0)")" "1" \
  'p_limit 0 e elevado ao minimo de 1'

# Alcance do agente: ve o proprio e o nao atribuido, nao ve o contato alheio.
assert_eq "$(as_user "$AGENT_UID" 'SELECT string_agg(name, chr(44) ORDER BY deleted_at DESC) FROM public.contacts_trash()')" \
  'Ana Souza,Davi Agente' \
  'agente ve so a lixeira que pode editar (nunca vaza contato de outro)'

# Sem sessao: nada acontece.
expect_error "" 'SELECT count(*) FROM public.contacts_trash()' \
  'Sem sessao autenticada' 'sem sessao autenticada a lixeira e recusada'
expect_error "" "SELECT public.restore_contacts(ARRAY['11111111-1111-1111-1111-111111111111']::uuid[])" \
  'Sem sessao autenticada' 'sem sessao autenticada a restauracao e recusada'
expect_error "" "SELECT public.purge_contacts(ARRAY['55555555-5555-5555-5555-555555555555']::uuid[])" \
  'Sem sessao autenticada' 'sem sessao autenticada o expurgo e recusado'

# -- 6. Restauracao ------------------------------------------------------------
assert_eq "$(as_user "$ADMIN_UID" "SELECT public.restore_contacts(ARRAY['11111111-1111-1111-1111-111111111111']::uuid[])")" "1" \
  'admin restaura um contato e recebe quantas linhas voltaram'
assert_eq "$(psql_at -c "SELECT deleted_at IS NULL FROM public.contacts WHERE id='11111111-1111-1111-1111-111111111111'")" "t" \
  'restaurar zerou deleted_at (nada foi apagado)'
assert_eq "$(as_user "$ADMIN_UID" 'SELECT count(*) FROM public.contacts_trash()')" "3" \
  'o contato restaurado saiu da lixeira'

# Lote: nao mexe em quem ja esta ativo e recusa quando nada volta.
expect_error "$ADMIN_UID" "SELECT public.restore_contacts(ARRAY['33333333-3333-3333-3333-333333333333']::uuid[])" \
  'Nenhum contato restaurado' 'restaurar contato que nao esta na lixeira e recusado'
assert_eq "$(psql_at -c "SELECT count(*) FROM public.contacts WHERE deleted_at IS NULL")" "2" \
  'a recusa nao tocou em nenhuma linha'
assert_eq "$(as_user "$ADMIN_UID" "SELECT public.restore_contacts(NULL::uuid[])")" "0" \
  'lista nula devolve 0 sem erro'

# Paridade com o delete: agente restaura o proprio, nunca o de outro.
expect_error "$AGENT_UID" "SELECT public.restore_contacts(ARRAY['22222222-2222-2222-2222-222222222222']::uuid[])" \
  'Nenhum contato restaurado' 'agente nao restaura contato de outro'
assert_eq "$(psql_at -c "SELECT deleted_at IS NOT NULL FROM public.contacts WHERE id='22222222-2222-2222-2222-222222222222'")" "t" \
  'a recusa nao alterou o contato do outro'
assert_eq "$(as_user "$AGENT_UID" "SELECT public.restore_contacts(ARRAY['44444444-4444-4444-4444-444444444444']::uuid[])")" "1" \
  'agente restaura o proprio contato'

# -- 7. Expurgo definitivo DESLIGADO -------------------------------------------
# Contato vencido (vencendo pelo desenho antigo, deleted_at ha 45 dias) continua na
# lixeira e NAO e apagavel por ninguem.
psql_test >/dev/null <<SQL
UPDATE public.contacts SET deleted_at = now() WHERE id='11111111-1111-1111-1111-111111111111';
INSERT INTO public.copilot_sessions (contact_id) VALUES ('55555555-5555-5555-5555-555555555555');
SQL

expect_error "$AGENT_UID" "SELECT public.purge_contacts(ARRAY['55555555-5555-5555-5555-555555555555']::uuid[])" \
  'desligado' 'agente comum recebe a recusa do expurgo desligado'
expect_error "$ADMIN_UID" "SELECT public.purge_contacts(ARRAY['55555555-5555-5555-5555-555555555555']::uuid[])" \
  'desligado' 'admin recebe a recusa: nem admin apaga contato'
expect_error "$ADMIN_UID" "SELECT public.purge_contacts(ARRAY['11111111-1111-1111-1111-111111111111']::uuid[])" \
  'desligado' 'contato dentro do prazo tambem e recusado (a recusa nao depende do prazo)'
expect_error "$ADMIN_UID" "SELECT public.purge_contacts(NULL::uuid[])" \
  'desligado' 'lista nula tambem e recusada (a funcao nao tem caminho de sucesso)'
assert_eq "$(psql_at -c "SELECT count(*) FROM public.contacts WHERE id='55555555-5555-5555-5555-555555555555'")" "1" \
  'o contato vencido continua no banco'
assert_eq "$(psql_at -c "SELECT count(*) FROM public.copilot_sessions WHERE contact_id='55555555-5555-5555-5555-555555555555'")" "1" \
  'o expurgo nao tocou nas tabelas copilot_*'
assert_eq "$(psql_at -c "SELECT count(*) FROM public.contacts WHERE deleted_at IS NOT NULL")" "3" \
  'a recusa nao apagou nenhuma linha da lixeira'

# O caminho de saida continua sendo restaurar -- inclusive para o vencido.
assert_eq "$(as_user "$ADMIN_UID" "SELECT public.restore_contacts(ARRAY['55555555-5555-5555-5555-555555555555']::uuid[])" 2>/dev/null || echo 0)" \
  "1" 'contato vencido volta pela restauracao (nao pelo expurgo)'
assert_eq "$(psql_at -c "SELECT deleted_at IS NULL FROM public.contacts WHERE id='55555555-5555-5555-5555-555555555555'")" "t" \
  'restaurado: deleted_at zerado, registro preservado'

# -- 8. Reaplicavel -------------------------------------------------------------
psql_test < "$migration_file" >/dev/null
psql_test < "$off_migration_file" >/dev/null
assert_eq "$(psql_at -c "SELECT count(*) FROM public.contacts WHERE deleted_at IS NOT NULL")" "2" \
  'reaplicar as duas migrations nao altera os dados'
assert_eq "$(psql_at -c "SELECT count(*) FROM public.contacts")" "5" \
  'nenhum contato foi perdido em nenhuma passada'
-- Vinculo real de conversa: o expurgo NAO pode apagar contato com conversa pendente.
CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contacts(id)
);
SQL

cat > "$tmp_dir/seed.sql" <<'SQL'
DELETE FROM public.conversations;
DELETE FROM public.copilot_sessions;
DELETE FROM public.copilot_feedback;
DELETE FROM public.copilot_help_requests;
DELETE FROM public.copilot_outcomes;
DELETE FROM public.copilot_conversation_scores;
DELETE FROM public.contacts;
DELETE FROM public.user_roles;
DELETE FROM public.profiles;

INSERT INTO public.profiles (id, user_id, full_name) VALUES
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Admin'),
  ('a0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'Supervisor'),
  ('a0000000-0000-0000-0000-000000000003', '33333333-3333-3333-3333-333333333333', 'Agente');

INSERT INTO public.user_roles (user_id, role) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin'),
  ('22222222-2222-2222-2222-222222222222', 'supervisor'),
  ('33333333-3333-3333-3333-333333333333', 'agent');

INSERT INTO public.contacts (id, name, phone, company, assigned_to, deleted_at) VALUES
  ('d0000000-0000-0000-0000-000000000001', 'AGENT_OWN', '5511900000001', 'Alpha',   'a0000000-0000-0000-0000-000000000003', now() - interval '1 day'),
  ('d0000000-0000-0000-0000-000000000002', 'OTHER_OWN', '5511900000002', 'Beta',    'a0000000-0000-0000-0000-000000000002', now() - interval '2 days'),
  ('d0000000-0000-0000-0000-000000000003', 'OLD_31D',   '5511900000003', 'Gamma',   'a0000000-0000-0000-0000-000000000003', now() - interval '31 days'),
  ('d0000000-0000-0000-0000-000000000004', 'ACTIVE',    '5511900000004', 'Delta',   'a0000000-0000-0000-0000-000000000003', NULL),
  ('d0000000-0000-0000-0000-000000000005', 'FK_BLOCK',  '5511900000005', 'Epsilon', 'a0000000-0000-0000-0000-000000000003', now() - interval '31 days');

INSERT INTO public.copilot_sessions (contact_id) VALUES
  ('d0000000-0000-0000-0000-000000000003'), ('d0000000-0000-0000-0000-000000000005');
INSERT INTO public.copilot_feedback (contact_id) VALUES
INSERT INTO public.copilot_help_requests (contact_id) VALUES
INSERT INTO public.copilot_outcomes (contact_id) VALUES
INSERT INTO public.copilot_conversation_scores (contact_id) VALUES

INSERT INTO public.conversations (contact_id) VALUES ('d0000000-0000-0000-0000-000000000005');
SQL

psql_file "$tmp_dir/pre.sql"
psql_file "$tmp_dir/seed.sql"

ADMIN_CLAIMS='{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}'
SUPERVISOR_CLAIMS='{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}'
AGENT_CLAIMS='{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}'
NO_CLAIMS='{"role":"authenticated"}'

admin()      { printf "SET ROLE authenticated; SELECT set_config('request.jwt.claims', '%s', false); %s" "$ADMIN_CLAIMS" "$1"; }
supervisor() { printf "SET ROLE authenticated; SELECT set_config('request.jwt.claims', '%s', false); %s" "$SUPERVISOR_CLAIMS" "$1"; }
agent()      { printf "SET ROLE authenticated; SELECT set_config('request.jwt.claims', '%s', false); %s" "$AGENT_CLAIMS" "$1"; }
anonimo()    { printf "SET ROLE authenticated; SELECT set_config('request.jwt.claims', '%s', false); %s" "$NO_CLAIMS" "$1"; }

C_OWN='d0000000-0000-0000-0000-000000000001'
C_OTHER='d0000000-0000-0000-0000-000000000002'
C_OLD='d0000000-0000-0000-0000-000000000003'
C_ACTIVE='d0000000-0000-0000-0000-000000000004'
C_FK='d0000000-0000-0000-0000-000000000005'

SIG_PURGE_AFTER='public.contact_trash_purge_after(timestamptz)'
SIG_LIST='public.contacts_trash(text,integer,integer)'
SIG_RESTORE='public.restore_contacts(uuid[])'
SIG_PURGE='public.purge_contacts(uuid[])'

echo '── RED: as 4 funcoes do CT-086 nao existem antes da migration ──────────────────'

expect_value 'R1 contact_trash_purge_after ausente antes da migration' 'true' \
  "SELECT (to_regprocedure('$SIG_PURGE_AFTER') IS NULL)::text"
expect_value 'R2 contacts_trash ausente antes da migration' 'true' \
  "SELECT (to_regprocedure('$SIG_LIST') IS NULL)::text"
expect_value 'R3 restore_contacts ausente antes da migration' 'true' \
  "SELECT (to_regprocedure('$SIG_RESTORE') IS NULL)::text"
expect_value 'R4 purge_contacts ausente antes da migration' 'true' \
  "SELECT (to_regprocedure('$SIG_PURGE') IS NULL)::text"

echo
echo '── Aplicando a migration ──────────────────────────────────────────────────────'
psql_file "$migration"

echo '── BLOCO A: assinatura, volatilidade e prazo de retencao ──────────────────────'

expect_value 'A1 as 4 funcoes existem depois da migration' '4' \
  "SELECT count(*) FROM unnest(ARRAY['$SIG_PURGE_AFTER','$SIG_LIST','$SIG_RESTORE','$SIG_PURGE']) s WHERE to_regprocedure(s) IS NOT NULL"
expect_value 'A2 contact_trash_purge_after e IMMUTABLE e nao SECURITY DEFINER' 'i|false' \
  "SELECT p.provolatile::text || '|' || p.prosecdef::text FROM pg_proc p WHERE p.oid = '$SIG_PURGE_AFTER'::regprocedure"
expect_value 'A3 contacts_trash e STABLE SECURITY DEFINER' 's|true' \
  "SELECT p.provolatile::text || '|' || p.prosecdef::text FROM pg_proc p WHERE p.oid = '$SIG_LIST'::regprocedure"
expect_value 'A4 restore_contacts e VOLATILE SECURITY DEFINER' 'v|true' \
  "SELECT p.provolatile::text || '|' || p.prosecdef::text FROM pg_proc p WHERE p.oid = '$SIG_RESTORE'::regprocedure"
expect_value 'A5 purge_contacts e VOLATILE SECURITY DEFINER' 'v|true' \
  "SELECT p.provolatile::text || '|' || p.prosecdef::text FROM pg_proc p WHERE p.oid = '$SIG_PURGE'::regprocedure"
expect_value 'A6 retencao e exatamente 30 dias' 'true' \
  "SELECT (public.contact_trash_purge_after('2026-01-01 00:00:00+00'::timestamptz) = '2026-01-31 00:00:00+00'::timestamptz)::text"
expect_value 'A7 purge_after devolvido pela lista fica no futuro (dono recem-excluido)' 'true' \
  "$(admin "SELECT (t.purge_after > now())::text FROM public.contacts_trash(NULL, 200, 0) t WHERE t.id = '$C_OWN';")"

echo '── BLOCO B: a lista nao vaza contato fora do alcance ─────────────────────────'

expect_value 'B1 agente ve 3 contatos na lixeira (todos atribuidos a ele)' '3' \
  "$(agent 'SELECT count(*) FROM public.contacts_trash(NULL, 200, 0);')"
expect_value 'B2 agente NAO ve o contato de outro dono' '0' \
  "$(agent "SELECT count(*) FROM public.contacts_trash(NULL, 200, 0) WHERE id = '$C_OTHER';")"
expect_value 'B3 admin ve os 4 contatos na lixeira' '4' \
  "$(admin 'SELECT count(*) FROM public.contacts_trash(NULL, 200, 0);')"
expect_value 'B4 contato ativo (deleted_at NULL) nunca aparece' '0' \
  "$(admin "SELECT count(*) FROM public.contacts_trash(NULL, 200, 0) WHERE id = '$C_ACTIVE';")"
expect_value 'B5 days_left de contato com 1 dia de lixeira e 29' '29' \
  "$(admin "SELECT days_left FROM public.contacts_trash(NULL, 200, 0) WHERE id = '$C_OWN';")"
expect_value 'B6 days_left de contato vencido (31 dias) e 0' '0' \
  "$(admin "SELECT days_left FROM public.contacts_trash(NULL, 200, 0) WHERE id = '$C_OLD';")"

echo '── BLOCO C: busca por nome, telefone e empresa ───────────────────────────────'

expect_value 'C1 busca por nome encontra 1' '1' \
  "$(admin "SELECT count(*) FROM public.contacts_trash('AGENT_OWN', 200, 0);")"
expect_value 'C2 busca por empresa encontra 1' '1' \
  "$(admin "SELECT count(*) FROM public.contacts_trash('Gamma', 200, 0);")"
expect_value 'C3 busca por telefone encontra 1' '1' \
  "$(admin "SELECT count(*) FROM public.contacts_trash('5511900000002', 200, 0);")"
expect_value 'C4 busca sem correspondencia devolve 0' '0' \
  "$(admin "SELECT count(*) FROM public.contacts_trash('zzz-nao-existe', 200, 0);")"

echo '── BLOCO D: teto de pagina e offset ──────────────────────────────────────────'

psql_sql "INSERT INTO public.contacts (name, phone, company, assigned_to, deleted_at)
          SELECT 'BULK_' || g, '55119000' || lpad(g::text, 5, '0'), 'Bulk',
                 'a0000000-0000-0000-0000-000000000001', now() - interval '1 day'
            FROM generate_series(1, 600) g;" >/dev/null
expect_value 'D0 carga de 600 contatos extras (604 na lixeira, conta direta)' '604' \
  "SELECT count(*) FROM public.contacts WHERE deleted_at IS NOT NULL"
expect_value 'D1 p_limit acima de 500 e truncado em 500' '500' \
  "$(admin 'SELECT count(*) FROM public.contacts_trash(NULL, 9999, 0);')"
expect_value 'D2 p_limit 0 sobe para o piso de 1' '1' \
  "$(admin 'SELECT count(*) FROM public.contacts_trash(NULL, 0, 0);')"
expect_value 'D3 p_limit NULL usa o default 200 e offset negativo sobe para 0' '200' \
  "$(admin 'SELECT count(*) FROM public.contacts_trash(NULL, NULL, -5);')"
expect_value 'D4 offset 600 devolve o resto (4)' '4' \
  "$(admin 'SELECT count(*) FROM public.contacts_trash(NULL, NULL, 600);')"


echo '── BLOCO E: restaurar ────────────────────────────────────────────────────────'

expect_value 'E1 agente restaura o proprio contato (1)' '1' \
  "$(agent "SELECT public.restore_contacts(ARRAY['$C_OWN']::uuid[]);")"
expect_value 'E2 contato restaurado sai da lixeira (deleted_at NULL)' 'true' \
  "SELECT (deleted_at IS NULL)::text FROM public.contacts WHERE id = '$C_OWN'"
expect_error 'E3 agente NAO restaura contato de outro dono' \
  'Nenhum contato restaurado: sem permissao ou o contato nao esta na lixeira.' \
  "$(agent "SELECT public.restore_contacts(ARRAY['$C_OTHER']::uuid[]);")"
expect_value 'E4 p_ids NULL devolve 0 (sem erro)' '0' \
  "$(admin 'SELECT public.restore_contacts(NULL::uuid[]);')"
expect_error 'E5 restaurar contato que nao esta na lixeira falha' \
  "$(admin "SELECT public.restore_contacts(ARRAY['$C_ACTIVE']::uuid[]);")"
expect_value 'E6 admin restaura contato de qualquer dono (1)' '1' \
  "$(admin "SELECT public.restore_contacts(ARRAY['$C_OTHER']::uuid[]);")"


echo '── BLOCO F: expurgo definitivo ───────────────────────────────────────────────'

expect_error 'F1 agente NAO expurga (exige admin/supervisor)' \
  'Expurgo definitivo exige admin ou supervisor.' \
  "$(agent "SELECT public.purge_contacts(ARRAY['$C_OWN']::uuid[]);")"
expect_error 'F2 supervisor TAMBEM nao expurga? (is_admin_or_supervisor permite: ver F3)' \
  'Nenhum contato elegivel: o expurgo definitivo so libera depois de 30 dias na lixeira.' \
  "$(supervisor "SELECT public.purge_contacts(ARRAY['$C_OWN']::uuid[]);")"
expect_value 'F3 p_ids NULL devolve 0 para admin' '0' \
  "$(admin 'SELECT public.purge_contacts(NULL::uuid[]);')"
expect_value 'F4 admin expurga contato com 31 dias de lixeira (1)' '1' \
  "$(admin "SELECT public.purge_contacts(ARRAY['$C_OLD']::uuid[]);")"
expect_value 'F5 contato expurgado sumiu da tabela' '0' \
  "SELECT count(*) FROM public.contacts WHERE id = '$C_OLD'"
expect_value 'F6 as 5 linhas de copilot_* do contato expurgado sumiram (sobram so as 5 do contato com FK)' '5' \
  "SELECT (SELECT count(*) FROM public.copilot_sessions WHERE contact_id = '$C_OLD')
        + (SELECT count(*) FROM public.copilot_feedback WHERE contact_id = '$C_OLD')
        + (SELECT count(*) FROM public.copilot_help_requests WHERE contact_id = '$C_OLD')
        + (SELECT count(*) FROM public.copilot_outcomes WHERE contact_id = '$C_OLD')
        + (SELECT count(*) FROM public.copilot_conversation_scores WHERE contact_id = '$C_OLD')
        + (SELECT count(*) FROM public.copilot_sessions WHERE contact_id = '$C_FK')
        + (SELECT count(*) FROM public.copilot_feedback WHERE contact_id = '$C_FK')
        + (SELECT count(*) FROM public.copilot_help_requests WHERE contact_id = '$C_FK')
        + (SELECT count(*) FROM public.copilot_outcomes WHERE contact_id = '$C_FK')
        + (SELECT count(*) FROM public.copilot_conversation_scores WHERE contact_id = '$C_FK')"
expect_value 'F7 expurgo nao deixou conversa orfa' '0' \
  "SELECT count(*) FROM public.conversations cv WHERE NOT EXISTS (SELECT 1 FROM public.contacts c WHERE c.id = cv.contact_id)"
expect_error 'F8 expurgo com conversa vinculada e bloqueado (nao apaga pela metade)' \
  'Expurgo bloqueado: o contato ainda tem vinculos (conversas/mensagens) que precisam de tratamento antes.' \
  "$(admin "SELECT public.purge_contacts(ARRAY['$C_FK']::uuid[]);")"
expect_value 'F9 contato bloqueado por FK continua intacto' '1' \
  "SELECT count(*) FROM public.contacts WHERE id = '$C_FK'"


echo '── BLOCO G: sem sessao autenticada ───────────────────────────────────────────'

expect_error 'G1 listar sem sessao autenticada falha' 'Sem sessao autenticada.' \
  "$(anonimo 'SELECT count(*) FROM public.contacts_trash(NULL, 200, 0);')"
expect_error 'G2 restaurar sem sessao autenticada falha' 'Sem sessao autenticada.' \
  "$(anonimo "SELECT public.restore_contacts(ARRAY['$C_OWN']::uuid[]);")"
expect_error 'G3 expurgar sem sessao autenticada falha' 'Sem sessao autenticada.' \
  "$(anonimo "SELECT public.purge_contacts(ARRAY['$C_OWN']::uuid[]);")"

echo '── BLOCO H: privilegios ──────────────────────────────────────────────────────'

expect_value 'H1 anon nao executa contacts_trash' 'false' \
  "SELECT has_function_privilege('anon', '$SIG_LIST', 'EXECUTE')::text"
expect_value 'H2 authenticated executa contacts_trash' 'true' \
  "SELECT has_function_privilege('authenticated', '$SIG_LIST', 'EXECUTE')::text"
expect_value 'H3 anon nao executa purge_contacts' 'false' \
  "SELECT has_function_privilege('anon', '$SIG_PURGE', 'EXECUTE')::text"
expect_value 'H4 authenticated executa as 4 funcoes' '4' \
  "SELECT count(*) FROM unnest(ARRAY['$SIG_PURGE_AFTER','$SIG_LIST','$SIG_RESTORE','$SIG_PURGE']) s WHERE has_function_privilege('authenticated', s, 'EXECUTE')"
expect_value 'H5 nenhuma das 4 abre EXECUTE para PUBLIC' '0' \
  "SELECT count(*) FROM unnest(ARRAY['$SIG_PURGE_AFTER','$SIG_LIST','$SIG_RESTORE','$SIG_PURGE']) s
     JOIN pg_proc p ON p.oid = s::regprocedure
    WHERE EXISTS (SELECT 1 FROM unnest(p.proacl) a WHERE a::text LIKE '=X%')"

printf '\n[OK] lixeira de contatos (CT-086) verificada\n'
