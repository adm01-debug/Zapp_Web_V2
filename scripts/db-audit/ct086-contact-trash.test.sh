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
lote="$repo_root/supabase/migrations/20261227110000_lote_nada_se_apaga.sql"
preserva_migration_file="$(mktemp)"
bash "$repo_root/scripts/db-audit/parte-da-migration.sh" "$lote" LIXEIRA_DO_CONTATO > "$preserva_migration_file"
postgres_image="${CT086_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="ct086-contact-trash-sem-expurgo-test-$$"
test_password="ct086_test_only"

ADMIN_UID='aaaaaaaa-0000-0000-0000-000000000001'
AGENT_UID='bbbbbbbb-0000-0000-0000-000000000002'

cleanup() { rm -f -- "$preserva_migration_file"; docker rm -f -v "$container_name" >/dev/null 2>&1 || true; }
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
[[ -s "$preserva_migration_file" ]] || fail "parte LIXEIRA_DO_CONTATO ausente em $lote"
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
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role NOLOGIN; end if; end $guard$;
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

# -- 9. N07: mandar para a lixeira nao apaga o historico do copiloto -------------
# As 7 tabelas que as versoes anteriores de delete_contact/delete_contacts esvaziavam.
psql_test >/dev/null <<SQL
ALTER TABLE public.copilot_conversation_scores ADD COLUMN IF NOT EXISTS conversation_id uuid;
CREATE TABLE public.copilot_learning_moments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid);
CREATE TABLE public.copilot_objection_catalog (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid);
CREATE FUNCTION public.n07_total(p_id uuid) RETURNS bigint LANGUAGE sql AS \$\$
  SELECT (SELECT count(*) FROM public.copilot_sessions WHERE contact_id = p_id)
       + (SELECT count(*) FROM public.copilot_feedback WHERE contact_id = p_id)
       + (SELECT count(*) FROM public.copilot_help_requests WHERE contact_id = p_id)
       + (SELECT count(*) FROM public.copilot_outcomes WHERE contact_id = p_id)
       + (SELECT count(*) FROM public.copilot_conversation_scores WHERE conversation_id = p_id)
       + (SELECT count(*) FROM public.copilot_learning_moments WHERE conversation_id = p_id)
       + (SELECT count(*) FROM public.copilot_objection_catalog WHERE conversation_id = p_id)
\$\$;
INSERT INTO public.contacts (id, name, phone, assigned_to) VALUES
  ('66666666-6666-6666-6666-666666666661', 'Fabio Um',   '11999990061', '$AGENT_UID'),
  ('66666666-6666-6666-6666-666666666662', 'Gil Dois',   '11999990062', '$ADMIN_UID'),
  ('66666666-6666-6666-6666-666666666663', 'Hugo Alheio','11999990063', '$ADMIN_UID');
INSERT INTO public.copilot_sessions (contact_id) SELECT id FROM public.contacts WHERE id::text LIKE '66666666%';
INSERT INTO public.copilot_feedback (contact_id) SELECT id FROM public.contacts WHERE id::text LIKE '66666666%';
INSERT INTO public.copilot_help_requests (contact_id) SELECT id FROM public.contacts WHERE id::text LIKE '66666666%';
INSERT INTO public.copilot_outcomes (contact_id) SELECT id FROM public.contacts WHERE id::text LIKE '66666666%';
INSERT INTO public.copilot_conversation_scores (conversation_id) SELECT id FROM public.contacts WHERE id::text LIKE '66666666%';
INSERT INTO public.copilot_learning_moments (conversation_id) SELECT id FROM public.contacts WHERE id::text LIKE '66666666%';
INSERT INTO public.copilot_objection_catalog (conversation_id) SELECT id FROM public.contacts WHERE id::text LIKE '66666666%';
SQL

# RED: a versao anterior das duas funcoes apaga (extraida da migration real).
psql_test >/dev/null < <(sed -n '/^CREATE OR REPLACE FUNCTION public.delete_contact(/,$p' \
  "$repo_root/supabase/migrations/20261209160000_copilot_supervisor_catalogo_optin.sql")
assert_eq "$(psql_at <<SQL
BEGIN;
SET LOCAL request.jwt.claim.sub='$AGENT_UID';
SELECT public.n07_total(public.delete_contact('66666666-6666-6666-6666-666666666661'));
ROLLBACK;
SQL
)" "0" 'RED: a versao anterior apagava as 7 tabelas do copiloto'

psql_test < "$preserva_migration_file" >/dev/null
assert_eq "$(as_user "$AGENT_UID" "SELECT public.delete_contact('66666666-6666-6666-6666-666666666661')")" \
  '66666666-6666-6666-6666-666666666661' 'delete_contact continua devolvendo o id arquivado'
assert_eq "$(psql_at -c "SELECT deleted_at IS NOT NULL FROM public.contacts WHERE id='66666666-6666-6666-6666-666666666661'")" "t" \
  'o contato foi para a lixeira'
assert_eq "$(psql_at -c "SELECT public.n07_total('66666666-6666-6666-6666-666666666661')")" "7" \
  'as 7 linhas do copiloto continuam guardadas (um contato)'
assert_eq "$(as_user "$ADMIN_UID" "SELECT public.delete_contacts(ARRAY['66666666-6666-6666-6666-666666666662']::uuid[])")" "1" \
  'delete_contacts continua devolvendo quantos foram arquivados'
assert_eq "$(psql_at -c "SELECT public.n07_total('66666666-6666-6666-6666-666666666662')")" "7" \
  'as 7 linhas do copiloto continuam guardadas (lote)'
expect_error "$AGENT_UID" "SELECT public.delete_contact('66666666-6666-6666-6666-666666666663')" \
  'sem permissao para excluir' 'agente continua sem arquivar contato de outro'
assert_eq "$(as_user "$AGENT_UID" "SELECT public.restore_contacts(ARRAY['66666666-6666-6666-6666-666666666661']::uuid[])")" "1" \
  'restaurar devolve o contato'
assert_eq "$(psql_at -c "SELECT public.n07_total('66666666-6666-6666-6666-666666666661')")" "7" \
  'o contato restaurado volta com o historico do copiloto'
assert_eq "$(psql_at -c "SELECT has_function_privilege('anon','public.delete_contact(uuid)','EXECUTE') OR has_function_privilege('anon','public.delete_contacts(uuid[])','EXECUTE')")" "f" \
  'anon sem EXECUTE em delete_contact/delete_contacts'
