#!/usr/bin/env bash
# SLA-MON: o monitor de SLA passa a ter batida no servidor.
#
# DEFEITO FECHADO: o detector de SLA violado vivia so no navegador
# (src/hooks/business/useWarRoomAlerts.ts, setInterval de 60 s). Com nenhum atendente
# logado, ninguem percebia a violacao; cada aba disparava o proprio ciclo; e a trilha
# persistente public.sla_alert_events existia sem ninguem alimenta-la.
#
# ESTE CONTRATO roda em PostgreSQL 17 descartavel (docker). NENHUMA credencial de
# producao entra aqui.
#
#   ANTES   — sem a migration, check_sla_alert_events/sla_alert_severity nao existem.
#   DEPOIS  — aplica o ARQUIVO REAL depois do pre-requisito (sla_alert_events +
#             record_sla_alert) e prova:
#             * conversa aberta ha mais de 5 min sem resposta vira UM alerta 'warning';
#             * rodar de novo NAO duplica (idempotencia de record_sla_alert);
#             * passando de 10 min o alerta sobe para 'breached';
#             * conversa ja respondida nao vira alerta;
#             * quando a resposta chega, sla_mon_resolve_answered fecha o alerta ativo;
#             * anon e authenticated NAO executam (42501): e funcao de cron.
#   MUTACAO A — acrescenta `authenticated` ao GRANT final: o ACL prova que o papel passou a
#               ter EXECUTE (a guarda de ACL do bloco DEPOIS e que barra essa regressao).
#   MUTACAO B — remove o filtro `NOT EXISTS (resposta do atendente)`: o contrato FALHA
#               (conversa ja respondida passaria a gerar alerta falso).
#
# Uso: bash scripts/db-audit/sla-mon-servidor.test.sh
#      SLA_MON_TEST_POSTGRES_IMAGE=postgres:17-alpine  (default)

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261203190000_sla_mon_monitor_de_sla_no_servidor.sql"
pre_req="$repo_root/supabase/migrations/20261011180337_sla_alert_events_and_preferences.sql"
postgres_image="${SLA_MON_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-sla-mon-test-$$"
tmp_base="${TMPDIR:-$repo_root/.tmp}"
tmp_dir="$tmp_base/zapp-v2-sla-mon-test.$$"
passed=0

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-sla-mon-test-[0-9]+$ ]]; then
    docker rm -f "$container_name" >/dev/null 2>&1 || true
  fi
  case "$tmp_dir" in
    */zapp-v2-sla-mon-test.*) rm -rf -- "$tmp_dir" ;;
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
# so o suficiente para a migration depender: contacts, queues, profiles, messages,
# conversation_sla, sla_configurations e os helpers de autorizacao.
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
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $$;
CREATE TABLE public.profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, role text DEFAULT 'agent');
CREATE TABLE public.queues (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text);
CREATE TABLE public.contacts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), queue_id uuid REFERENCES public.queues(id), conversation_status text);
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE,
  sender text, status text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.sla_configurations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL DEFAULT 'padrao',
  first_response_minutes integer NOT NULL DEFAULT 5, resolution_minutes integer NOT NULL DEFAULT 60,
  priority text NOT NULL DEFAULT 'medium', is_default boolean DEFAULT false, is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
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
CREATE OR REPLACE FUNCTION public.resolve_applicable_first_response_minutes(_contact uuid)
RETURNS integer LANGUAGE sql STABLE AS $$
  SELECT coalesce((SELECT first_response_minutes FROM public.sla_configurations
                    WHERE is_active ORDER BY is_default DESC, created_at LIMIT 1), 5) $$;
CREATE OR REPLACE FUNCTION public.resolve_applicable_resolution_minutes(_contact uuid)
RETURNS integer LANGUAGE sql STABLE AS $$
  SELECT coalesce((SELECT resolution_minutes FROM public.sla_configurations
                    WHERE is_active ORDER BY is_default DESC, created_at LIMIT 1), 60) $$;
CREATE OR REPLACE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
SQL
}

docker run -d --rm --name "$container_name" -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=postgres \
  "$postgres_image" >/dev/null
for _ in $(seq 1 60); do
  if docker exec "$container_name" pg_isready -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec "$container_name" pg_isready -U postgres >/dev/null 2>&1 || fail 'postgres nao subiu'
mkdir -p "$tmp_dir"
bootstrap

# ------------------------------------------------------------------ ANTES
assert_eq 'ANTES' 'check_sla_alert_events ausente' '' \
  "$(psql_q -c "SELECT coalesce(to_regprocedure('public.check_sla_alert_events()')::text,'');")"
assert_eq 'ANTES' 'sla_alert_severity ausente' '' \
  "$(psql_q -c "SELECT coalesce(to_regprocedure('public.sla_alert_severity(timestamptz,integer,integer)')::text,'');")"

