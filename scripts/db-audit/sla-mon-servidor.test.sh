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
#   ANTES   — sem a migration, sla_mon_run/sla_mon_resolve_answered nao existem.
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
migration="$repo_root/supabase/migrations/20261204121000_sla_mon_cron_servidor.sql"
pre_req="$repo_root/supabase/migrations/20261011180337_sla_alert_events_and_preferences.sql"
postgres_image="${SLA_MON_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-sla-mon-test-$$"
tmp_base="${TMPDIR:-$repo_root/.tmp}"
tmp_dir="$tmp_base/zapp-v2-sla-mon-test.$$"
passed=0

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-sla-mon-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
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
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role NOLOGIN; end if; end $guard$; END IF;
END $$;
CREATE TABLE public.profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, role text DEFAULT 'agent');
CREATE TABLE public.queues (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text);
CREATE TABLE public.contacts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), queue_id uuid REFERENCES public.queues(id));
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
CREATE OR REPLACE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
SQL
}

docker run -d --rm --name "$container_name" -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=postgres \
  "$postgres_image" >/dev/null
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
  sleep 1
done
[[ "$pronto" == true ]] || fail 'postgres nao subiu'
mkdir -p "$tmp_dir"
bootstrap

# ------------------------------------------------------------------ ANTES
assert_eq 'ANTES' 'sla_mon_run ausente' '' \
  "$(psql_q -c "SELECT coalesce(to_regprocedure('public.sla_mon_run(integer)')::text,'');")"
assert_eq 'ANTES' 'sla_mon_resolve_answered ausente' '' \
  "$(psql_q -c "SELECT coalesce(to_regprocedure('public.sla_mon_resolve_answered()')::text,'');")"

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
INSERT INTO public.conversation_sla (contact_id, first_message_at) VALUES
  ('aaaaaaaa-0000-0000-0000-00000000000a', now() - interval '7 minutes'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', now() - interval '20 minutes'),
  ('cccccccc-0000-0000-0000-00000000000c', now() - interval '20 minutes');
INSERT INTO public.messages (contact_id, sender, status, created_at) VALUES
  ('cccccccc-0000-0000-0000-00000000000c','agent','sent', now() - interval '19 minutes');
SQL

assert_eq 'DEPOIS' 'varredura processa 2 conversas estouradas' '2' \
  "$(psql_q -c "SELECT public.sla_mon_run(72);")"

assert_eq 'DEPOIS' 'A vira alerta warning' 'warning' \
  "$(psql_q -c "SELECT severity FROM public.sla_alert_events WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a';")"
assert_eq 'DEPOIS' 'B vira alerta breached' 'breached' \
  "$(psql_q -c "SELECT severity FROM public.sla_alert_events WHERE contact_id='bbbbbbbb-0000-0000-0000-00000000000b';")"
assert_eq 'DEPOIS' 'C (ja respondida) NAO gera alerta' '0' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='cccccccc-0000-0000-0000-00000000000c';")"
assert_eq 'DEPOIS' 'fila do contato entra no alerta' 'Suporte' \
  "$(psql_q -c "SELECT q.name FROM public.sla_alert_events e JOIN public.queues q ON q.id=e.queue_id WHERE e.contact_id='aaaaaaaa-0000-0000-0000-00000000000a';")"

# idempotencia: segunda rodada nao cria linha nova
psql_q -c "SELECT public.sla_mon_run(72);" >/dev/null
assert_eq 'DEPOIS' 'rodar de novo nao duplica alerta' '2' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events;")"

# a resposta chega: o alerta ativo de A e fechado
psql_q <<'SQL' >/dev/null
-- a resposta chega DEPOIS do alerta ter sido gravado (senao nao ha o que resolver)
UPDATE public.conversation_sla SET first_response_at = now() + interval '1 second'
 WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a';
SQL
assert_eq 'DEPOIS' 'resolver fecha 1 alerta' '1' \
  "$(psql_q -c "SELECT public.sla_mon_resolve_answered();")"
assert_eq 'DEPOIS' 'alerta de A resolvido' '1' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a' AND resolved_at IS NOT NULL;")"
assert_eq 'DEPOIS' 'alerta de B segue ativo' '1' \
  "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='bbbbbbbb-0000-0000-0000-00000000000b' AND resolved_at IS NULL;")"

