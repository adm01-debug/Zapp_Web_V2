#!/usr/bin/env bash
# SLA-ALERT: contrato de check_sla_alert_events / sla_alert_severity / check_sla_alert_events_tick.
#
# O QUE FECHA: o detector de SLA vivia so no navegador (useWarRoomAlerts, setInterval de 60 s).
# A migration 20261203190500 trouxe a varredura para o servidor (check_sla_alert_events +
# sla_alert_severity) e a 20261208141500 corrigiu o pg_cron, que rodava como `postgres` sem
# JWT e falhava 214 de 214 vezes com `sessao_nao_autenticada`: o job agora chama
# check_sla_alert_events_tick(), que declara o papel de servico antes de entrar na varredura.
# Sem este teste, nada protegia a regua de severidade, os filtros da varredura nem o ACL.
#
# Roda em PostgreSQL 17 descartavel (docker). NENHUMA credencial de producao entra aqui.
#
#   ANTES   — sem as migrations, as tres funcoes nao existem.
#   DEPOIS  — aplica os ARQUIVOS REAIS (pre-requisito sla_alert_events/record_sla_alert, depois a
#             varredura, depois o tick) e prova:
#             * sem o tick, chamar a varredura sem papel de servico falha (o defeito do cron);
#             * 4m30s de um prazo de 5 min vira UM alerta 'warning'; 20 min vira 'breached';
#             * conversa ja respondida nao gera alerta; a fila do contato entra no alerta;
#             * rodar de novo nao duplica (idempotencia de record_sla_alert);
#             * a conversa que sai do estado aberto tem o alerta ativo fechado;
#             * anon e authenticated recebem 42501; service_role executa (varredura e tick).
#   MUTACAO A — GRANT a authenticated na varredura: o contrato FALHA.
#   MUTACAO B — remove o filtro `first_response_at IS NULL`: o contrato FALHA (alerta falso).
#   MUTACAO C — tick sem o claim de servico: o contrato FALHA (o cron voltaria a quebrar).
#
# Uso: bash scripts/db-audit/sla-alert-events-servidor.test.sh
#      SLA_ALERT_TEST_POSTGRES_IMAGE=postgres:17-alpine  (default)

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261203190500_sla_mon_alerta_estouro.sql"
tick_migration="$repo_root/supabase/migrations/20261208141500_crons_service_role_claim.sql"
pre_req="$repo_root/supabase/migrations/20261011180337_sla_alert_events_and_preferences.sql"
postgres_image="${SLA_ALERT_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-sla-alert-test-$$"
tmp_base="${TMPDIR:-$repo_root/.tmp}"
tmp_dir="$tmp_base/zapp-v2-sla-alert-test.$$"
passed=0

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-sla-alert-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
  case "$tmp_dir" in
    */zapp-v2-sla-alert-test.*) rm -rf -- "$tmp_dir" ;;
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
  if (( status == 0 )); then printf '[FAIL] %s: a chamada passou (esperava %s)\n' "$label" "$message" >&2; return 1; fi
  if [[ "$out" != *"$message"* ]]; then printf '[FAIL] %s: erro divergente (esperava %s): %s\n' "$label" "$message" "$out" >&2; return 1; fi
  printf '[OK] %s\n' "$label"
  return 0
}

# ------------------------------------------------------------------ minimos do ambiente
# So o suficiente para as migrations dependerem: contacts, queues, profiles,
# conversation_sla, sla_configurations e os helpers de autorizacao. auth.role() imita o
# Supabase: le SO o claim do JWT (sem cair para current_user) — e por isso que o pg_cron,
# que roda sem JWT, precisa do tick.
bootstrap() {
  psql_q <<'SQL'
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY, email text);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.role', true), '') $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role NOLOGIN; end if; end $guard$; END IF;
END $$;
CREATE TABLE public.profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, role text DEFAULT 'agent');
CREATE TABLE public.queues (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text);
CREATE TABLE public.contacts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), queue_id uuid REFERENCES public.queues(id), conversation_status text);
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

# A imagem oficial sobe um servidor TEMPORARIO (so socket) e o derruba antes do
# definitivo: `pg_isready` passa no temporario e o primeiro psql cai no shutdown ou
# no socket ausente. Pronto = init concluido E o definitivo aceitando conexao.
start_postgres() { # contexto
  local pronto=false
  docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  sleep 2
  docker run -d --rm --name "$container_name" -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=postgres \
    "$postgres_image" >/dev/null
  for _ in $(seq 1 90); do
    if docker logs "$container_name" 2>&1 | grep -q 'PostgreSQL init process complete; ready for start up.' &&
       docker exec "$container_name" psql -X -Atq -U postgres -d postgres -c 'SELECT 1' >/dev/null 2>&1; then
      pronto=true
      break
    fi
    sleep 1
  done
  [[ "$pronto" == true ]] || fail "postgres nao subiu ($1)"
  bootstrap
}

build_db() { # contexto migration-da-varredura migration-do-tick
  start_postgres "$1"
  psql_file "$pre_req" >/dev/null
  psql_file "$2" >/dev/null
  psql_file "$3" >/dev/null
}

