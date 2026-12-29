#!/usr/bin/env bash
# L-04 — motor de fluxos do Chatbot: o lado de BANCO que a execucao precisa.
#
# BLOCO A — estado ANTERIOR: `chatbot_executions` nao tem conexao, prazo de retomada,
#           passo contado nem avisos; nao existe funcao de contagem; nao existe segredo nem
#           job de retomada. Ou seja: mesmo com o motor no codigo, nenhuma execucao poderia
#           continuar de onde parou e nenhum Aguardar venceria.
# BLOCO B — migration aplicada: as quatro colunas existem; `bump_chatbot_flow_execution`
#           incrementa a contagem e marca `last_executed_at` (e recusa fluxo inexistente);
#           o segredo do tick existe no "Vault" e so service_role le; o job
#           `chatbot-engine-resume` e agendado de minuto a minuto apontando para a edge; os
#           dois indices parciais existem; reaplicar o reagendamento NAO duplica o job.
# MUTACAO A — sem o GRANT para service_role, o webhook (service key) nao consegue contar a
#             execucao: prova que a ACL fechada com GRANT explicito e necessaria.
# MUTACAO B — sem o `cron.unschedule` antes do `schedule`, reaplicar o reagendamento duplica o
#             job: prova que a reexecucao (restore/clone) continua idempotente por causa dele.
#
# Os unicos stubs sao os esquemas `cron` (interface minima do pg_cron) e `vault` (segredos),
# que emulamos para provar o AGENDAMENTO e a leitura do segredo sem depender das extensoes.
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261209130000_l04_motor_de_fluxos_chatbot.sql"
postgres_image="${L04_ENGINE_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-l04-engine-test-$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-l04-engine-test-[0-9]+$ ]]; then
    docker rm -f "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }

psql_sql() { docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"; }
psql_file() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"; }
expect_value() {
  local l="$1" e="$2" s="$3" a
  a="$(psql_sql "$s" | tail -n1)"
  [[ "$a" == "$e" ]] || fail "$l: esperado '$e', obtido '$a'"
  printf '[PASS] %s\n' "$l"
}
expect_error() {
  local l="$1" needle="$2" s="$3" out st
  set +e; out="$(psql_sql "$s" 2>&1)"; st=$?; set -e
  (( st == 0 )) && { printf '%s\n' "$out" >&2; fail "$l: deveria falhar, mas passou"; }
  [[ "$out" == *"$needle"* ]] || { printf '%s\n' "$out" >&2; fail "$l: esperava '$needle' no erro"; }
  printf '[PASS] %s\n' "$l"
}
expect_column_count() {
  local l="$1" e="$2" table="$3" col="$4" a
  a="$(psql_sql "SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = '$table' AND column_name = '$col';" | tail -n1)"
  [[ "$a" == "$e" ]] || fail "$l: esperado '$e', obtido '$a'"
  printf '[PASS] %s\n' "$l"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"

FLOW="11111111-1111-4111-a111-111111111111"
FLOW_FANTASMA="99999999-9999-4999-a999-999999999999"
CONN="aaaaaaaa-0000-0000-0000-0000000000c1"

printf '== container: %s (imagem %s) ==\n' "$container_name" "$postgres_image"
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null

ready=0
for _ in $(seq 1 90); do
  if psql_sql 'SELECT 1' >/dev/null 2>&1; then ready=$((ready + 1)); (( ready >= 2 )) && break; else ready=0; fi
  sleep 1
done
(( ready >= 2 )) || fail 'PostgreSQL descartavel nao ficou pronto de forma estavel'

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"; cleanup' EXIT INT TERM

cat > "$tmp_dir/pre.sql" <<'SQL'
DO $__guard__$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$; END IF; END $__guard__$;
DO $__guard__$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$; END IF; END $__guard__$;
DO $__guard__$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END $__guard__$;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Em producao o pgcrypto mora no schema `extensions` (padrao do Supabase) e a migration chama
-- `extensions.gen_random_bytes`; sem este stub o replay local acusaria erro que producao nao tem.
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE FUNCTION extensions.gen_random_bytes(p_len integer) RETURNS bytea
  LANGUAGE sql AS $fn$ SELECT public.gen_random_bytes(p_len) $fn$;

-- Stub do pg_cron: guarda nome/expressao/comando de cada job. Sem UNIQUE em jobname, como o
-- pg_cron real: e justamente por isso que agendar duas vezes cria dois jobs.
CREATE SCHEMA cron;
CREATE TABLE cron.job (
  jobid bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  jobname text NOT NULL,
  schedule text NOT NULL,
  command text NOT NULL
);
CREATE FUNCTION cron.schedule(p_name text, p_schedule text, p_command text) RETURNS bigint
  LANGUAGE plpgsql AS $fn$
  DECLARE v_id bigint;
  BEGIN
    INSERT INTO cron.job (jobname, schedule, command) VALUES (p_name, p_schedule, p_command)
    RETURNING jobid INTO v_id;
    RETURN v_id;
  END;
  $fn$;
CREATE FUNCTION cron.unschedule(p_jobid bigint) RETURNS boolean
  LANGUAGE plpgsql AS $fn$
  BEGIN
    DELETE FROM cron.job WHERE jobid = p_jobid;
    RETURN FOUND;
  END;
  $fn$;

-- Stub do Vault: `secrets` guarda cifrado; `decrypted_secrets` devolve em claro.
CREATE SCHEMA vault;
CREATE TABLE vault.secrets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  secret text NOT NULL,
  description text
);
CREATE VIEW vault.decrypted_secrets AS
  SELECT id, name, secret AS decrypted_secret, description FROM vault.secrets;
CREATE FUNCTION vault.create_secret(p_secret text, p_name text, p_description text DEFAULT NULL)
  RETURNS uuid LANGUAGE plpgsql AS $fn$
  DECLARE v_id uuid;
  BEGIN
    INSERT INTO vault.secrets (name, secret, description)
    VALUES (p_name, p_secret, p_description)
    RETURNING id INTO v_id;
    RETURN v_id;
  END;
  $fn$;

-- Retrato minimo das tabelas que a migration toca.
CREATE TABLE public.whatsapp_connections (id uuid PRIMARY KEY);

CREATE TABLE public.chatbot_flows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  is_active boolean DEFAULT false,
  trigger_type text NOT NULL DEFAULT 'keyword',
  trigger_value text,
  nodes jsonb NOT NULL DEFAULT '[]'::jsonb,
  edges jsonb NOT NULL DEFAULT '[]'::jsonb,
  variables jsonb DEFAULT '{}'::jsonb,
  whatsapp_connection_id uuid REFERENCES public.whatsapp_connections(id),
  created_by uuid,
  execution_count integer DEFAULT 0,
  last_executed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.chatbot_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flow_id uuid NOT NULL REFERENCES public.chatbot_flows(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL,
  current_node_id text,
  status text NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'completed', 'failed', 'paused', 'cancelled')),
  variables jsonb DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
