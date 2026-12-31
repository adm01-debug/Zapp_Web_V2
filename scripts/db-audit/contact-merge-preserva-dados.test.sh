#!/usr/bin/env bash
# E010 -- prova, num PostgreSQL descartavel, que a mesclagem de contatos PRESERVA dado:
#   supabase/migrations/20261224120000_e010_merge_contatos_preserva_dados.sql
#
# O defeito medido antes desta migration (20261114120500_merge_contacts_phone_secundario_unique.sql):
#   * DELETE fisico do secundario -> telefone dele saia do banco e mensagem nova do numero
#     antigo virava contato novo;
#   * o principal recebia so p_merged_fields -> campo que so o secundario tinha se perdia.
#
# Cobertura:
#   1. Campo que so o secundario tinha (email/company) sobrevive no principal.
#   2. p_merged_fields continua vencendo o preenchimento automatico.
#   3. Secundario NAO e apagado: fica com deleted_at + merged_into_id + merged_at.
#   4. Trilha: 1 linha em contact_merge_audit (com snapshot) e 1 telefone em
#      contact_merge_phone_history por secundario.
#   5. Escolher o telefone do secundario nao viola contacts_phone_key; o numero antigo
#      continua resolvendo para o principal pela historia.
#   6. Repetir a chamada nao duplica trilha nem historia (contact_already_merged).
#   7. restore_contacts recusa contato mesclado e continua restaurando contato comum.
#   8. Atendente sem permissao recebe 42501; anon sem EXECUTE.
#
# O pre-estado (roles da API, schema auth, helpers de permissao) e STUB: infraestrutura da
# plataforma, nao o objeto sob teste.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration_file="$repo_root/supabase/migrations/20261224120000_e010_merge_contatos_preserva_dados.sql"
container_name="zapp-v2-contact-merge-preserva-$$"
postgres_image="${E010_POSTGRES_IMAGE:-postgres:17-alpine}"
passed=0

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-contact-merge-preserva-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() {
  printf '[FAIL] %s\n' "$1" >&2
  exit 1
}

psql_sql() {
  docker exec "$container_name" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"
}

psql_file() {
  docker exec -i "$container_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"
}

wait_for_postgres() {
  local attempt logs
  for attempt in $(seq 1 60); do
    logs="$(docker logs "$container_name" 2>&1 || true)"
    if [[ "$logs" == *'PostgreSQL init process complete; ready for start up.'* ]] &&
      docker exec "$container_name" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d postgres -c 'SELECT 1' >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  return 1
}

expect_eq() {
  local label="$1" expected="$2" actual="$3"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  ((passed += 1))
  printf '[PASS] %s\n' "$label"
}

expect_sqlstate() {
  local label="$1" sqlstate="$2" sql="$3" out
  # VERBOSITY=verbose: o SQLSTATE so aparece na saida nessa verbosidade.
  out="$(docker exec -e PGVERBOSITY=verbose "$container_name" psql -X -q -At -v ON_ERROR_STOP=1 \
    -U postgres -d postgres "${MODO[@]}" -c "$sql" 2>&1 || true)"
  [[ "$out" == *"$sqlstate"* ]] || fail "$label: esperado SQLSTATE $sqlstate, obtido: $out"
  ((passed += 1))
  printf '[PASS] %s\n' "$label"
}

[[ -f "$migration_file" ]] || fail "migration E010 nao encontrada: $migration_file"

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=e010_only "$postgres_image" >/dev/null
wait_for_postgres || fail "PostgreSQL descartavel ($postgres_image) nao ficou pronto"

stub=""
stub+=$'\nCREATE ROLE anon NOLOGIN;\n'
stub+='do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end \$guard\$;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT current_setting('"'"'e010.role'"'"', true) $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('"'"'e010.uid'"'"', true), '"'"''"'"')::uuid $$;
CREATE FUNCTION public.is_admin_or_supervisor(p uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('"'"'e010.admin'"'"', true) = '"'"'on'"'"' $$;
CREATE FUNCTION public.get_visible_agent_ids(p uuid) RETURNS SETOF uuid LANGUAGE sql AS $$ SELECT p WHERE p IS NOT NULL $$;
CREATE FUNCTION public.get_profile_id_for_user(p uuid) RETURNS uuid LANGUAGE sql AS $$ SELECT p $$;
CREATE FUNCTION public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid, p_visible uuid[], p_profile uuid, p_admin boolean) RETURNS boolean
  LANGUAGE sql AS $$ SELECT COALESCE(p_admin, false) $$;