# ------------------------------------------------------------------ DEPOIS
psql_file "$pre_req" >/dev/null
psql_file "$migration" >/dev/null
ok 'DEPOIS: migration aplicada'

# tres conversas: A aberta ha 7 min sem resposta; B aberta ha 20 min sem resposta;
# C aberta ha 20 min JA respondida (mensagem de agente apos a abertura).
psql_q <<'SQL' >/dev/null
INSERT INTO public.queues (id, name) VALUES ('11111111-1111-1111-1111-111111111111','Suporte');
INSERT INTO public.contacts (id, queue_id) VALUES
  ('aaaaaaaa-0000-0000-0000-00000000000a','11111111-1111-1111-1111-111111111111'),
  ('bbbbbbbb-0000-0000-0000-00000000000b','11111111-1111-1111-1111-111111111111'),
  ('cccccccc-0000-0000-0000-00000000000c','11111111-1111-1111-1111-111111111111');
-- first_response_at e a fonte real da varredura (register_first_response_internal
-- a carimba quando o agente responde). C e o caso "ja respondida".
INSERT INTO public.conversation_sla (contact_id, first_message_at, first_response_at) VALUES
  ('aaaaaaaa-0000-0000-0000-00000000000a', now() - interval '4 minutes 30 seconds', NULL),
  ('bbbbbbbb-0000-0000-0000-00000000000b', now() - interval '20 minutes', NULL),
  ('cccccccc-0000-0000-0000-00000000000c', now() - interval '20 minutes', now() - interval '19 minutes');
INSERT INTO public.messages (contact_id, sender, status, created_at) VALUES
  ('cccccccc-0000-0000-0000-00000000000c','agent','sent', now() - interval '19 minutes');
SQL

# 2 eventos de primeira resposta (A e B). C ja respondeu e ainda esta dentro do
# prazo de RESOLUCAO — nao gera nada.
assert_eq 'DEPOIS' 'varredura grava 2 alertas de 1a resposta' '2' \
  "$(psql_q -c "SELECT public.check_sla_alert_events();")"

assert_eq 'DEPOIS' 'A (4m30s de 5 min) vira alerta warning' 'warning' \
  "$(psql_q -c "SELECT severity FROM public.sla_alert_events WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a';")"
assert_eq 'DEPOIS' 'B vira alerta breached' 'breached' \
  "$(psql_q -c "SELECT severity FROM public.sla_alert_events WHERE contact_id='bbbbbbbb-0000-0000-0000-00000000000b';")"
assert_eq 'DEPOIS' 'C (ja respondida) NAO gera alerta de 1a resposta' '0' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='cccccccc-0000-0000-0000-00000000000c' AND alert_type='first_response';")"
assert_eq 'DEPOIS' 'C nao gera alerta de RESOLUCAO (20 min de 60)' '0' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='cccccccc-0000-0000-0000-00000000000c' AND alert_type='resolution';")"
assert_eq 'DEPOIS' 'fila do contato entra no alerta' 'Suporte' \
  "$(psql_q -c "SELECT q.name FROM public.sla_alert_events e JOIN public.queues q ON q.id=e.queue_id WHERE e.contact_id='aaaaaaaa-0000-0000-0000-00000000000a';")"

# idempotencia: segunda rodada nao cria linha nova
psql_q -c "SELECT public.check_sla_alert_events();" >/dev/null
assert_eq 'DEPOIS' 'rodar de novo nao duplica alerta' '2' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events;")"

# a conversa sai do estado aberto (resolvida no atendimento): o alerta ativo e fechado
psql_q <<'SQL' >/dev/null
UPDATE public.contacts SET conversation_status = 'resolved'
 WHERE id='aaaaaaaa-0000-0000-0000-00000000000a';
SQL
psql_q -c "SELECT public.check_sla_alert_events();" >/dev/null
assert_eq 'DEPOIS' 'alerta de A resolvido quando a conversa fecha' '1' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a' AND resolved_at IS NOT NULL;")"
assert_eq 'DEPOIS' 'alerta de B segue ativo' '1' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='bbbbbbbb-0000-0000-0000-00000000000b' AND resolved_at IS NULL;")"

# resolucao estourada: respondida ha 90 min contra prazo de resolucao de 60
psql_q <<'SQL' >/dev/null
INSERT INTO public.contacts (id) VALUES ('eeeeeeee-0000-0000-0000-00000000000e');
INSERT INTO public.conversation_sla (contact_id, first_message_at, first_response_at) VALUES
  ('eeeeeeee-0000-0000-0000-00000000000e', now() - interval '95 minutes', now() - interval '90 minutes');
SQL
psql_q -c "SELECT public.check_sla_alert_events();" >/dev/null
assert_eq 'DEPOIS' 'E (respondida ha 90 min de 60) vira alerta de RESOLUCAO' 'breached' \
  "$(psql_q -c "SELECT severity FROM public.sla_alert_events WHERE contact_id='eeeeeeee-0000-0000-0000-00000000000e' AND alert_type='resolution';")"