SQL

printf '== BLOCO A: retrato anterior ==\n'
psql_file "$tmp_dir/pre.sql" >/dev/null
expect_column_count 'A1 sem coluna de conexao na execucao' 0 chatbot_executions whatsapp_connection_id
expect_column_count 'A2 sem prazo de retomada' 0 chatbot_executions resume_at
expect_value 'A3 sem funcao de contagem' 0 \
  "SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'bump_chatbot_flow_execution';"
expect_value 'A4 sem job de retomada' 0 "SELECT count(*) FROM cron.job WHERE jobname = 'chatbot-engine-resume';"

printf '== BLOCO B: migration aplicada ==\n'
psql_file "$migration" >/dev/null

expect_column_count 'B1 execucao guarda a conexao' 1 chatbot_executions whatsapp_connection_id
expect_column_count 'B2 execucao guarda o prazo do Aguardar' 1 chatbot_executions resume_at
expect_column_count 'B3 execucao guarda o passo contado' 1 chatbot_executions steps
expect_column_count 'B4 execucao guarda os avisos do grafo' 1 chatbot_executions warnings
expect_column_count 'B5 passos com default zero' 1 chatbot_executions steps

psql_sql "INSERT INTO public.chatbot_flows (id, name, execution_count) VALUES ('$FLOW', 'Boas-vindas', 0);" >/dev/null
expect_value 'B6 contagem comeca em zero' 0 "SELECT execution_count FROM public.chatbot_flows WHERE id = '$FLOW';"
psql_sql "SELECT public.bump_chatbot_flow_execution('$FLOW');" >/dev/null
expect_value 'B7 contagem incrementa' 1 "SELECT execution_count FROM public.chatbot_flows WHERE id = '$FLOW';"
expect_value 'B8 ultima execucao marcada' 1 "SELECT (last_executed_at IS NOT NULL)::int FROM public.chatbot_flows WHERE id = '$FLOW';"
psql_sql "SELECT public.bump_chatbot_flow_execution('$FLOW');" >/dev/null
expect_value 'B9 contagem acumula no segundo disparo' 2 "SELECT execution_count FROM public.chatbot_flows WHERE id = '$FLOW';"
expect_error 'B10 fluxo inexistente recusado' 'fluxo_inexistente' "SELECT public.bump_chatbot_flow_execution('$FLOW_FANTASMA');"