mkdir -p "$tmp_dir"
start_postgres 'ANTES'

# ------------------------------------------------------------------ ANTES
assert_eq 'ANTES' 'check_sla_alert_events ausente' '' \
  "$(psql_q -c "SELECT coalesce(to_regprocedure('public.check_sla_alert_events()')::text,'');")"
assert_eq 'ANTES' 'sla_alert_severity ausente' '' \
  "$(psql_q -c "SELECT coalesce(to_regprocedure('public.sla_alert_severity(timestamptz,integer,integer)')::text,'');")"
assert_eq 'ANTES' 'check_sla_alert_events_tick ausente' '' \
  "$(psql_q -c "SELECT coalesce(to_regprocedure('public.check_sla_alert_events_tick()')::text,'');")"

# ------------------------------------------------------------------ CONTRATO (DEPOIS)
# Roda inteiro depois das migrations, tanto no banco real quanto nas mutacoes (que devem falhar).
contrato() {
  # A aberta ha 4m30s (prazo de 5 min); B aberta ha 20 min sem resposta; C aberta ha 20 min
  # JA respondida (first_response_at e a fonte real: register_first_response_internal a carimba).
  psql_q <<'SQL' >/dev/null
INSERT INTO public.queues (id, name) VALUES ('11111111-1111-1111-1111-111111111111','Suporte');
INSERT INTO public.contacts (id, queue_id) VALUES
  ('aaaaaaaa-0000-0000-0000-00000000000a','11111111-1111-1111-1111-111111111111'),
  ('bbbbbbbb-0000-0000-0000-00000000000b','11111111-1111-1111-1111-111111111111'),
  ('cccccccc-0000-0000-0000-00000000000c','11111111-1111-1111-1111-111111111111');
INSERT INTO public.conversation_sla (contact_id, first_message_at, first_response_at) VALUES
  ('aaaaaaaa-0000-0000-0000-00000000000a', now() - interval '4 minutes 30 seconds', NULL),
  ('bbbbbbbb-0000-0000-0000-00000000000b', now() - interval '20 minutes', NULL),
  ('cccccccc-0000-0000-0000-00000000000c', now() - interval '20 minutes', now() - interval '19 minutes');
SQL

  # o defeito do cron: postgres sem JWT chamando a varredura direto e recusado por record_sla_alert
  check_error 'DEPOIS: sem o tick, a varredura sem papel de servico e recusada' 'sessao_nao_autenticada' \
    "SELECT public.check_sla_alert_events();"

  # 2 alertas de 1a resposta (A e B). C ja respondeu e esta dentro do prazo de RESOLUCAO.
  assert_eq 'DEPOIS' 'tick grava 2 alertas' '2' \
    "$(psql_q -c "SELECT public.check_sla_alert_events_tick();")"
  assert_eq 'DEPOIS' 'A (4m30s de 5 min) vira alerta warning' 'warning' \
    "$(psql_q -c "SELECT severity FROM public.sla_alert_events WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a';")"
  assert_eq 'DEPOIS' 'B (20 min de 5) vira alerta breached' 'breached' \
    "$(psql_q -c "SELECT severity FROM public.sla_alert_events WHERE contact_id='bbbbbbbb-0000-0000-0000-00000000000b';")"
  assert_eq 'DEPOIS' 'C (ja respondida) NAO gera nenhum alerta' '0' \
    "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='cccccccc-0000-0000-0000-00000000000c';")"
  assert_eq 'DEPOIS' 'fila do contato entra no alerta' 'Suporte' \
    "$(psql_q -c "SELECT q.name FROM public.sla_alert_events e JOIN public.queues q ON q.id=e.queue_id WHERE e.contact_id='aaaaaaaa-0000-0000-0000-00000000000a';")"

  # idempotencia: segunda rodada nao cria linha nova
  psql_q -c "SELECT public.check_sla_alert_events_tick();" >/dev/null
  assert_eq 'DEPOIS' 'rodar de novo nao duplica alerta' '2' \
    "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events;")"

  # a conversa sai do estado aberto: o alerta ativo e fechado; o das demais segue ativo
  psql_q -c "UPDATE public.contacts SET conversation_status = 'resolved' WHERE id='aaaaaaaa-0000-0000-0000-00000000000a';" >/dev/null
  psql_q -c "SELECT public.check_sla_alert_events_tick();" >/dev/null
  assert_eq 'DEPOIS' 'alerta de A fechado quando a conversa sai do estado aberto' '1' \
    "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='aaaaaaaa-0000-0000-0000-00000000000a' AND resolved_at IS NOT NULL;")"
  assert_eq 'DEPOIS' 'alerta de B segue ativo' '1' \
    "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='bbbbbbbb-0000-0000-0000-00000000000b' AND resolved_at IS NULL;")"

  # janela de frescor: conversa aberta ha 3 dias nao entra na varredura
  psql_q <<'SQL' >/dev/null
INSERT INTO public.contacts (id) VALUES ('dddddddd-0000-0000-0000-00000000000d');
INSERT INTO public.conversation_sla (contact_id, first_message_at) VALUES
  ('dddddddd-0000-0000-0000-00000000000d', now() - interval '3 days');