CREATE TABLE public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text, surname text, nickname text, phone text, email text,
  company text, job_title text, contact_type text, avatar_url text,
  tags text[], assigned_to uuid, queue_id uuid,
  deleted_at timestamptz, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);
ALTER TABLE public.contacts ADD CONSTRAINT contacts_phone_key UNIQUE (phone);
CREATE TABLE public.crm_contact_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zapp_contact_id uuid REFERENCES public.contacts(id),
  verified_at timestamptz
);
CREATE TABLE public.contact_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid REFERENCES public.contacts(id),
  author_id uuid,
  body text
);
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
'

psql_sql "$stub" >/dev/null
psql_file "$migration_file" >/dev/null
psql_file "$migration_file" >/dev/null # reaplicavel

expect_eq 'colunas novas em contacts' '2' \
  "$(psql_sql "SELECT count(*) FROM information_schema.columns WHERE table_name='contacts' AND column_name IN ('merged_into_id','merged_at')")"
expect_eq 'migration sem DELETE fisico de contacts' '0' \
  "$(psql_sql "SELECT count(*) FROM pg_proc WHERE proname='merge_contacts_atomic' AND prosrc ~ 'DELETE FROM public.contacts'")"

seed() {
  psql_sql "
    SET client_min_messages TO WARNING;
    DELETE FROM public.contact_merge_audit;
    DELETE FROM public.contact_merge_phone_history;
    DELETE FROM public.contact_notes;
    DELETE FROM public.crm_contact_links;
    DELETE FROM public.contacts;
    INSERT INTO public.contacts (id, name, phone, email, company) VALUES
      ('11111111-1111-1111-1111-111111111111', 'Primario', '+5500000000011', NULL, NULL),
      ('22222222-2222-2222-2222-222222222222', 'Secundario', '+5500000000022',
       'secundario@example.com', 'Empresa do Secundario');
    INSERT INTO public.contact_notes (id, contact_id, author_id, body) VALUES
      ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', NULL, 'nota');
  " >/dev/null
}

# O stub le a "sessao" de opcoes passadas ao psql, de modo que a MESMA chamada ja
# enxerga papel/hierarquia/uid corretos (set_config em chamada anterior nao vale).
seed() {
  psql_sql "
    SET client_min_messages TO WARNING;
    DELETE FROM public.contact_merge_audit;
    DELETE FROM public.contact_merge_phone_history;
    DELETE FROM public.contact_notes;
    DELETE FROM public.crm_contact_links;
    DELETE FROM public.contacts;
    INSERT INTO public.contacts (id, name, phone, email, company) VALUES
      ('11111111-1111-1111-1111-111111111111', 'Primario', '+5500000000011', NULL, NULL),
      ('22222222-2222-2222-2222-222222222222', 'Secundario', '+5500000000022',
       'secundario@example.com', 'Empresa do Secundario');
    INSERT INTO public.contact_notes (id, contact_id, author_id, body) VALUES
      ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', NULL, 'nota');
  " >/dev/null
}

# O stub le a "sessao" de opcoes passadas ao psql, de modo que a MESMA chamada ja
# enxerga papel/hierarquia/uid corretos (set_config em chamada anterior nao vale).
MODO=()
set_as_admin() { MODO=(-c "SET e010.admin='on'" -c "SET e010.role='authenticated'" -c "SET e010.uid='99999999-9999-9999-9999-999999999999'"); }
set_as_agent() { MODO=(-c "SET e010.admin='off'" -c "SET e010.role='authenticated'" -c "SET e010.uid='88888888-8888-8888-8888-888888888888'"); }
set_as_anon()  { MODO=(-c "SET e010.admin='off'" -c "SET e010.role='anon'" -c "SET e010.uid=''"); }

sessao() {
  docker exec "$container_name" psql -X -q -At -v ON_ERROR_STOP=1 -U postgres -d postgres "${MODO[@]}" -c "$1"
}

seed
set_as_admin
result="$(sessao "SELECT public.merge_contacts_atomic('11111111-1111-1111-1111-111111111111', ARRAY['22222222-2222-2222-2222-222222222222']::uuid[], '{\"phone\":\"+5500000000022\",\"name\":\"Primario\"}'::jsonb)")"
[[ "$result" == *'"merged_contacts": 1'* ]] || fail "merge deveria mesclar 1 contato: $result"
((passed += 1)); printf '[PASS] mesclagem executada com o telefone do secundario\n'

expect_eq 'campo que so o secundario tinha (email) sobrevive no principal' 'secundario@example.com' \
  "$(psql_sql "SELECT email FROM public.contacts WHERE id='11111111-1111-1111-1111-111111111111'")"
