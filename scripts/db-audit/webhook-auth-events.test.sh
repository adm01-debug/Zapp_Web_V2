#!/usr/bin/env bash
# E021 -- falha de autenticacao do webhook vira evento, serie e alerta.
#
# BLOCO A -- estado ANTERIOR (defeito): sem a migration, public.webhook_auth_events nao
#            existe, nao ha RPC de registro nem de serie e o sinal `webhook_auth_falhas`
#            nao esta em ops_alert_thresholds: a rejeicao de credencial morria no console.
# BLOCO B -- migration aplicada: a tabela guarda instancia/motivo/forma/horario e NADA de
#            corpo ou token; RLS ligada sem policy (anon e authenticated nao leem); o
#            registro e exclusivo do service_role; descarta acima do teto por
#            instancia/minuto (antiabuso, endpoint publico); o alerta abre UM warroom_alert
#            por instancia e janela de 10 min e NAO repete; o expurgo apaga somente o que
#            passou de 30 dias; a serie exige admin/supervisor; o ROLLBACK extraido do
#            proprio arquivo desfaz tudo e reaplicar e idempotente.
#
# Executa como os papeis reais (authenticated/anon/service_role/postgres). O unico stub e o
# esquema `cron`, que emula a interface minima do pg_cron (schedule) para provar o
# AGENDAMENTO sem depender da extensao.
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261224140000_e021_webhook_auth_eventos.sql"
postgres_image="${E021_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-e021-webhook-auth-$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-e021-webhook-auth-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }

