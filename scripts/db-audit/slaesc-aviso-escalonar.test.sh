#!/usr/bin/env bash
# SLA-ESC (parte 2): a faixa de escalonamento vira AVISO persistente.
#
# DEFEITO FECHADO: a 20261129120000 registrava as faixas 150/200/300% em
# sla_violations e parava ali. Nenhuma trilha de alerta era alimentada: quem nao
# estivesse com a War Room aberta (canal Realtime de conversation_sla) nunca
# sabia que a conversa passou do prazo.
#
# ESTE CONTRATO roda em PostgreSQL 17 descartavel (docker). NENHUMA credencial de
# producao entra aqui.
#
#   ANTES   — sem a migration, notify_sla_violations nao existe.
#   DEPOIS  — aplica o ARQUIVO REAL depois dos pre-requisitos (sla_alert_events e
#             a varredura SLA-ESC) e prova:
#             * faixa 300% de primeira resposta vira alerta 'breached';
#             * faixa 150% vira 'warning';
#             * a fila do contato entra no alerta;
#             * notified_at e' marcado e reexecutar NAO reavisa;
#             * subir de faixa (150 -> 200) gera um alerta novo, de severidade maior;
#             * violacao ja resolvida nao vira aviso;
#             * anon/authenticated NAO executam (42501), service_role sim.
#   MUTACAO A — remove o UPDATE de notified_at: a segunda rodada volta a avisar e o
#               contrato FALHA (era exatamente o bug de reavisar a cada ciclo).
#   MUTACAO B — troca o limiar de severidade de 200 para 300: a faixa de 200% passa a
#               sair como 'warning' e o contrato FALHA.
#
# Uso: bash scripts/db-audit/slaesc-aviso-escalonar.test.sh
#      SLAESC_TEST_POSTGRES_IMAGE=postgres:17-alpine  (default)

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261209110500_slaesc_aviso_ao_escalonar.sql"
pre_req_alertas="$repo_root/supabase/migrations/20261011180337_sla_alert_events_and_preferences.sql"
pre_req_prazos="$repo_root/supabase/migrations/20261005151753_sla_first_response_granular.sql"
pre_req_escalonamento="$repo_root/supabase/migrations/20261129120000_slaesc_escalonamento_automatico.sql"
postgres_image="${SLAESC_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-slaesc-test-$$"
tmp_base="${TMPDIR:-$repo_root/.tmp}"
tmp_dir="$tmp_base/zapp-v2-slaesc-test.$$"
passed=0

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-slaesc-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
  case "$tmp_dir" in
    */zapp-v2-slaesc-test.*) rm -rf -- "$tmp_dir" ;;
  esac
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
ok()   { printf '[OK] %s\n' "$1"; ((passed += 1)); }

psql_q()    { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
psql_file() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"; }

assert_eq() { # fase label esperado obtido
  local fase="$1" label="$2" expected="$3" actual="$4"
  if [[ "$actual" == "$expected" ]]; then
    printf '[OK] %s: %s = %s\n' "$fase" "$label" "$actual"
    return 0
  fi
  printf '[FAIL] %s: %s deveria ser %s, obtido %s\n' "$fase" "$label" "$expected" "$actual" >&2
  return 1
}

check_error() { # label mensagem sql
  local label="$1" message="$2" sql="$3" out status
  set +e
  out="$(docker exec -i "$container_name" psql -X -v VERBOSITY=verbose -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$sql" 2>&1)"
  status=$?
  set -e
  if (( status == 0 )); then printf '[FAIL] %s: a chamada passou (esperava %s)\n' "$label" "$message"; return 1; fi
  if [[ "$out" != *"$message"* ]]; then printf '[FAIL] %s: erro divergente (esperava %s): %s\n' "$label" "$message" "$out"; return 1; fi
  printf '[OK] %s\n' "$label"
  return 0
}

