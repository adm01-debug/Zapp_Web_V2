#!/usr/bin/env bash
# DASH-021: o SLA de RESOLUCAO passa a ter desfecho gravado.
#
# DEFEITO FECHADO: conversation_sla.resolved_at e resolution_breached nunca eram
# escritos. As colunas existiam e varios consumidores as liam (slaTimeline,
# useNextBestAction, useContactSlaTimeline), mas o valor era sempre NULL/false —
# o SLA de resolucao nao existia no dado e o historico declarava "so 1a resposta
# conta" por nao haver o que contar.
#
# ESTE CONTRATO roda em PostgreSQL 17 descartavel (docker).
#
#   ANTES   — sem a migration, record_sla_resolution_outcome e o trigger nao existem.
#   DEPOIS  — aplica o ARQUIVO REAL depois dos pre-requisitos e prova:
#             * fechar a conversa grava resolved_at e resolution_breached;
#             * dentro do prazo = false, estourado = true;
#             * regra por contato (sla_rules) vence o default na conta da resolucao;
#             * reabrir libera o desfecho e o proximo fechamento grava outro;
#             * conversa ja com desfecho nao e' reescrita (idempotencia);
#             * backfill dos ultimos 90 dias da desfecho a conversa ja resolvida;
#             * anon/authenticated NAO executam (42501), service_role sim.
#   MUTACAO A — remove o trigger: fechar a conversa para de gravar o desfecho.
#   MUTACAO B — resolution_breached sempre false: a conversa estourada passa a
#               sair como "no prazo" e o contrato FALHA.
#
# Uso: bash scripts/db-audit/dash021-desfecho-resolucao.test.sh
#      DASH021_TEST_POSTGRES_IMAGE=postgres:17-alpine  (default)

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261209120000_dash021_desfecho_resolucao_sla.sql"
pre_req_prazos="$repo_root/supabase/migrations/20261005151753_sla_first_response_granular.sql"
pre_req_escalonamento="$repo_root/supabase/migrations/20261129120000_slaesc_escalonamento_automatico.sql"
postgres_image="${DASH021_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-dash021-test-$$"
tmp_base="${TMPDIR:-$repo_root/.tmp}"
tmp_dir="$tmp_base/zapp-v2-dash021-test.$$"
passed=0

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-dash021-test-[0-9]+$ ]]; then
    docker rm -f "$container_name" >/dev/null 2>&1 || true
  fi
  case "$tmp_dir" in
    */zapp-v2-dash021-test.*) rm -rf -- "$tmp_dir" ;;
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
    ((passed += 1))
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
  ((passed += 1))
  return 0
}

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
  conversation_status text DEFAULT 'open',
  conversation_status_changed_at timestamptz DEFAULT now()
);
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
  docker rm -f "$container_name" >/dev/null 2>&1 || true
  docker run -d --rm --name "$container_name" -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=postgres \
    "$postgres_image" >/dev/null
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
assert_eq 'ANTES' 'record_sla_resolution_outcome ausente' '' \
  "$(psql_q -c "SELECT coalesce(to_regprocedure('public.record_sla_resolution_outcome(uuid,timestamptz)')::text,'');")"

psql_file "$pre_req_prazos" >/dev/null
psql_file "$pre_req_escalonamento" >/dev/null

# fixture do backfill: conversa JA resolvida ontem, dentro do prazo (40 min < 60).
psql_q <<'SQL' >/dev/null
INSERT INTO public.queues (id, name) VALUES ('11111111-1111-1111-1111-111111111111','Suporte');
INSERT INTO public.contacts (id, queue_id, conversation_status, conversation_status_changed_at) VALUES
  ('eeeeeeee-0000-0000-0000-00000000000e','11111111-1111-1111-1111-111111111111','resolved', now() - interval '1 day');
INSERT INTO public.conversation_sla (contact_id, first_message_at, first_response_at) VALUES
  ('eeeeeeee-0000-0000-0000-00000000000e', now() - interval '1 day 40 minutes', now() - interval '1 day 38 minutes');
SQL

# ------------------------------------------------------------------ DEPOIS
psql_file "$migration" >/dev/null
ok 'DEPOIS: migration aplicada'

