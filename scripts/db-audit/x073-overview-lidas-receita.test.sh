#!/usr/bin/env bash
# X073: talkx_overview_stats devolve lidas, conversoes e receita.
#
# Bootstrap minimo (auth.uid, roles, talkx_campaigns/recipients/conversions e as
# tabelas que a RPC consulta) num PostgreSQL 17 descartavel. Aplica a MIGRATION
# REAL de 20261205230000 (que substitui a de 20261002631230) e prova com SQL:
#   (a) a migration aplica e e idempotente;
#   (b) current: read/read_rate_pct/conversions/revenue/segment_conversion_rate_pct
#       saem calculados (nao nulos) e batem com os dados gravados;
#   (c) previous: os mesmos campos no periodo anterior;
#   (d) daily: cada ponto traz read e conversions, com zero-fill no dia vazio;
#   (e) os campos que a X072 ja entregava continuam identicos (sem regressao);
#   (f) conversao fora do periodo nao entra; `occurred_at` e a data usada
#       (nao a data de criacao da linha).

set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
migration_prev="$repo_root/supabase/migrations/20261002631230_talkx_v4_x072_overview_stats.sql"
migration_x073="$repo_root/supabase/migrations/20261205230000_x073_overview_lidas_receita.sql"
postgres_image="${X073_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="x073-overview-test-$$"

cleanup() { docker rm -f -v "$container_name" >/dev/null 2>&1 || true; }
trap cleanup EXIT
fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
pass() { printf 'PASS: %s\n' "$1"; }
psql_test() { docker exec -i "$container_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }

docker run -d --name "$container_name" -e POSTGRES_PASSWORD=x073test "$postgres_image" >/dev/null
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

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  department_id uuid
);

CREATE TABLE public.talkx_campaigns (
  id uuid PRIMARY KEY,
  created_by uuid REFERENCES public.profiles(id),
  status text NOT NULL,
  audience_source text,
  started_at timestamptz,
  failed_count integer NOT NULL DEFAULT 0,
  outcome_unknown_count integer NOT NULL DEFAULT 0
);

