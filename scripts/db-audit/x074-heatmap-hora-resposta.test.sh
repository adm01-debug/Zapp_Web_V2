#!/usr/bin/env bash
# X074: mapa de calor da campanha pela hora da RESPOSTA.
#
# Bootstrap minimo (auth.uid, profiles, is_admin_or_supervisor, talkx_campaigns e
# talkx_recipients) num PostgreSQL 17 descartavel. Aplica a MIGRATION REAL de
# 20261108201000 (versao anterior) e a de 20261205231000, e prova:
#   (a) aplica e e idempotente;
#   (b) as celulas por ENVIO continuam identicas (sem regressao visual);
#   (c) `responded` cai na hora da RESPOSTA, nao na do envio;
#   (d) celula de envio sem resposta traz responded = 0 (nao nulo);
#   (e) a soma de `responded` = total de respostas da campanha (nada se perde,
#       nada se conta duas vezes);
#   (f) permissao: quem nao e dono nem admin recebe 42501.

set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
migration_prev="$repo_root/supabase/migrations/20261108201000_talkx_x074_analytics_rpcs.sql"
migration_x074="$repo_root/supabase/migrations/20261205231000_x074_heatmap_hora_da_resposta.sql"
postgres_image="${X074_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="x074-heatmap-test-$$"

cleanup() { if [ -n "${X074_KEEP:-}" ]; then docker rename "$container_name" x074dbg 2>/dev/null || true; else docker rm -f -v "$container_name" >/dev/null 2>&1 || true; fi; }
trap cleanup EXIT
fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
pass() { printf 'PASS: %s\n' "$1"; }
psql_test() { docker exec -i "$container_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }

docker run -d --name "$container_name" -e POSTGRES_PASSWORD=x074test "$postgres_image" >/dev/null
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

CREATE TABLE public.usuarios (user_id uuid PRIMARY KEY, is_admin boolean NOT NULL DEFAULT false);
CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT coalesce((SELECT u.is_admin FROM public.usuarios u WHERE u.user_id = _user_id), false) $$;
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  user_id uuid
);
CREATE TABLE public.talkx_campaigns (
  id uuid PRIMARY KEY,
  created_by uuid REFERENCES public.profiles(id),
  status text NOT NULL DEFAULT 'completed',
  audience_source text,
  started_at timestamptz,
  failed_count integer NOT NULL DEFAULT 0,
  outcome_unknown_count integer NOT NULL DEFAULT 0
);
CREATE TABLE public.talkx_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.talkx_campaigns(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL,
  sent_at timestamptz,
  delivered_at timestamptz,
  replied_at timestamptz,
  status text NOT NULL DEFAULT 'sent'
);

INSERT INTO public.profiles (id, user_id) VALUES
  ('10000000-0000-0000-0000-000000000001', '90000000-0000-0000-0000-000000000001');
INSERT INTO public.usuarios (user_id, is_admin) VALUES
  ('90000000-0000-0000-0000-000000000002', true),
  ('90000000-0000-0000-0000-000000000003', false);