psql_sql() {
  docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"
}
psql_file() {
  [[ -f "$1" ]] || { printf '[FAIL] arquivo SQL ausente: %s\n' "$1" >&2; exit 1; }
  docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"
}
as_role() {
  local role="$1" jwt="$2" consulta="$3"
  docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "SET ROLE $role; SELECT set_config('request.jwt.claims', '$jwt', false); $consulta"
}
expect_value() {
  local l="$1" e="$2" consulta="$3" a
  a="$(psql_sql "$consulta" | tail -n1)"
  [[ "$a" == "$e" ]] || fail "$l: esperado '$e', obtido '$a'"
  printf '[PASS] %s\n' "$l"
}
expect_value_as() {
  local l="$1" e="$2" role="$3" j="$4" consulta="$5" a
  a="$(as_role "$role" "$j" "$consulta" | tail -n1)"
  [[ "$a" == "$e" ]] || fail "$l: esperado '$e', obtido '$a'"
  printf '[PASS] %s\n' "$l"
}
expect_error_role() {
  local l="$1" needle="$2" role="$3" j="$4" consulta="$5" out st
  set +e; out="$(as_role "$role" "$j" "$consulta" 2>&1)"; st=$?; set -e
  (( st == 0 )) && { printf '%s\n' "$out" >&2; fail "$l: deveria falhar, mas passou"; }
  [[ "$out" == *"$needle"* ]] || { printf '%s\n' "$out" >&2; fail "$l: esperava '$needle' no erro"; }
  printf '[PASS] %s\n' "$l"
}
expect_error() {
  local l="$1" needle="$2" consulta="$3" out st
  set +e; out="$(psql_sql "$consulta" 2>&1)"; st=$?; set -e
  (( st == 0 )) && { printf '%s\n' "$out" >&2; fail "$l: deveria falhar, mas passou"; }
  [[ "$out" == *"$needle"* ]] || { printf '%s\n' "$out" >&2; fail "$l: esperava '$needle' no erro"; }
  printf '[PASS] %s\n' "$l"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"

JWT_ADMIN='{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}'
JWT_AGENTE='{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated"}'
JWT_ANON='{"role":"anon"}'

printf '== container: %s (imagem %s) ==\n' "$container_name" "$postgres_image"
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null

ready=0
for _ in $(seq 1 90); do
  if psql_sql 'SELECT 1' >/dev/null 2>&1; then ready=$((ready + 1)); (( ready >= 2 )) && break; else ready=0; fi
  sleep 1
done
(( ready >= 2 )) || fail 'PostgreSQL descartavel nao ficou pronto de forma estavel'

tmp_dir="$(mktemp -d)"
on_exit() {
  local codigo=$?
  [[ -n "${tmp_dir:-}" ]] && rm -rf "$tmp_dir"
  cleanup
  exit "$codigo"
}
trap on_exit EXIT

printf '%s\n' 'do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end \$guard\$;' 'do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end \$guard\$;' 'CREATE ROLE service_role NOLOGIN BYPASSRLS;' '' 'CREATE SCHEMA auth;' 'CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE' '  AS $$ SELECT coalesce(' '       nullif(current_setting('\''request.jwt.claim.sub'\'', true), '\'''\''),' '       nullif(current_setting('\''request.jwt.claims'\'', true), '\'''\'')::jsonb ->> '\''sub'\''' '     )::uuid $$;' 'CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE' '  AS $$ SELECT coalesce(' '       nullif(current_setting('\''request.jwt.claim.role'\'', true), '\'''\''),' '       nullif(current_setting('\''request.jwt.claims'\'', true), '\'''\'')::jsonb ->> '\''role'\''' '     )::text $$;' 'GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;' '' 'CREATE TABLE public.user_roles (' '  user_id uuid NOT NULL,' '  role text NOT NULL,' '  PRIMARY KEY (user_id, role)' ');' 'CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role text) RETURNS boolean' '  LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '\''public'\''' '  AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;' 'CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean' '  LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '\''public'\''' '  AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('\''admin'\'','\''supervisor'\'')) $$;' 'GRANT EXECUTE ON FUNCTION public.has_role(uuid, text) TO anon, authenticated, service_role;' 'GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) TO anon, authenticated, service_role;' '' 'INSERT INTO public.user_roles (user_id, role) VALUES' '  ('\''55555555-5555-5555-5555-555555555555'\'', '\''admin'\''),' '  ('\''66666666-6666-6666-6666-666666666666'\'', '\''agent'\'');' '' '-- Cenario 2: limiares operacionais (forma real da tabela) e warroom_alerts com dedupe.' 'CREATE TABLE public.ops_alert_thresholds (' '  sinal text PRIMARY KEY,' '  limiar numeric NOT NULL,' '  unidade text,' '  habilitado boolean NOT NULL DEFAULT true,' '  descricao text,' '  updated_at timestamptz NOT NULL DEFAULT now()' ');' 'CREATE TABLE public.warroom_alerts (' '  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),' '  alert_type text NOT NULL,' '  title text NOT NULL,' '  message text,' '  source text,' '  dedupe_key text,' '  is_read boolean NOT NULL DEFAULT false,' '  created_at timestamptz NOT NULL DEFAULT now()' ');' 'CREATE UNIQUE INDEX ux_warroom_alerts_dedupe_key ON public.warroom_alerts (dedupe_key) WHERE dedupe_key IS NOT NULL;' > "$tmp_dir/pre.sql"

psql_file "$tmp_dir/pre.sql" >/dev/null

# Interface minima do pg_cron, para provar o agendamento sem a extensao. A
# migracao agenda quando `cron.job` existe (to_regclass), entao o stub e a
# propria marca de "pg_cron instalado".
printf '%s\n' 'CREATE SCHEMA IF NOT EXISTS cron;' 'CREATE TABLE cron.job (jobname text PRIMARY KEY, schedule text, command text);' 'CREATE FUNCTION cron.schedule(p_jobname text, p_schedule text, p_command text) RETURNS bigint LANGUAGE plpgsql AS ' '$fixture$' 'BEGIN INSERT INTO cron.job (jobname) VALUES (p_jobname) ON CONFLICT DO NOTHING; RETURN 1; END' '$fixture$' ';' > "$tmp_dir/pre_cron.sql"
psql_file "$tmp_dir/pre_cron.sql" >/dev/null
psql_sql "GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;" >/dev/null

