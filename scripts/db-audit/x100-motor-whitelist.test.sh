#!/usr/bin/env bash
# X100: o motor de audiencia do Talk X le a whitelist OFICIAL.
#
# Bootstrap minimo (auth.uid, roles, contacts com as colunas tocadas,
# talkx_blacklist, talkx_settings, talkx_contato_attributes) num PostgreSQL 17
# descartavel. Aplica a MIGRATION REAL de 20261011003001 (tabela oficial +
# compilador) e a de 20261205220000 (motor lendo a tabela), e prova com SQL
# executado:
#   (a) migration aplica e e idempotente (2a aplicacao verde);
#   (b) campo presente na tabela oficial e ENVIADO => filtra (caminho tabela);
#   (c) campo `enabled = false` na tabela => 22023 (falha fechada, nada e
#       liberado por estar na tabela);
#   (d) campo que so existe na lista inline (tabela sem a linha) continua
#       funcionando => fallback preservado, nenhum filtro de hoje se perde;
#   (e) kind e operadores vem da tabela: campo number com operador `contains`
#       (valido no fallback de texto) e recusado com 22023;
#   (f) `source` decide o alias: campo de projecao entra por `a.` e campo de
#       contato por `c.` (ambos resolvem e retornam o contato certo).

set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
migration_fields="$repo_root/supabase/migrations/20261011003001_talkx_segment_fields.sql"
migration_motor="$repo_root/supabase/migrations/20261205220000_x100_motor_le_whitelist.sql"
postgres_image="${X100_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="x100-motor-whitelist-test-$$"

cleanup() { docker rm -f -v "$container_name" >/dev/null 2>&1 || true; }
trap cleanup EXIT
fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
pass() { printf 'PASS: %s\n' "$1"; }
psql_test() { docker exec -i "$container_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }

docker run -d --name "$container_name" -e POSTGRES_PASSWORD=x100test "$postgres_image" >/dev/null
# A imagem oficial sobe um servidor TEMPORARIO (so socket) e o derruba antes do
# definitivo: `pg_isready` passa no temporario e o primeiro psql cai no shutdown ou
# no socket ausente. Pronto = init concluido E o definitivo aceitando conexao.
pronto=false
for _ in $(seq 1 90); do
  if docker logs "$container_name" 2>&1 | grep -q 'PostgreSQL init process complete; ready for start up.' &&
     docker exec "$container_name" psql -X -Atq -U postgres -d postgres -c 'SELECT 1' >/dev/null 2>&1; then
    pronto=true
    break
  fi
  sleep 0.5
done
[[ "$pronto" == true ]] || fail "PostgreSQL descartavel nao subiu"

psql_test >/dev/null <<'SQL'
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $guard$; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if; end $guard$; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end $guard$; end if; end $guard$;

CREATE FUNCTION public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT true $$;

CREATE TABLE public.contacts (
  id uuid PRIMARY KEY,
  phone text NOT NULL,
  company text,
  city text,
  state text,
  email text,
  channel_type text,
  group_category text,
  lead_origin text,
  tags text[],
  assigned_to uuid,
  contact_type text,
  conversation_status text NOT NULL DEFAULT 'open',
  consent_status text,
  lead_score integer,
  risk_score integer,
  ai_priority text,
  ai_sentiment text,
  visible boolean NOT NULL DEFAULT true,
  is_lid_legacy boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);

CREATE TABLE public.talkx_blacklist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid,
  phone text,
  reason text,
  origin text NOT NULL DEFAULT 'manual',
  expires_at timestamptz,
  removed_at timestamptz
);

CREATE TABLE public.talkx_settings (
  key text PRIMARY KEY,
  value jsonb
);

CREATE TABLE public.talkx_contact_attributes (
  contact_id uuid PRIMARY KEY,
  relationship_stage text,
  rfm_segment text
);