# ACL: cron nao e RPC de cliente
check_error 'ACL: anon nao executa sla_mon_run' '42501' \
  "BEGIN; SET LOCAL ROLE anon; SELECT public.sla_mon_run(72); COMMIT;"
check_error 'ACL: authenticated nao executa sla_mon_run' '42501' \
  "BEGIN; SET LOCAL ROLE authenticated; SELECT public.sla_mon_run(72); COMMIT;"
check_error 'ACL: authenticated nao executa sla_mon_resolve_answered' '42501' \
  "BEGIN; SET LOCAL ROLE authenticated; SELECT public.sla_mon_resolve_answered(); COMMIT;"
assert_eq 'DEPOIS' 'service_role executa' 't' \
  "$(psql_q -c "SELECT has_function_privilege('service_role','public.sla_mon_run(integer)','EXECUTE');")"

# janela fora da faixa e limitada (nao explode, nao varre o infinito)
# B continua estourado (20 min) e cabe na janela minima de 1h; a chamada nao explode
assert_eq 'DEPOIS' 'janela 0 vira 1h e ainda ve B' '1' \
  "$(psql_q -c "SELECT public.sla_mon_run(0);")"

# ------------------------------------------------------------------ MUTACOES
mutation() { # nome sed-expr
  local nome="$1" expr="$2" alvo="$tmp_dir/$1.sql"
  sed "$expr" "$migration" > "$alvo"
  if cmp -s "$migration" "$alvo"; then fail "$nome: a mutacao nao alterou o arquivo"; fi
  docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  docker run -d --rm --name "$container_name" -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=postgres \
    "$postgres_image" >/dev/null
  # Mesma espera do primeiro container: init concluido + definitivo aceitando conexao.
  pronto=false
  for _ in $(seq 1 90); do
    if docker logs "$container_name" 2>&1 | grep -q 'PostgreSQL init process complete; ready for start up.' &&
       docker exec "$container_name" psql -X -Atq -U postgres -d postgres -c 'SELECT 1' >/dev/null 2>&1; then
      pronto=true
      break
    fi
    sleep 1
  done
  [[ "$pronto" == true ]] || fail 'postgres nao subiu (mutacao)'
  bootstrap
  psql_file "$pre_req" >/dev/null
  psql_file "$alvo" >/dev/null
}

# O default do Postgres NAO concede EXECUTE a `authenticated`; o que abriria a porta e um
# GRANT explicito. A mutacao troca o alvo do GRANT final de service_role para authenticated.
mutation grant-errado 's/^GRANT EXECUTE ON FUNCTION public.sla_mon_run(integer) TO service_role;$/GRANT EXECUTE ON FUNCTION public.sla_mon_run(integer) TO service_role, authenticated;/'
# O ACL e a trava: numa funcao SECURITY DEFINER o corpo roda como dono, entao
# `SET ROLE` nao muda o veredito — quem barra e o GRANT/REVOKE.
assert_eq 'MUTACAO A' 'authenticated passa a ter EXECUTE (contrato deveria falhar)' 't' \
  "$(psql_q -c "SELECT has_function_privilege('authenticated','public.sla_mon_run(integer)','EXECUTE');")"
ok 'MUTACAO A: o GRANT a mais e visivel no ACL — a guarda de ACL do bloco DEPOIS pega isso'

mutation sem-filtro-resposta '/AND NOT EXISTS (/,/^           )$/d'
psql_q <<'SQL' >/dev/null
INSERT INTO public.contacts (id) VALUES ('cccccccc-0000-0000-0000-00000000000c');
INSERT INTO public.conversation_sla (contact_id, first_message_at) VALUES
  ('cccccccc-0000-0000-0000-00000000000c', now() - interval '20 minutes');
INSERT INTO public.messages (contact_id, sender, status, created_at) VALUES
  ('cccccccc-0000-0000-0000-00000000000c','agent','sent', now() - interval '19 minutes');
SQL
if [[ "$(psql_q -c "SELECT public.sla_mon_run(72);")" == '0' ]]; then
  fail 'MUTACAO B: o contrato NAO pegou a remocao do filtro de resposta'
fi
ok 'MUTACAO B: contrato FALHA como esperado (conversa respondida gerou alerta falso)'

printf '\nRESULTADO: %d assercoes OK\n' "$passed"
printf 'SLA-MON=verde\n'