INSERT INTO public.talkx_campaigns (id, created_by, status, started_at) VALUES
  ('e0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'completed', '2026-03-02 09:00+00');

-- Envios na SEGUNDA 09:00 BRT (12:00 UTC) de 02/03/2026.
--  - d01: enviado seg 09h, respondido seg 09h   -> envio 09h / resposta 09h
--  - d02: enviado seg 09h, respondido seg 18h   -> envio 09h / resposta 18h
--  - d03: enviado seg 09h, sem resposta          -> envio 09h
-- Envio na TERCA 10:00 BRT (13:00 UTC) de 03/03/2026.
--  - d04: respondido ter 10h                      -> envio ter 10h / resposta ter 10h
INSERT INTO public.talkx_recipients (campaign_id, contact_id, sent_at, delivered_at, replied_at) VALUES
  ('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
   '2026-03-02 12:00+00', '2026-03-02 12:01+00', '2026-03-02 12:30+00'),
  ('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
   '2026-03-02 12:00+00', '2026-03-02 12:01+00', '2026-03-02 21:00+00'),
  ('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003',
   '2026-03-02 12:00+00', '2026-03-02 12:01+00', NULL),
  ('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004',
   '2026-03-03 13:00+00', '2026-03-03 13:01+00', '2026-03-03 13:40+00');

GRANT USAGE ON SCHEMA auth TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated, anon, service_role;
GRANT SELECT ON public.profiles, public.usuarios, public.talkx_campaigns, public.talkx_recipients TO authenticated;
SQL

for attempt in 1 2; do
  psql_test -q < "$migration_prev" >/dev/null || fail "20261108201000 falhou na aplicacao $attempt"
  psql_test -q < "$migration_x074" >/dev/null || fail "20261205231000 falhou na aplicacao $attempt"
done
pass "(a) migrations aplicam e sao idempotentes (2 aplicacoes verdes)"

heat() {
  docker exec -i "$container_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "SET request.jwt.claim.sub = '$1'" \
    -c "SET ROLE authenticated" \
    -c "SELECT public.talkx_campaign_heatmap('e0000000-0000-0000-0000-000000000001')::text"
}
OWNER='90000000-0000-0000-0000-000000000001'
payload=$(heat "$OWNER")
[ -n "$payload" ] || fail "(b) RPC nao retornou nada"

q() { printf '%s' "$payload" | python3 -c "
import json,sys
d=json.load(sys.stdin)
$1
"; }

# (b) celulas por envio intactas: seg 09h com 3 enviados/3 entregues/2 respondidos; ter 10h com 1/1/1
# Uma celula por envio; os contadores de envio se repetem em cada linha de resposta
# da mesma hora de envio, entao se compara a celula, nunca a soma.
[ "$(q "print({(c['sent'],c['delivered'],c['replied']) for c in d['cells'] if c['dow']==1 and c['hour']==9} == {(3,3,2)})")" = "True" ] \
  || fail "(b) seg 09h enviados/entregues/respondidos != 3/3/2"
[ "$(q "print({(c['sent'],c['delivered'],c['replied']) for c in d['cells'] if c['dow']==2 and c['hour']==10} == {(1,1,1)})")" = "True" ] \
  || fail "(b) ter 10h enviados/entregues/respondidos != 1/1/1"
[ "$(q "print(len(d['cells']))")" = "3" ] || fail "(b) numero de celulas != 3 (seg 09h x2 horas de resposta + ter 10h)"
pass "(b) celulas por envio identicas (seg 09h: 3/3/2; ter 10h: 1)"

# (c) respostas pela hora da RESPOSTA: seg 09h = 1, seg 18h = 1, ter 10h = 1
[ "$(q "print(sum(c['responded'] for c in d['cells'] if c['responded_dow']==1 and c['responded_hour']==9))")" = "1" ] \
  || fail "(c) resposta seg 09h != 1"
[ "$(q "print(sum(c['responded'] for c in d['cells'] if c['responded_dow']==1 and c['responded_hour']==18))")" = "1" ] \
  || fail "(c) resposta seg 18h != 1 (resposta foi baldeada pela hora do envio?)"
[ "$(q "print(sum(c['responded'] for c in d['cells'] if c['responded_dow']==2 and c['responded_hour']==10))")" = "1" ] \
  || fail "(c) resposta ter 10h != 1"
pass "(c) responded cai na hora da resposta (seg 09h, seg 18h, ter 10h)"

# (d) celula sem resposta traz 0, nunca nulo
[ "$(q "import itertools;print(all(c['responded'] is not None for c in d['cells']))")" = "True" ] \
  || fail "(d) celula com responded nulo"
pass "(d) nenhuma celula com responded nulo"

# (e) soma = total de respostas (3)
[ "$(q "print(sum(c['responded'] for c in d['cells']))")" = "3" ] || fail "(e) soma de responded != 3"
# replied e por ENVIO: soma a celula distinta de cada hora de envio (seg 09h: 2 + ter 10h: 1 = 3)
[ "$(q "print(sum({(c['dow'],c['hour']):c['replied'] for c in d['cells']}.values()))")" = "3" ] \
  || fail "(e) soma de replied por envio != 3"
pass "(e) soma de responded = 3 = total de respostas"

# (f) sem permissao -> 42501
err=$(docker exec -i "$container_name" psql -X -Atq -U postgres -d postgres 2>&1 <<'SQL' || true
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000003', false);
SELECT public.talkx_campaign_heatmap('e0000000-0000-0000-0000-000000000001');
SQL
)
printf '%s' "$err" | grep -q "42501\|not found" || fail "(f) usuario sem permissao nao foi recusado: $err"
# admin (que nao e dono) enxerga
admin=$(heat '90000000-0000-0000-0000-000000000002')
[ -n "$admin" ] || fail "(f) admin nao conseguiu ler"
pass "(f) sem permissao 42501; admin le normalmente"

# (g) campanha inexistente -> 42501
err2=$(docker exec -i "$container_name" psql -X -Atq -U postgres -d postgres 2>&1 <<'SQL' || true
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000001', false);
SELECT public.talkx_campaign_heatmap('e0000000-0000-0000-0000-0000000000ff');
SQL
)
printf '%s' "$err2" | grep -q "42501\|not found" || fail "(g) campanha inexistente nao recusada: $err2"
pass "(g) campanha inexistente recusada (42501)"