CREATE TABLE public.talkx_recipients (
  id uuid PRIMARY KEY,
  campaign_id uuid NOT NULL REFERENCES public.talkx_campaigns(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL,
  sent_at timestamptz,
  delivered_at timestamptz,
  replied_at timestamptz,
  read_at timestamptz,
  status text NOT NULL DEFAULT 'sent'
);

CREATE TABLE public.talkx_conversions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.talkx_campaigns(id) ON DELETE CASCADE,
  recipient_id uuid REFERENCES public.talkx_recipients(id) ON DELETE SET NULL,
  value numeric,
  source text,
  external_ref text,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.talkx_links (id uuid PRIMARY KEY);
CREATE TABLE public.talkx_link_clicks (id uuid PRIMARY KEY, link_id uuid);
CREATE TABLE public.messages (id uuid PRIMARY KEY);
CREATE TABLE public.talkx_template_variants (id uuid PRIMARY KEY);

INSERT INTO public.profiles (id) VALUES ('10000000-0000-0000-0000-000000000001');

-- O bootstrap nao carrega as migrations de GRANT/RLS do projeto: service_role
-- (o papel da RPC em teste) recebe leitura como no Supabase.
GRANT SELECT ON public.profiles, public.talkx_campaigns, public.talkx_recipients,
  public.talkx_conversions TO service_role;

-- Periodo atual: 01/03/2026 00:00 -> 08/03/2026 00:00 (UTC).
-- Periodo anterior (mesmo tamanho): 22/02/2026 00:00 -> 01/03/2026 00:00.
INSERT INTO public.talkx_campaigns (id, created_by, status, audience_source, started_at, failed_count) VALUES
  ('e0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'completed', 'crm', '2026-03-02 10:00+00', 0),
  ('e0000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'completed', 'crm', '2026-02-24 10:00+00', 0);

-- Atual: 4 envios (3 entregues, 2 lidas, 2 respondidas), todos do mesmo contato
-- em 2 deles; conversoes: 2 contatos distintos, R$ 150 e R$ 50 -> 200.
INSERT INTO public.talkx_recipients (id, campaign_id, contact_id, sent_at, delivered_at, replied_at, read_at) VALUES
  ('d0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001',
   'a0000000-0000-0000-0000-000000000001', '2026-03-03 09:00+00', '2026-03-03 09:01+00', '2026-03-03 09:02+00', '2026-03-03 09:01+00'),
  ('d0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001',
   'a0000000-0000-0000-0000-000000000001', '2026-03-03 10:00+00', '2026-03-03 10:01+00', '2026-03-03 10:02+00', '2026-03-03 10:01+00'),
  ('d0000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000001',
   'a0000000-0000-0000-0000-000000000002', '2026-03-04 09:00+00', '2026-03-04 09:01+00', NULL, NULL),
  ('d0000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000001',
   'a0000000-0000-0000-0000-000000000003', '2026-03-04 11:00+00', NULL, NULL, NULL);

-- Anterior: 2 envios, 1 lida, 1 conversao de R$ 100.
INSERT INTO public.talkx_recipients (id, campaign_id, contact_id, sent_at, delivered_at, read_at) VALUES
  ('d0000000-0000-0000-0000-000000000011', 'e0000000-0000-0000-0000-000000000002',
   'a0000000-0000-0000-0000-000000000009', '2026-02-25 09:00+00', '2026-02-25 09:01+00', '2026-02-25 09:01+00'),
  ('d0000000-0000-0000-0000-000000000012', 'e0000000-0000-0000-0000-000000000002',
   'a0000000-0000-0000-0000-000000000010', '2026-02-25 10:00+00', NULL, NULL);

-- Conversoes do periodo atual: r01 (150) e r03 (50). A de r02 e uma segunda
-- conversao do MESMO contato (nao conta de novo no total de contatos).
-- Uma conversao criada em marco mas com occurred_at de janeiro NAO entra.
INSERT INTO public.talkx_conversions (campaign_id, recipient_id, value, source, occurred_at) VALUES
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 100, 'whatsapp', '2026-03-03 18:00+00'),
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',  50, 'manual',   '2026-03-04 18:00+00'),
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000003',  50, 'deal',     '2026-03-05 18:00+00'),
  ('e0000000-0000-0000-0000-000000000001', NULL,                                   999, 'api',      '2026-01-10 18:00+00');

-- Conversao do periodo anterior.
INSERT INTO public.talkx_conversions (campaign_id, recipient_id, value, source, occurred_at) VALUES
  ('e0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000011', 100, 'whatsapp', '2026-02-26 18:00+00');
SQL

for attempt in 1 2; do
  psql_test -q < "$migration_prev" >/dev/null || fail "20261002631230 falhou na aplicacao $attempt"
  psql_test -q < "$migration_x073" >/dev/null || fail "20261205230000 falhou na aplicacao $attempt"
done
pass "(a) migrations aplicam e sao idempotentes (2 aplicacoes verdes)"

overview() {
  docker exec -i "$container_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "SET ROLE service_role" \
    -c "SELECT public.talkx_overview_stats('$1'::timestamptz, '$2'::timestamptz)::text"
}

campo() { python3 -c "import json,sys;print(json.load(sys.stdin)$1)"; }

cur=$(overview '2026-03-01 00:00+00' '2026-03-08 00:00+00')
[ -n "$cur" ] || fail "(b) RPC nao retornou nada"

val() { printf '%s' "$cur" | campo "['current']['$1']"; }
eq() { [ "$(val "$1")" = "$2" ] || fail "(b) current.$1 = $(val "$1"), esperado $2"; }

eq read 2
eq read_rate_pct 50.0
eq conversions 2
eq revenue 200
eq segment_conversion_rate_pct 66.7
for f in read conversions revenue segment_conversion_rate_pct; do
  n=$(printf '%s' "$cur" | campo "['current']['$f']")
  [ "$n" != "None" ] || fail "(b) current.$f veio nulo"
done
pass "(b) current: read=2, read_rate_pct=50, conversions=2, revenue=200, segment_conversion_rate_pct=66.7"

pv=$(printf '%s' "$cur" | campo "['previous']")
[ "$pv" != "None" ] || fail "(c) previous veio nulo"
pval() { printf '%s' "$cur" | campo "['previous']['$1']"; }
[ "$(pval read)" = "1" ] || fail "(c) previous.read = $(pval read), esperado 1"
[ "$(pval conversions)" = "1" ] || fail "(c) previous.conversions = $(pval conversions), esperado 1"
[ "$(pval revenue)" = "100" ] || fail "(c) previous.revenue = $(pval revenue), esperado 100"
[ "$(pval read_rate_pct)" = "50.0" ] || fail "(c) previous.read_rate_pct = $(pval read_rate_pct), esperado 50"
pass "(c) previous: read=1, conversion=1 (R\$ 100), read_rate_pct=50"

dia() { printf '%s' "$cur" | python3 -c "import json,sys;d=[x for x in json.load(sys.stdin)['daily'] if x['day']=='$1'][0];print(d['read'],d['conversions'])"; }
[ "$(dia 2026-03-03)" = "2 1" ] || fail "(d) dia 03/03: lidas/conversoes = $(dia 2026-03-03), esperado '2 1'"
[ "$(dia 2026-03-04)" = "0 1" ] || fail "(d) dia 04/03: lidas/conversoes = $(dia 2026-03-04), esperado '0 1'"
[ "$(dia 2026-03-06)" = "0 0" ] || fail "(d) dia 06/03 (vazio): lidas/conversoes = $(dia 2026-03-06), esperado '0 0'"
pass "(d) daily: read/conversions por dia com zero-fill"

[ "$(val sent)" = "4" ] || fail "(e) current.sent = $(val sent), esperado 4"
[ "$(val delivered)" = "3" ] || fail "(e) current.delivered = $(val delivered), esperado 3"
[ "$(val replied)" = "2" ] || fail "(e) current.replied = $(val replied), esperado 2"
[ "$(val contacts_reached)" = "3" ] || fail "(e) current.contacts_reached = $(val contacts_reached), esperado 3"
[ "$(val delivery_rate_pct)" = "75.0" ] || fail "(e) current.delivery_rate_pct = $(val delivery_rate_pct), esperado 75"
[ "$(val reply_rate_pct)" = "50.0" ] || fail "(e) current.reply_rate_pct = $(val reply_rate_pct), esperado 50"
pass "(e) campos da X072 intactos (sent 4, delivered 3, replied 2, alcancados 3)"

[ "$(val revenue)" = "200" ] || fail "(f) conversao fora do periodo entrou na receita: $(val revenue)"
[ "$(val conversions)" = "2" ] || fail "(f) conversao fora do periodo entrou na contagem: $(val conversions)"
pass "(f) conversao com occurred_at fora do periodo nao entra"

# Filtro de origem do publico continua recortando as conversoes junto.
outra() {
  docker exec -i "$container_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "SET ROLE service_role" \
    -c "SELECT (public.talkx_overview_stats('2026-03-01 00:00+00','2026-03-08 00:00+00', p_audience_source => '$1'))::text"
}
[ "$(printf '%s' "$(outra planilha)" | python3 -c "import json,sys;d=json.load(sys.stdin)['current'];print(d['revenue'],d['conversions'])")" = "0 0" ] \
  || fail "(g) filtro de origem vazou conversao"
[ "$(printf '%s' "$(outra crm)" | python3 -c "import json,sys;d=json.load(sys.stdin)['current'];print(d['revenue'],d['conversions'])")" = "200 2" ] \
  || fail "(g) filtro de origem derrubou conversao valida"
pass "(g) filtro de audience_source tambem recorta conversoes/receita"