expect_eq 'campo que so o secundario tinha (company) sobrevive no principal' 'Empresa do Secundario' \
  "$(psql_sql "SELECT company FROM public.contacts WHERE id='11111111-1111-1111-1111-111111111111'")"
expect_eq 'nome escolhido em p_merged_fields vence o preenchimento' 'Primario' \
  "$(psql_sql "SELECT name FROM public.contacts WHERE id='11111111-1111-1111-1111-111111111111'")"
expect_eq 'telefone do secundario escolhido fica no principal' '+5500000000022' \
  "$(psql_sql "SELECT phone FROM public.contacts WHERE id='11111111-1111-1111-1111-111111111111'")"
expect_eq 'secundario nao foi apagado' '2' "$(psql_sql "SELECT count(*) FROM public.contacts")"
expect_eq 'secundario ficou com deleted_at, merged_into_id e merged_at' '1' \
  "$(psql_sql "SELECT count(*) FROM public.contacts WHERE id='22222222-2222-2222-2222-222222222222' AND deleted_at IS NOT NULL AND merged_into_id='11111111-1111-1111-1111-111111111111' AND merged_at IS NOT NULL")"
expect_eq 'nota do secundario foi para o principal' '11111111-1111-1111-1111-111111111111' \
  "$(psql_sql "SELECT contact_id::text FROM public.contact_notes WHERE id='33333333-3333-3333-3333-333333333333'")"
expect_eq 'trilha guardou 1 snapshot do secundario' '1' \
  "$(psql_sql "SELECT count(*) FROM public.contact_merge_audit WHERE secondary_contact_id='22222222-2222-2222-2222-222222222222' AND secondary_snapshot->>'email'='secundario@example.com'")"
expect_eq 'historia guardou o telefone original do secundario' '11111111-1111-1111-1111-111111111111' \
  "$(psql_sql "SELECT primary_contact_id::text FROM public.contact_merge_phone_history WHERE phone='+5500000000022'")"

# Repetir a chamada nao duplica nada.
expect_sqlstate 'repetir a mesclagem e recusado' 'contact_already_merged' \
  "SELECT public.merge_contacts_atomic('11111111-1111-1111-1111-111111111111', ARRAY['22222222-2222-2222-2222-222222222222']::uuid[], '{}'::jsonb)"
expect_eq 'trilha continua com 1 linha' '1' "$(psql_sql "SELECT count(*) FROM public.contact_merge_audit")"
expect_eq 'historia continua com 1 linha' '1' "$(psql_sql "SELECT count(*) FROM public.contact_merge_phone_history")"

# restore_contacts: recusa o mesclado e continua restaurando contato comum.
seed
set_as_admin
sessao "SELECT public.merge_contacts_atomic('11111111-1111-1111-1111-111111111111', ARRAY['22222222-2222-2222-2222-222222222222']::uuid[], '{}'::jsonb)" >/dev/null
expect_sqlstate 'restore_contacts recusa contato mesclado' 'Contato mesclado nao pode ser restaurado' \
  "SELECT public.restore_contacts(ARRAY['22222222-2222-2222-2222-222222222222']::uuid[])"
psql_sql "SET client_min_messages TO WARNING; INSERT INTO public.contacts (id, name, phone, deleted_at) VALUES ('44444444-4444-4444-4444-444444444444','Comum','+5500000000044', now())" >/dev/null
expect_eq 'restore_contacts continua restaurando contato comum na lixeira' '1' \
  "$(sessao "SELECT public.restore_contacts(ARRAY['44444444-4444-4444-4444-444444444444']::uuid[])")"

# Permissao: atendente sem admin recebe 42501.
seed
set_as_agent
expect_sqlstate 'atendente sem permissao recebe insufficient_privilege' 'insufficient_privilege' \
  "SELECT public.merge_contacts_atomic('11111111-1111-1111-1111-111111111111', ARRAY['22222222-2222-2222-2222-222222222222']::uuid[], '{}'::jsonb)"

# ACL: anon sem EXECUTE e RLS nas tabelas novas.
expect_eq 'anon sem EXECUTE em merge_contacts_atomic' '0' \
  "$(psql_sql "SELECT count(*) FROM information_schema.role_routine_grants WHERE routine_name='merge_contacts_atomic' AND grantee='anon'")"
expect_eq 'RLS ligada nas duas tabelas novas' '2' \
  "$(psql_sql "SELECT count(*) FROM pg_class WHERE relname IN ('contact_merge_audit','contact_merge_phone_history') AND relrowsecurity")"

printf '\ncontact-merge-preserva-dados: OK (%d verificacoes)\n' "$passed"