# ---------- BLOCO A: estado ANTERIOR (defeito) ----------
expect_value 'A1 sem a migration nao existe webhook_auth_events' '0' "SELECT count(*) FROM pg_class WHERE oid = to_regclass('public.webhook_auth_events');"
expect_value 'A2 sem a migration nao existe a RPC de registro' '0' "SELECT count(*) FROM pg_proc WHERE proname = 'webhook_auth_event_register';"
expect_value 'A3 sem a migration nao existe a RPC de serie' '0' "SELECT count(*) FROM pg_proc WHERE proname = 'webhook_auth_event_series';"

# ---------- BLOCO B: migration aplicada ----------
psql_file "$migration" >/dev/null

expect_value 'B1 tabela criada' '1' "SELECT count(*) FROM pg_class WHERE oid = to_regclass('public.webhook_auth_events');"
expect_value 'B2 RLS ligada' 't' "SELECT relrowsecurity FROM pg_class WHERE oid = 'public.webhook_auth_events'::regclass;"
expect_value 'B3 nenhuma policy (leitura so por RPC/service_role)' '0' "SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'webhook_auth_events';"
expect_value 'B4 anon sem privilegio na tabela' 'f' "SELECT has_table_privilege('anon', 'public.webhook_auth_events', 'SELECT');"
expect_value 'B5 authenticated sem privilegio na tabela' 'f' "SELECT has_table_privilege('authenticated', 'public.webhook_auth_events', 'SELECT');"
expect_value 'B6 service_role pode gravar' 't' "SELECT has_table_privilege('service_role', 'public.webhook_auth_events', 'INSERT');"
expect_value 'B7 sinal webhook_auth_falhas registrado com limiar 10' '10' "SELECT limiar::text FROM public.ops_alert_thresholds WHERE sinal = 'webhook_auth_falhas';"
expect_value 'B8 check de motivo existe' '1' "SELECT count(*) FROM pg_constraint WHERE conname = 'webhook_auth_events_motivo_check';"
expect_value 'B9 indice por instancia e horario existe' '1' "SELECT count(*) FROM pg_indexes WHERE tablename = 'webhook_auth_events' AND indexname = 'ix_webhook_auth_events_instancia_created';"

# Registro como service_role: grava instancia, motivo e forma.
expect_value_as 'B10 service_role grava o evento' 'true' 'service_role' '{"role":"service_role"}' "SELECT (public.webhook_auth_event_register('INST-A', 'token-divergente', 'v2') IS NOT NULL)::text;"
expect_value 'B11 evento guarda instancia e motivo' 'INST-A|token-divergente' "SELECT instance_name || '|' || motivo FROM public.webhook_auth_events ORDER BY id DESC LIMIT 1;"
expect_error_role 'B12 authenticated nao consegue chamar o registro' 'permission denied' 'authenticated' "$JWT_AGENTE" "SELECT public.webhook_auth_event_register('X', 'token-ausente', NULL);"
expect_error_role 'B13 anon nao consegue chamar o registro' 'permission denied' 'anon' "$JWT_ANON" "SELECT public.webhook_auth_event_register('X', 'token-ausente', NULL);"
expect_error 'B14 motivo fora da lista e rejeitado' 'motivo invalido' "SELECT public.webhook_auth_event_register('INST-A', 'outro-motivo', NULL);"

# Antiabuso: acima do teto por instancia/minuto a gravacao e descartada em silencio.
psql_sql "INSERT INTO public.webhook_auth_events (instance_name, motivo) SELECT 'INST-TETO', 'token-ausente' FROM generate_series(1, 360);" >/dev/null
expect_value 'B15 acima do teto a gravacao e descartada (retorna null)' '' "SELECT coalesce(public.webhook_auth_event_register('INST-TETO', 'token-divergente', NULL)::text, '');"
expect_value 'B16 descarte nao grava linha extra' '360' "SELECT count(*) FROM public.webhook_auth_events WHERE instance_name = 'INST-TETO';"