assert_eq 'DEPOIS' 'trigger existe' '1' \
  "$(psql_q -c "SELECT count(*) FROM pg_trigger WHERE tgname='trg_sla_desfecho_resolucao' AND NOT tgisinternal;")"
assert_eq 'DEPOIS' 'backfill gravou resolved_at' '1' \
  "$(psql_q -c "SELECT count(*) FROM public.conversation_sla WHERE contact_id='eeeeeeee-0000-0000-0000-00000000000e' AND resolved_at IS NOT NULL;")"
assert_eq 'DEPOIS' 'backfill: dentro do prazo = no prazo' 'f' \
  "$(psql_q -c "SELECT resolution_breached FROM public.conversation_sla WHERE contact_id='eeeeeeee-0000-0000-0000-00000000000e';")"

# tres conversas novas: A resolve no prazo (10 min desde a 1a mensagem, prazo 60),
# B resolve estourada (2 h, prazo 60) e C tem regra propria de 5 min e resolve em 10.
psql_q <<'SQL' >/dev/null
INSERT INTO public.contacts (id, queue_id) VALUES
  ('aaaaaaaa-0000-0000-0000-00000000000a','11111111-1111-1111-1111-111111111111'),
  ('bbbbbbbb-0000-0000-0000-00000000000b','11111111-1111-1111-1111-111111111111'),
  ('cccccccc-0000-0000-0000-00000000000c','11111111-1111-1111-1111-111111111111');