# ------------------------------------------------------------------ minimos do ambiente
# so o suficiente para as migrations dependerem: contacts, queues, profiles,
# sla_configurations, sla_rules, conversation_sla e os helpers de autorizacao.
bootstrap() {
  psql_q <<'SQL'
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY, email text);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(current_setting('request.jwt.claim.role', true), current_user) $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role NOLOGIN; end if; end $guard$; END IF;
END $$;
CREATE TABLE public.profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, role text DEFAULT 'agent');
CREATE TABLE public.queues (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text);
CREATE TABLE public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id uuid REFERENCES public.queues(id),
  assigned_to uuid REFERENCES public.profiles(id),
  company text, job_title text, contact_type text,
  conversation_status text DEFAULT 'open'
);
CREATE TABLE public.sla_configurations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL DEFAULT 'padrao',
  first_response_minutes integer NOT NULL DEFAULT 5, resolution_minutes integer NOT NULL DEFAULT 60,
  priority text NOT NULL DEFAULT 'medium', is_default boolean DEFAULT false, is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.sla_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE,
  company text, job_title text, contact_type text,
  queue_id uuid REFERENCES public.queues(id) ON DELETE CASCADE,
  agent_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  first_response_minutes integer, resolution_minutes integer,
  is_active boolean DEFAULT true, priority integer DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.conversation_sla (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE,
  sla_configuration_id uuid REFERENCES public.sla_configurations(id),
  first_message_at timestamptz NOT NULL DEFAULT now(),
  first_response_at timestamptz, resolved_at timestamptz,
  first_response_breached boolean DEFAULT false,
  resolution_breached boolean DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT true $$;
CREATE OR REPLACE FUNCTION public.is_contact_visible_to_user(_contact uuid, _uid uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT true $$;
CREATE OR REPLACE FUNCTION public.get_profile_id_for_user(_uid uuid) RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT id FROM public.profiles WHERE user_id = _uid LIMIT 1 $$;
CREATE OR REPLACE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
INSERT INTO public.sla_configurations (id, name, first_response_minutes, resolution_minutes, is_default, is_active)
VALUES ('99999999-9999-9999-9999-999999999999','padrao',5,60,true,true);
SQL
}

start_pg() {
  docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  docker run -d --rm --name "$container_name" -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=postgres \
    "$postgres_image" >/dev/null
  # A imagem oficial sobe um servidor TEMPORARIO (so socket) e o derruba antes do
  # definitivo: `pg_isready` passa no temporario e o primeiro psql cai no shutdown ou
  # no socket ausente. Pronto = init concluido E o definitivo aceitando conexao.
  local pronto=false
  for _ in $(seq 1 90); do
    if docker logs "$container_name" 2>&1 | grep -q 'PostgreSQL init process complete; ready for start up.' &&
       docker exec "$container_name" psql -X -Atq -U postgres -d postgres -c 'SELECT 1' >/dev/null 2>&1; then
      pronto=true
      break
    fi
    sleep 1
  done
  [[ "$pronto" == true ]] || fail 'postgres nao subiu'
}

start_pg
mkdir -p "$tmp_dir"
bootstrap

# ------------------------------------------------------------------ ANTES
assert_eq 'ANTES' 'notify_sla_violations ausente' '' \
  "$(psql_q -c "SELECT coalesce(to_regprocedure('public.notify_sla_violations()')::text,'');")"

# ------------------------------------------------------------------ DEPOIS
psql_file "$pre_req_prazos" >/dev/null
psql_file "$pre_req_alertas" >/dev/null
psql_file "$pre_req_escalonamento" >/dev/null
psql_file "$migration" >/dev/null
ok 'DEPOIS: migration aplicada'

assert_eq 'DEPOIS' 'coluna notified_at existe' 't' \
  "$(psql_q -c "SELECT count(*)=1 FROM information_schema.columns WHERE table_schema='public' AND table_name='sla_violations' AND column_name='notified_at';")"

# tres conversas abertas: F grave (12 min sem resposta, alvo 5 = 240% -> faixa 300),
# G aviso (8 min = 160% -> faixa 150) e H dentro do prazo (2 min).
psql_q <<'SQL' >/dev/null
INSERT INTO public.queues (id, name) VALUES ('11111111-1111-1111-1111-111111111111','Suporte');
INSERT INTO public.contacts (id, queue_id) VALUES
  ('aaaaaaaa-0000-0000-0000-00000000000a','11111111-1111-1111-1111-111111111111'),
  ('bbbbbbbb-0000-0000-0000-00000000000b','11111111-1111-1111-1111-111111111111'),
  ('cccccccc-0000-0000-0000-00000000000c','11111111-1111-1111-1111-111111111111');
INSERT INTO public.conversation_sla (contact_id, first_message_at) VALUES
  ('aaaaaaaa-0000-0000-0000-00000000000a', now() - interval '12 minutes'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', now() - interval '8 minutes'),
  ('cccccccc-0000-0000-0000-00000000000c', now() - interval '2 minutes');
SQL

# A varredura registra as faixas, mas ainda NAO avisa ninguem.
psql_q -c "SELECT public.check_sla_violations();" >/dev/null
assert_eq 'DEPOIS' 'varredura criou faixas sem aviso' '2' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_violations WHERE notified_at IS NULL AND resolved_at IS NULL;")"
assert_eq 'DEPOIS' 'A ainda nao tem alerta' '0' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a';")"

assert_eq 'DEPOIS' 'aviso converte as 2 faixas' '2' \
  "$(psql_q -c "SELECT public.notify_sla_violations();")"
assert_eq 'DEPOIS' 'A (300%) vira alerta breached' 'breached' \
  "$(psql_q -c "SELECT severity FROM public.sla_alert_events WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a' AND alert_type='first_response';")"
assert_eq 'DEPOIS' 'B (150%) vira alerta warning' 'warning' \
  "$(psql_q -c "SELECT severity FROM public.sla_alert_events WHERE contact_id='bbbbbbbb-0000-0000-0000-00000000000b' AND alert_type='first_response';")"
assert_eq 'DEPOIS' 'C (dentro do prazo) continua sem alerta' '0' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='cccccccc-0000-0000-0000-00000000000c';")"
assert_eq 'DEPOIS' 'fila do contato entra no alerta' 'Suporte' \
  "$(psql_q -c "SELECT q.name FROM public.sla_alert_events e JOIN public.queues q ON q.id=e.queue_id WHERE e.contact_id='aaaaaaaa-0000-0000-0000-00000000000a' LIMIT 1;")"
assert_eq 'DEPOIS' 'notified_at marcado nas 2 faixas' '2' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_violations WHERE notified_at IS NOT NULL;")"

# idempotencia: reexecutar nao reavisa nem duplica alerta
assert_eq 'DEPOIS' 'reexecutar nao reavisa' '0' \
  "$(psql_q -c "SELECT public.notify_sla_violations();")"
assert_eq 'DEPOIS' 'reexecutar nao duplica alerta' '2' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events;")"

# a faixa sobe (150% -> 200%): a linha nova nasce sem aviso e gera severidade maior
psql_q <<'SQL' >/dev/null
UPDATE public.conversation_sla SET first_message_at = now() - interval '11 minutes'
 WHERE contact_id='bbbbbbbb-0000-0000-0000-00000000000b';
SQL
psql_q -c "SELECT public.check_sla_violations();" >/dev/null
assert_eq 'DEPOIS' 'subiu de faixa: 1 faixa nova sem aviso' '1' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_violations WHERE notified_at IS NULL AND resolved_at IS NULL;")"
assert_eq 'DEPOIS' 'aviso da faixa nova sai' '1' \
  "$(psql_q -c "SELECT public.notify_sla_violations();")"
assert_eq 'DEPOIS' 'B agora tem alerta breached (faixa 200%)' 'breached' \
  "$(psql_q -c "SELECT severity FROM public.sla_alert_events WHERE contact_id='bbbbbbbb-0000-0000-0000-00000000000b' AND resolved_at IS NULL;")"
assert_eq 'DEPOIS' 'warning anterior de B foi fechado (1 alerta ativo)' '1' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='bbbbbbbb-0000-0000-0000-00000000000b' AND resolved_at IS NULL;")"

# conversa resolvida: a faixa ativa e fechada pela varredura e nao vira aviso
psql_q <<'SQL' >/dev/null
INSERT INTO public.contacts (id, queue_id) VALUES
  ('dddddddd-0000-0000-0000-00000000000d','11111111-1111-1111-1111-111111111111');
INSERT INTO public.conversation_sla (contact_id, first_message_at) VALUES
  ('dddddddd-0000-0000-0000-00000000000d', now() - interval '12 minutes');
SQL
psql_q -c "SELECT public.check_sla_violations();" >/dev/null
psql_q <<'SQL' >/dev/null
UPDATE public.contacts SET conversation_status = 'resolved'
 WHERE id='dddddddd-0000-0000-0000-00000000000d';
SQL
psql_q -c "SELECT public.check_sla_violations();" >/dev/null
assert_eq 'DEPOIS' 'faixa de conversa resolvida fica fechada' '0' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_violations WHERE contact_id='dddddddd-0000-0000-0000-00000000000d' AND resolved_at IS NULL;")"
assert_eq 'DEPOIS' 'resolvida nao gera pendencia de aviso' '0' \
  "$(psql_q -c "SELECT public.notify_sla_violations();")"

# ACL: cron nao e RPC de cliente
check_error 'ACL: anon nao executa notify_sla_violations' '42501' \
  "BEGIN; SET LOCAL ROLE anon; SELECT public.notify_sla_violations(); COMMIT;"
check_error 'ACL: authenticated nao executa notify_sla_violations' '42501' \
  "BEGIN; SET LOCAL ROLE authenticated; SELECT public.notify_sla_violations(); COMMIT;"
assert_eq 'DEPOIS' 'service_role executa' 't' \
  "$(psql_q -c "SELECT has_function_privilege('service_role','public.notify_sla_violations()','EXECUTE');")"
assert_eq 'DEPOIS' 'authenticated nao tem INSERT em sla_alert_events' 'f' \
  "$(psql_q -c "SELECT has_table_privilege('authenticated','public.sla_alert_events','INSERT');")"

# ------------------------------------------------------------------ MUTACOES
mutation() { # nome sed-expr
  local nome="$1" expr="$2" alvo="$tmp_dir/$1.sql"
  sed "$expr" "$migration" > "$alvo"
  if cmp -s "$migration" "$alvo"; then fail "$nome: a mutacao nao alterou o arquivo"; fi
  start_pg
  bootstrap
  psql_file "$pre_req_prazos" >/dev/null
  psql_file "$pre_req_alertas" >/dev/null
  psql_file "$pre_req_escalonamento" >/dev/null
  psql_file "$alvo" >/dev/null
  psql_q <<'SQL' >/dev/null
INSERT INTO public.queues (id, name) VALUES ('11111111-1111-1111-1111-111111111111','Suporte');
INSERT INTO public.contacts (id, queue_id) VALUES
  ('aaaaaaaa-0000-0000-0000-00000000000a','11111111-1111-1111-1111-111111111111'),
  ('bbbbbbbb-0000-0000-0000-00000000000b','11111111-1111-1111-1111-111111111111');
INSERT INTO public.conversation_sla (contact_id, first_message_at) VALUES
  ('aaaaaaaa-0000-0000-0000-00000000000a', now() - interval '12 minutes'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', now() - interval '11 minutes');
SQL
  psql_q -c "SELECT public.check_sla_violations();" >/dev/null
}

# MUTACAO A: com notified_at sempre NULL a faixa nunca fica marcada e todo ciclo reavisa.
mutation sem-marca 's/SET notified_at = v_agora/SET notified_at = NULL/'
primeira="$(psql_q -c "SELECT public.notify_sla_violations();")"
segunda="$(psql_q -c "SELECT public.notify_sla_violations();")"
# Sem a marca, as duas rodadas contam as mesmas faixas: e' exatamente o defeito que
# a coluna notified_at fecha. Se a segunda rodada zerasse, a mutacao passaria batida.
if [[ "$segunda" != '0' ]]; then
  ok "MUTACAO A: contrato FALHA como esperado (faixa sem marca reavisa: $primeira -> $segunda)"
else
  fail 'MUTACAO A: o contrato NAO pegou a falta da marca de aviso (segunda rodada zerou)'
fi

# MUTACAO B: limiar de severidade errado — 200% sairia como warning.
mutation limiar-300 "s/r.escalation_pct >= 200 THEN 'breached'/r.escalation_pct >= 300 THEN 'breached'/"
psql_q -c "SELECT public.notify_sla_violations();" >/dev/null
assert_eq 'MUTACAO B' 'faixa 200% saiu como warning (contrato deveria falhar)' 'warning' \
  "$(psql_q -c "SELECT severity FROM public.sla_alert_events WHERE contact_id='bbbbbbbb-0000-0000-0000-00000000000b';")"
ok 'MUTACAO B: o limiar de severidade e observavel no alerta gravado'

printf '\nRESULTADO: %d assercoes OK\n' "$passed"
printf 'SLA-ESC-AVISO=verde\n'