# Alerta: 10 rejeicoes na mesma instancia na ultima janela de 60 s abre UM alerta.
psql_sql "DELETE FROM public.webhook_auth_events; DELETE FROM public.warroom_alerts;" >/dev/null
psql_sql "INSERT INTO public.webhook_auth_events (instance_name, motivo) SELECT 'INST-ALERTA', 'token-divergente' FROM generate_series(1, 10);" >/dev/null
psql_sql "SELECT public.webhook_auth_alert_check();" >/dev/null
expect_value 'B17 acima do limiar cria o alerta' '1' "SELECT count(*) FROM public.warroom_alerts WHERE source = 'webhook-auth-monitor';"
expect_value 'B18 alerta diz a instancia (sem pausar nada)' 't' "SELECT (message like '%INST-ALERTA%') FROM public.warroom_alerts WHERE source = 'webhook-auth-monitor' LIMIT 1;"
psql_sql "SELECT public.webhook_auth_alert_check();" >/dev/null
psql_sql "SELECT public.webhook_auth_alert_check();" >/dev/null
expect_value 'B19 mesma janela nao duplica o alerta' '1' "SELECT count(*) FROM public.warroom_alerts WHERE source = 'webhook-auth-monitor';"

psql_sql "DELETE FROM public.webhook_auth_events; DELETE FROM public.warroom_alerts;" >/dev/null
psql_sql "INSERT INTO public.webhook_auth_events (instance_name, motivo) SELECT 'INST-BAIXO', 'token-divergente' FROM generate_series(1, 3);" >/dev/null
psql_sql "SELECT public.webhook_auth_alert_check();" >/dev/null
expect_value 'B20 abaixo do limiar nao abre alerta' '0' "SELECT count(*) FROM public.warroom_alerts WHERE source = 'webhook-auth-monitor';"

psql_sql "UPDATE public.ops_alert_thresholds SET habilitado = false WHERE sinal = 'webhook_auth_falhas'; INSERT INTO public.webhook_auth_events (instance_name, motivo) SELECT 'INST-DESLIGADO', 'token-divergente' FROM generate_series(1, 20);" >/dev/null
psql_sql "SELECT public.webhook_auth_alert_check();" >/dev/null
expect_value 'B21 limiar desabilitado nao alarma' '0' "SELECT count(*) FROM public.warroom_alerts WHERE source = 'webhook-auth-monitor';"
psql_sql "UPDATE public.ops_alert_thresholds SET habilitado = true WHERE sinal = 'webhook_auth_falhas';" >/dev/null

# Expurgo: apaga > 30 dias, preserva o recente.
psql_sql "DELETE FROM public.webhook_auth_events;" >/dev/null
psql_sql "INSERT INTO public.webhook_auth_events (instance_name, motivo, created_at) VALUES ('INST-VELHO', 'hmac-invalido', now() - interval '31 days'), ('INST-NOVO', 'hmac-invalido', now() - interval '1 day');" >/dev/null
expect_value 'B22 expurgo remove somente o que passou de 30 dias' '1' "SELECT public.webhook_auth_event_prune();"
expect_value 'B23 o recente sobrevive ao expurgo' '1' "SELECT count(*) FROM public.webhook_auth_events;"
psql_sql "INSERT INTO public.webhook_auth_events (instance_name, motivo) SELECT 'INST-SERIE', 'token-ausente' FROM generate_series(1, 3);" >/dev/null
expect_value 'B23b serie enxerga 4 eventos recentes' '4' "SELECT count(*) FROM public.webhook_auth_events;"