-- c01: score 80 (alto, cliente); c02: score 10 (baixo, prospect)
INSERT INTO public.contacts (id, phone, company, lead_score, contact_type, consent_status) VALUES
  ('30000000-0000-0000-0000-000000000001', '5511900000001', 'Acme', 80, 'cliente', 'granted'),
  ('30000000-0000-0000-0000-000000000002', '5511900000002', 'Beta', 10, 'prospect', 'granted');

INSERT INTO public.talkx_contact_attributes (contact_id, relationship_stage, rfm_segment) VALUES
  ('30000000-0000-0000-0000-000000000001', 'negociacao', 'campeao'),
  ('30000000-0000-0000-0000-000000000002', 'prospeccao', 'novo');
SQL

# Aplica as migrations REAIS; a 2a aplicacao prova idempotencia.
for attempt in 1 2; do
  psql_test -q < "$migration_fields" >/dev/null || fail "20261011003001 falhou na aplicacao $attempt"
  psql_test -q < "$migration_motor" >/dev/null || fail "20261205220000 falhou na aplicacao $attempt"
done
pass "(a) migrations aplicam e sao idempotentes (2 aplicacoes verdes)"

# SQL que o MOTOR executa para a regra (auto_explain com plano aninhado, em log).
# A query do motor e a unica que parte de `FROM public.contacts c`; as demais
# linhas sao a chamada externa e contagens das RPCs consultadas.
# Predicado que o MOTOR monta para a regra. auto_explain (plano aninhado, em log)
# devolve o SQL dinamico executado pelo plpgsql; a query do motor e a unica que
# parte de `FROM public.contacts c`.
compile() {
  docker exec -i "$container_name" psql -X -U postgres -d postgres -Atq -v json="$1" 2>&1 <<'SQL' \
    | grep -F 'Query Text:' | grep -F 'FROM public.contacts c' | tail -1 \
    | sed -E 's/^.*Query Text: //'
LOAD 'auto_explain';
SET auto_explain.log_nested_statements = on;
SET auto_explain.log_min_duration = 0;
SET auto_explain.log_level = log;
SET client_min_messages = log;
SET ROLE service_role;
SELECT set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000001', false) \g /dev/null
SELECT count(*) FROM public.talkx_audience_query(:'json'::jsonb, NULL, false);
SQL
}

# Quantos contatos de teste passam pelo motor com a regra dada (service_role).
count_audience() {
  docker exec -i "$container_name" psql -X -U postgres -d postgres -Atq -v json="$1" <<'SQL'
SET ROLE service_role;
SET request.jwt.claim.sub TO '20000000-0000-0000-0000-000000000001';
SELECT count(*) FROM public.talkx_audience_query(:'json'::jsonb, NULL, false);
SQL
}

# Espera 22023 ao rodar o motor com a regra dada.
expect_22023() {
  local label="$1" json="$2" out status
  set +e
  out="$(psql_test -Atq -v json="$json" <<'SQL' 2>&1
SET ROLE service_role;
SET request.jwt.claim.sub TO '20000000-0000-0000-0000-000000000001';
SELECT count(*) FROM public.talkx_audience_query(:'json'::jsonb, NULL, false);
SQL
)"
  status=$?
  set -e
  (( status != 0 )) || { printf '%s\n' "$out" >&2; fail "$label: deveria falhar com 22023, mas passou"; }
  # 22023 = invalid_parameter_value: o psql mostra o nome, nao o codigo.
  if [[ "$out" == *"invalid_parameter_value"* || "$out" == *"invalid_talkx_audience_"* || "$out" == *"22023"* ]]; then :; else
    printf '%s\n' "$out" >&2; fail "$label: esperava 22023, veio outro erro"
  fi
  pass "$label"
}

# (b) campo da tabela e enviado => filtra
regra_score='{"groups":[{"match":"and","rules":[{"field":"lead_score","op":"gte","value":"50"}]}]}'
pred="$(compile "$regra_score")"
[[ "$pred" == *"c.lead_score"* ]] || fail "(b) predicado nao usou c.lead_score: $pred"
[[ "$(count_audience "$regra_score")" == "1" ]] || fail "(b) lead_score >= 50 deveria devolver 1 contato"
pass "(b) campo da tabela oficial e enviado e filtra (lead_score >= 50 => 1)"