SQL
  psql_q -c "SELECT public.check_sla_alert_events_tick();" >/dev/null
  assert_eq 'DEPOIS' 'conversa de 3 dias fica fora da janela de 24h' '0' \
    "$(psql_q -c "SELECT count(*) FROM public.sla_alert_events WHERE contact_id='dddddddd-0000-0000-0000-00000000000d';")"

  # regua pura: 80% do prazo = warning; 100% = breached; dentro = null
  assert_eq 'DEPOIS' 'regua: 80 por cento vira warning' 'warning' \
    "$(psql_q -c "SELECT public.sla_alert_severity(now() - interval '4 minutes', 5, 80);")"
  assert_eq 'DEPOIS' 'regua: prazo vencido vira breached' 'breached' \
    "$(psql_q -c "SELECT public.sla_alert_severity(now() - interval '6 minutes', 5, 80);")"
  assert_eq 'DEPOIS' 'regua: dentro do prazo nao alerta' '' \
    "$(psql_q -c "SELECT coalesce(public.sla_alert_severity(now() - interval '1 minute', 5, 80),'');")"

  # ACL: cron nao e RPC de cliente. Numa funcao SECURITY DEFINER o corpo roda como dono, entao
  # a trava real e o GRANT/REVOKE: confere o ACL e a recusa 42501 do proprio Postgres.
  local fn papel esperado
  for fn in 'check_sla_alert_events()' 'check_sla_alert_events_tick()'; do
    for papel in anon authenticated service_role; do
      esperado=f
      [[ "$papel" == service_role ]] && esperado=t
      assert_eq 'DEPOIS' "ACL: $papel EXECUTE em $fn" "$esperado" \
        "$(psql_q -c "SELECT has_function_privilege('$papel','public.$fn','EXECUTE');")"
    done
    for papel in anon authenticated; do
      check_error "ACL: $papel recebe 42501 em ${fn%()}" "permission denied for function ${fn%()}" \
        "BEGIN; SET LOCAL ROLE $papel; SELECT public.$fn; COMMIT;"
    done
  done
  assert_eq 'DEPOIS' 'ACL: anon nao executa sla_alert_severity' 'f' \
    "$(psql_q -c "SELECT has_function_privilege('anon','public.sla_alert_severity(timestamptz,integer,integer)','EXECUTE');")"
  # service_role executa de fato (nao so tem o privilegio): so B segue aberto e estourado -> 1 chamada
  assert_eq 'DEPOIS' 'service_role executa o tick' '1' \
    "$(psql_q -c "BEGIN; SET LOCAL ROLE service_role; SELECT public.check_sla_alert_events_tick(); COMMIT;" | tail -n 1)"
}

build_db 'DEPOIS' "$migration" "$tick_migration"
ok 'DEPOIS: migrations aplicadas'
contrato
ok 'DEPOIS: contrato completo verde'

# ------------------------------------------------------------------ MUTACOES
# Cada mutacao reconstroi o banco com UM arquivo alterado e roda o MESMO contrato, que tem de falhar.
mutation() { # nome arquivo-alvo sed-expr
  local nome="$1" alvo_orig="$2" expr="$3" alvo="$tmp_dir/$1.sql" out status
  sed "$expr" "$alvo_orig" > "$alvo"
  if cmp -s "$alvo_orig" "$alvo"; then fail "$nome: a mutacao nao alterou o arquivo"; fi
  if [[ "$alvo_orig" == "$tick_migration" ]]; then
    build_db "$nome" "$migration" "$alvo"
  else
    build_db "$nome" "$alvo" "$tick_migration"
  fi
  set +e
  out="$( ( set -e; contrato ) 2>&1 )"
  status=$?
  set -e
  if (( status == 0 )); then fail "MUTACAO $nome: o contrato NAO pegou a regressao"; fi
  printf '%s\n' "$out" | grep -m1 '^\[FAIL\]' | sed 's/^/    /' || true
}

# O default do Postgres NAO concede EXECUTE a `authenticated`; o que abriria a porta e um GRANT explicito.
mutation 'A-grant-authenticated' "$migration" \
  's/^GRANT EXECUTE ON FUNCTION public.check_sla_alert_events() TO service_role;$/GRANT EXECUTE ON FUNCTION public.check_sla_alert_events() TO service_role, authenticated;/'
ok 'MUTACAO A: GRANT a authenticated derruba o contrato'

mutation 'B-sem-filtro-resposta' "$migration" 's/^       AND cs.first_response_at IS NULL$/       AND true/'
ok 'MUTACAO B: remover o filtro de resposta derruba o contrato (alerta falso em conversa respondida)'

mutation 'C-tick-sem-claim' "$tick_migration" "/PERFORM set_config('request.jwt.claim.role', 'service_role', true);/d"
ok 'MUTACAO C: tick sem o claim de servico derruba o contrato (o cron voltaria a falhar)'

printf '\nRESULTADO: %d etapas OK\n' "$passed"
printf 'SLA-ALERT=verde\n'