# Serie: admin/supervisor leem; atendente comum nao.
expect_error_role 'B24 serie nega agente comum' 'acesso negado' 'authenticated' "$JWT_AGENTE" "SELECT public.webhook_auth_event_series(24);"
expect_value_as 'B25 admin le a serie e ve o total recente' '3' 'authenticated' "$JWT_ADMIN" "SELECT (public.webhook_auth_event_series(24) ->> 'total')::int;"
expect_value_as 'B26 serie traz o limiar configurado' '10' 'authenticated' "$JWT_ADMIN" "SELECT (public.webhook_auth_event_series(168) ->> 'limiar')::text;"
expect_error_role 'B27 anon nao executa a serie' 'permission denied' 'anon' "$JWT_ANON" "SELECT public.webhook_auth_event_series(24);"
expect_value 'B28 o registro e security definer com search_path fixo' 'true' "SELECT (prosecdef AND array_to_string(proconfig, ',') LIKE '%public, pg_catalog%')::text FROM pg_proc WHERE proname = 'webhook_auth_event_register';"
expect_value 'B29 a serie e security definer com search_path fixo' 'true' "SELECT (prosecdef AND array_to_string(proconfig, ',') LIKE '%public, pg_catalog%')::text FROM pg_proc WHERE proname = 'webhook_auth_event_series';"

# A guarda so agenda quando o schema `cron` (pg_cron) esta presente: sem ele,
# reaplicar a migration nao agenda nada e nao falha.
psql_sql "SET client_min_messages TO warning; DROP SCHEMA IF EXISTS cron CASCADE;" >/dev/null 2>&1
psql_file "$migration" >/dev/null
expect_value 'B29b sem pg_cron instalar a migration nao falha' '1' "SELECT count(*) FROM pg_class WHERE oid = to_regclass('public.webhook_auth_events');"
# Com a interface do pg_cron de volta, reaplicar agenda os dois jobs.
psql_file "$tmp_dir/pre_cron.sql" >/dev/null
psql_file "$migration" >/dev/null
expect_value 'B30 agendou o alerta de minuto' '1' "SELECT count(*) FROM cron.job WHERE jobname = 'webhook_auth_alert_check';"
expect_value 'B31 agendou o expurgo diario' '1' "SELECT count(*) FROM cron.job WHERE jobname = 'webhook_auth_event_prune';"
expect_value 'B32 reaplicar nao duplica o agendamento' '2' "SELECT count(*) FROM cron.job;"

# ---------- ROLLBACK extraido do PROPRIO arquivo da migration ----------
python3 - "$migration" > "$tmp_dir/rollback.sql" <<'PY'
import sys
for linha in open(sys.argv[1], encoding='utf-8').read().splitlines()[1:]:
    if not linha.startswith('--'):
        break
    corpo = linha[3:].strip()
    if corpo.startswith(('drop ', 'delete ')):
        print(corpo if corpo.endswith(';') else corpo + ';')
PY
[[ -s "$tmp_dir/rollback.sql" ]] || fail 'rollback nao extraido do arquivo da migration'
psql_file "$tmp_dir/rollback.sql" >/dev/null
expect_value 'B32 rollback removeu a tabela' '0' "SELECT count(*) FROM pg_class WHERE oid = to_regclass('public.webhook_auth_events');"
expect_value 'B33 rollback removeu as 4 funcoes' '0' "SELECT count(*) FROM pg_proc WHERE proname IN ('webhook_auth_event_register','webhook_auth_event_series','webhook_auth_alert_check','webhook_auth_event_prune');"
expect_value 'B34 rollback removeu o sinal do limiar' '0' "SELECT count(*) FROM public.ops_alert_thresholds WHERE sinal = 'webhook_auth_falhas';"

# ---------- reaplica SEM pg_cron: a guarda evita falha e o recurso volta inteiro ----------
psql_sql "SET client_min_messages TO warning; DROP SCHEMA IF EXISTS cron CASCADE;" >/dev/null 2>&1
psql_file "$migration" >/dev/null
expect_value 'B35 reaplicar sem pg_cron nao falha e recria a tabela' '1' "SELECT count(*) FROM pg_class WHERE oid = to_regclass('public.webhook_auth_events');"
expect_value 'B36 reaplicar religa a RLS' 't' "SELECT relrowsecurity FROM pg_class WHERE oid = 'public.webhook_auth_events'::regclass;"
expect_value 'B37 reaplicar nao duplica o sinal' '1' "SELECT count(*) FROM public.ops_alert_thresholds WHERE sinal = 'webhook_auth_falhas';"

printf '== TODOS OS PASSOS PASSARAM ==\n'