# (c) campo desabilitado na tabela => falha fechada
psql_test -q >/dev/null <<'SQL'
UPDATE public.talkx_segment_fields SET enabled = false WHERE field = 'company';
SQL
expect_22023 "(c) campo desabilitado na tabela e recusado (22023), inclusive estando na lista inline" \
  '{"groups":[{"match":"and","rules":[{"field":"company","op":"eq","value":"Acme"}]}]}'
psql_test -q >/dev/null <<'SQL'
UPDATE public.talkx_segment_fields SET enabled = true WHERE field = 'company';
SQL

# (d) campo que so existe na lista inline continua funcionando (fallback)
psql_test -q >/dev/null <<'SQL'
INSERT INTO public.talkx_segment_fields (field, category, source, expr, kind, ops)
  VALUES ('sentinela_tabela', 'basico', 'contacts', 'company', 'text', ARRAY['eq','neq']);
DELETE FROM public.talkx_segment_fields WHERE field = 'sentinela_tabela';
SQL
# `company` existe na tabela e na lista: para provar o fallback, remove da tabela.
psql_test -q >/dev/null <<'SQL'
DELETE FROM public.talkx_segment_fields WHERE field = 'company';
SQL
[[ "$(count_audience '{"groups":[{"match":"and","rules":[{"field":"company","op":"eq","value":"Acme"}]}]}')" == "1" ]] \
  || fail "(d) company fora da tabela deveria cair no fallback inline e filtrar"
pass "(d) campo ausente da tabela cai no fallback inline (nenhum filtro de hoje se perde)"

# (e) kind/operadores vem da tabela: number + contains e recusado
expect_22023 "(e) kind da tabela manda: lead_score (number) com contains => 22023" \
  '{"groups":[{"match":"and","rules":[{"field":"lead_score","op":"contains","value":"5"}]}]}'

# (f) source decide o alias: projecao => a., contato => c.
pred_proj="$(compile '{"groups":[{"match":"and","rules":[{"field":"relationship_stage","op":"eq","value":"negociacao"}]}]}')"
[[ "$pred_proj" == *"a.relationship_stage"* ]] || fail "(f) projecao deveria usar a.relationship_stage: $pred_proj"
psql_test -q >/dev/null <<'SQL'
INSERT INTO public.talkx_segment_fields (field, category, source, expr, kind, ops)
  VALUES ('relationship_stage', 'comercial', 'talkx_contact_attributes', 'relationship_stage', 'enum', ARRAY['eq','neq','is_empty']),
         ('lead_score', 'comercial', 'contacts', 'lead_score', 'number', ARRAY['eq','gt','gte','lt','lte'])
ON CONFLICT (field) DO UPDATE SET source = EXCLUDED.source, kind = EXCLUDED.kind, ops = EXCLUDED.ops, enabled = true;
SQL
pred_proj="$(compile '{"groups":[{"match":"and","rules":[{"field":"relationship_stage","op":"eq","value":"negociacao"}]}]}')"
[[ "$pred_proj" == *"a.relationship_stage"* ]] || fail "(f) tabela com source de projecao deveria usar a.: $pred_proj"
[[ "$(count_audience '{"groups":[{"match":"and","rules":[{"field":"relationship_stage","op":"eq","value":"negociacao"}]}]}')" == "1" ]] \
  || fail "(f) filtro por estagio (projecao) deveria devolver 1 contato"
pred_contato="$(compile "$regra_score")"
[[ "$pred_contato" == *"c.lead_score"* ]] || fail "(f) campo de contacts deveria usar c.: $pred_contato"
pass "(f) source decide o alias (projecao a., contato c.) e ambos filtram"

printf '\nPASS: X100 - motor de audiencia le a whitelist oficial (talkx_segment_fields) com fallback preservado\n'