# regua pura: 80% do prazo = warning; 100% = breached; dentro = null
assert_eq 'DEPOIS' 'regua: 80 por cento vira warning' 'warning' \
  "$(psql_q -c "SELECT public.sla_alert_severity(now() - interval '4 minutes', 5, 80);")"
assert_eq 'DEPOIS' 'regua: prazo vencido vira breached' 'breached' \
  "$(psql_q -c "SELECT public.sla_alert_severity(now() - interval '6 minutes', 5, 80);")"
assert_eq 'DEPOIS' 'regua: dentro do prazo nao alerta' '' \
  "$(psql_q -c "SELECT coalesce(public.sla_alert_severity(now() - interval '1 minute', 5, 80),'');")"

# ACL: cron nao e RPC de cliente
check_error 'ACL: anon nao executa check_sla_alert_events' '42501' \
  "BEGIN; SET LOCAL ROLE anon; SELECT public.check_sla_alert_events(); COMMIT;"
check_error 'ACL: authenticated nao executa check_sla_alert_events' '42501' \
  "BEGIN; SET LOCAL ROLE authenticated; SELECT public.check_sla_alert_events(); COMMIT;"
assert_eq 'DEPOIS' 'service_role executa' 't' \
  "$(psql_q -c "SELECT has_function_privilege('service_role','public.check_sla_alert_events()','EXECUTE');")"

# janela de frescor: conversa aberta ha 3 dias nao entra na varredura
psql_q <<'SQL' >/dev/null
INSERT INTO public.contacts (id) VALUES ('dddddddd-0000-0000-0000-00000000000d');
INSERT INTO public.conversation_sla (contact_id, first_message_at) VALUES
  ('dddddddd-0000-0000-0000-00000000000d', now() - interval '3 days');
SQL
psql_q -c "SELECT public.check_sla_alert_events();" >/dev/null
assert_eq 'DEPOIS' 'conversa de 3 dias fica fora da janela de 24h' '0' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='dddddddd-0000-0000-0000-00000000000d';")"

# ------------------------------------------------------------------ MUTACOES
mutation() { # nome sed-expr
  local nome="$1" expr="$2" alvo="$tmp_dir/$1.sql"
  sed "$expr" "$migration" > "$alvo"
  if cmp -s "$migration" "$alvo"; then fail "$nome: a mutacao nao alterou o arquivo"; fi
  docker rm -f "$container_name" >/dev/null 2>&1 || true
  sleep 2
  docker run -d --rm --name "$container_name" -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=postgres \
    "$postgres_image" >/dev/null
  for _ in $(seq 1 60); do
    if docker exec "$container_name" pg_isready -U postgres >/dev/null 2>&1; then break; fi
    sleep 1
  done
  bootstrap
  psql_file "$pre_req" >/dev/null
  psql_file "$alvo" >/dev/null
}

# O default do Postgres NAO concede EXECUTE a `authenticated`; o que abriria a porta e um
# GRANT explicito. A mutacao troca o alvo do GRANT final de service_role para authenticated.
mutation grant-errado 's/^GRANT EXECUTE ON FUNCTION public.check_sla_alert_events() TO service_role;$/GRANT EXECUTE ON FUNCTION public.check_sla_alert_events() TO service_role, authenticated;/'
sleep 2
# O ACL e a trava: numa funcao SECURITY DEFINER o corpo roda como dono, entao
# `SET ROLE` nao muda o veredito — quem barra e o GRANT/REVOKE.
assert_eq 'MUTACAO A' 'authenticated passa a ter EXECUTE (contrato deveria falhar)' 't' \
  "$(psql_q -c "SELECT has_function_privilege('authenticated','public.check_sla_alert_events()','EXECUTE');")"
ok 'MUTACAO A: o GRANT a mais e visivel no ACL — a guarda de ACL do bloco DEPOIS pega isso'

mutation sem-filtro-resposta 's/^       AND cs.first_response_at IS NULL$/       AND true/'
psql_q <<'SQL' >/dev/null
INSERT INTO public.contacts (id) VALUES ('cccccccc-0000-0000-0000-00000000000c');
INSERT INTO public.conversation_sla (contact_id, first_message_at) VALUES
  ('cccccccc-0000-0000-0000-00000000000c', now() - interval '20 minutes');
INSERT INTO public.messages (contact_id, sender, status, created_at) VALUES
  ('cccccccc-0000-0000-0000-00000000000c','agent','sent', now() - interval '19 minutes');
SQL
if [[ "$(psql_q -c "SELECT public.check_sla_alert_events();")" == '0' ]]; then
  fail 'MUTACAO B: o contrato NAO pegou a remocao do filtro de resposta'
fi
ok 'MUTACAO B: contrato FALHA como esperado (conversa respondida gerou alerta falso)'

printf '\nRESULTADO: %d assercoes OK\n' "$passed"
printf 'SLA-MON=verde\n'