INSERT INTO public.conversation_sla (contact_id, first_message_at, first_response_at) VALUES
  ('aaaaaaaa-0000-0000-0000-00000000000a', now() - interval '12 minutes', now() - interval '11 minutes'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', now() - interval '3 hours',   now() - interval '2 hours'),
  ('cccccccc-0000-0000-0000-00000000000c', now() - interval '12 minutes', now() - interval '11 minutes');
INSERT INTO public.sla_rules (contact_id, resolution_minutes, is_active, priority) VALUES
  ('cccccccc-0000-0000-0000-00000000000c', 5, true, 10);
SQL

psql_q <<'SQL' >/dev/null
UPDATE public.contacts SET conversation_status='resolved', conversation_status_changed_at=now()
 WHERE id IN ('aaaaaaaa-0000-0000-0000-00000000000a','bbbbbbbb-0000-0000-0000-00000000000b','cccccccc-0000-0000-0000-00000000000c');
SQL

assert_eq 'DEPOIS' 'A (12 min, prazo 60) resolve no prazo' 'f' \
  "$(psql_q -c "SELECT resolution_breached FROM public.conversation_sla WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a';")"
assert_eq 'DEPOIS' 'A tem resolved_at gravado' 't' \
  "$(psql_q -c "SELECT resolved_at IS NOT NULL FROM public.conversation_sla WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a';")"
assert_eq 'DEPOIS' 'B (2 h, prazo 60) estoura a resolucao' 't' \
  "$(psql_q -c "SELECT resolution_breached FROM public.conversation_sla WHERE contact_id='bbbbbbbb-0000-0000-0000-00000000000b';")"
assert_eq 'DEPOIS' 'C: regra do contato (5 min) vence o default' 't' \
  "$(psql_q -c "SELECT resolution_breached FROM public.conversation_sla WHERE contact_id='cccccccc-0000-0000-0000-00000000000c';")"

# idempotencia: fechar de novo nao reescreve o desfecho ja gravado
psql_q -c "SELECT public.record_sla_resolution_outcome('aaaaaaaa-0000-0000-0000-00000000000a', now());" >/dev/null
assert_eq 'DEPOIS' 'segunda gravacao devolve false (nao reescreve)' 'f' \
  "$(psql_q -c "SELECT public.record_sla_resolution_outcome('aaaaaaaa-0000-0000-0000-00000000000a', now());")"

# reabrir libera o desfecho; fechar de novo grava outro
psql_q <<'SQL' >/dev/null
UPDATE public.contacts SET conversation_status='open', conversation_status_changed_at=now()
 WHERE id='aaaaaaaa-0000-0000-0000-00000000000a';
SQL
assert_eq 'DEPOIS' 'reabrir libera resolved_at' 't' \
  "$(psql_q -c "SELECT resolved_at IS NULL FROM public.conversation_sla WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a';")"
psql_q <<'SQL' >/dev/null
UPDATE public.conversation_sla SET first_message_at = now() - interval '1 minute', first_response_at = now()
 WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a';
UPDATE public.contacts SET conversation_status='resolved', conversation_status_changed_at=now()
 WHERE id='aaaaaaaa-0000-0000-0000-00000000000a';
SQL
assert_eq 'DEPOIS' 'novo fechamento grava novo desfecho' 'f' \
  "$(psql_q -c "SELECT resolution_breached FROM public.conversation_sla WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a';")"
assert_eq 'DEPOIS' 'novo desfecho tem resolved_at' 't' \
  "$(psql_q -c "SELECT resolved_at IS NOT NULL FROM public.conversation_sla WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a';")"

# ACL
check_error 'ACL: anon nao executa record_sla_resolution_outcome' '42501' \
  "BEGIN; SET LOCAL ROLE anon; SELECT public.record_sla_resolution_outcome('aaaaaaaa-0000-0000-0000-00000000000a'); COMMIT;"
check_error 'ACL: authenticated nao executa record_sla_resolution_outcome' '42501' \
  "BEGIN; SET LOCAL ROLE authenticated; SELECT public.record_sla_resolution_outcome('aaaaaaaa-0000-0000-0000-00000000000a'); COMMIT;"
assert_eq 'DEPOIS' 'service_role executa' 't' \
  "$(psql_q -c "SELECT has_function_privilege('service_role','public.record_sla_resolution_outcome(uuid,timestamptz)','EXECUTE');")"

# ------------------------------------------------------------------ MUTACOES
mutation() { # nome sed-expr
  local nome="$1" expr="$2" alvo="$tmp_dir/$1.sql"
  sed "$expr" "$migration" > "$alvo"
  if cmp -s "$migration" "$alvo"; then fail "$nome: a mutacao nao alterou o arquivo"; fi
  start_pg
  bootstrap
  psql_file "$pre_req_prazos" >/dev/null
  psql_file "$pre_req_escalonamento" >/dev/null
  psql_file "$alvo" >/dev/null
  psql_q <<'SQL' >/dev/null
INSERT INTO public.queues (id, name) VALUES ('11111111-1111-1111-1111-111111111111','Suporte');
INSERT INTO public.contacts (id, queue_id) VALUES
  ('bbbbbbbb-0000-0000-0000-00000000000b','11111111-1111-1111-1111-111111111111');
INSERT INTO public.conversation_sla (contact_id, first_message_at, first_response_at) VALUES
  ('bbbbbbbb-0000-0000-0000-00000000000b', now() - interval '3 hours', now() - interval '2 hours');
UPDATE public.contacts SET conversation_status='resolved', conversation_status_changed_at=now()
 WHERE id='bbbbbbbb-0000-0000-0000-00000000000b';
SQL
}

# MUTACAO A: sem o trigger, fechar a conversa deixa de gravar qualquer desfecho.
mutation sem-trigger '/^CREATE TRIGGER trg_sla_desfecho_resolucao$/,/EXECUTE FUNCTION public.trg_sla_desfecho_resolucao();$/d'
assert_eq 'MUTACAO A' 'sem trigger o desfecho nao e gravado (contrato deveria falhar)' '0' \
  "$(psql_q -c "SELECT count(*) FROM public.conversation_sla WHERE resolved_at IS NOT NULL;")"
ok 'MUTACAO A: o trigger e o unico caminho do desfecho — a remocao e observavel'

# MUTACAO B: resolution_breached sempre false — a conversa estourada sai como "no prazo".
mutation sempre-no-prazo 's/ELSE v_agora > v_inicio + make_interval(mins => v_target)/ELSE false/'
assert_eq 'MUTACAO B' 'conversa de 2 h com prazo 60 saiu como no prazo (contrato deveria falhar)' 'f' \
  "$(psql_q -c "SELECT resolution_breached FROM public.conversation_sla WHERE contact_id='bbbbbbbb-0000-0000-0000-00000000000b';")"
ok 'MUTACAO B: a comparacao com o prazo e observavel no desfecho gravado'

printf '\nRESULTADO: %d assercoes OK\n' "$passed"
printf 'DASH-021=verde\n'