expect_value 'B11 indice de execucao pausada existe' 1 \
  "SELECT count(*) FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_chatbot_executions_contato_pausada';"
expect_value 'B12 indice de retomada existe' 1 \
  "SELECT count(*) FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_chatbot_executions_retomada';"

expect_value 'B13 segredo do tick criado no Vault' 1 \
  "SELECT count(*) FROM vault.secrets WHERE name = 'chatbot_engine_cron_secret';"
expect_value 'B14 segredo tem 64 hex' 1 \
  "SELECT (decrypted_secret ~ '^[0-9a-f]{64}$')::int FROM vault.decrypted_secrets WHERE name = 'chatbot_engine_cron_secret';"
# O segredo real fica fora do alcance de service_role (so a funcao DEFINER le); aqui
# trocamos por um valor conhecido para provar que a RPC devolve o que esta guardado.
psql_sql "UPDATE vault.secrets SET secret = repeat('ab', 32) WHERE name = 'chatbot_engine_cron_secret';" >/dev/null
expect_value 'B15 RPC devolve o segredo guardado para service_role' 1 \
  "SET ROLE service_role; SELECT (public.get_chatbot_engine_cron_secret() = repeat('ab', 32))::int;"
expect_error 'B16 authenticated nao le o segredo' 'permission denied' \
  "SET ROLE authenticated; SELECT public.get_chatbot_engine_cron_secret();"
expect_error 'B17 anon nao le o segredo' 'permission denied' \
  "SET ROLE anon; SELECT public.get_chatbot_engine_cron_secret();"

expect_value 'B18 job agendado uma vez' 1 "SELECT count(*) FROM cron.job WHERE jobname = 'chatbot-engine-resume';"
expect_value 'B19 job de minuto em minuto' '* * * * *' \
  "SELECT schedule FROM cron.job WHERE jobname = 'chatbot-engine-resume';"
expect_value 'B20 comando chama a edge chatbot-engine' 1 \
  "SELECT (command LIKE '%/functions/v1/chatbot-engine%')::int FROM cron.job WHERE jobname = 'chatbot-engine-resume';"
expect_value 'B21 comando le o segredo do Vault a cada tick' 1 \
  "SELECT (command LIKE '%chatbot_engine_cron_secret%')::int FROM cron.job WHERE jobname = 'chatbot-engine-resume';"

psql_sql "SELECT public.apply_chatbot_engine_cron();" >/dev/null
expect_value 'B22 reaplicar o reagendamento nao duplica o job' 1 \
  "SELECT count(*) FROM cron.job WHERE jobname = 'chatbot-engine-resume';"
expect_error 'B23 authenticated nao reagenda o cron' 'permission denied' \
  "SET ROLE authenticated; SELECT public.apply_chatbot_engine_cron();"

printf '== MUTACAO A: contagem sem GRANT para service_role ==\n'
psql_sql "REVOKE EXECUTE ON FUNCTION public.bump_chatbot_flow_execution(uuid) FROM service_role;" >/dev/null
expect_error 'A-MUT contagem negada ao webhook sem GRANT' 'permission denied' \
  "SET ROLE service_role; SELECT public.bump_chatbot_flow_execution('$FLOW');"
psql_file "$migration" >/dev/null
expect_value 'A-RESTORE contagem volta a funcionar' 3 \
  "SET ROLE service_role; SELECT public.bump_chatbot_flow_execution('$FLOW'); SET ROLE postgres; SELECT execution_count FROM public.chatbot_flows WHERE id = '$FLOW';"

printf '== MUTACAO B: reagendamento sem unschedule ==\n'
sed "s|^  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'chatbot-engine-resume';|  -- mutacao: sem unschedule|" \
  "$migration" > "$tmp_dir/mut_b.sql"
grep -q -- '-- mutacao: sem unschedule' "$tmp_dir/mut_b.sql" || fail 'MUTACAO B: sed nao encontrou o unschedule'
psql_file "$tmp_dir/mut_b.sql" >/dev/null
expect_value 'B-MUT sem unschedule o job duplica' 2 "SELECT count(*) FROM cron.job WHERE jobname = 'chatbot-engine-resume';"

printf 'L04-MOTOR=verde\n'
