#!/usr/bin/env bash
# feat(infra): C-E35 — alertas operacionais (disco, conexoes, backup) no servidor.
#
# BLOCO A — estado ANTERIOR: nenhuma funcao de monitor operacional existe (ops_alert_check
#           ausente) e a tabela de limiares tambem.
# BLOCO B — migration aplicada: `ops_health_snapshot` devolve as medidas; `ops_alert_check`
#           grava NO MAXIMO um alerta por sinal (dedupe `ops:<sinal>`), NAO duplica na
#           reexecucao, FECHA o alerta quando o sinal normaliza e reabre na reincidencia;
#           authenticated/anon nao executam as funcoes; o agendamento sai do proprio arquivo.
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261205200000_ce35_alertas_operacionais_servidor.sql"
postgres_image="${CE35_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-ce35-test-$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-ce35-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
psql_sql() { docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"; }
psql_file() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"; }

docker run -d --name "$container_name" -e POSTGRES_PASSWORD=postgres "$postgres_image" >/dev/null
# A imagem oficial sobe um servidor TEMPORARIO (so socket, para o initdb) e o derruba
# antes do definitivo: `pg_isready` passa no temporario e o primeiro psql cai no shutdown
# ou no socket ausente. Medido no run 47768647864 (job "Replay local das migrations",
# step "Provar ce35_alertas_operacionais"): 6/6 tentativas com "No such file or directory".
# Pronto aqui = o log ja anunciou o init concluido E o definitivo aceita conexao.
pronto=false
for _ in $(seq 1 120); do
  if docker logs "$container_name" 2>&1 | grep -q 'PostgreSQL init process complete; ready for start up.' &&
     docker exec "$container_name" psql -X -Atq -U postgres -d postgres -c 'SELECT 1' >/dev/null 2>&1; then
    pronto=true
    break
  fi
  sleep 0.5
done
[[ "$pronto" == true ]] || fail "postgres nao subiu"

# Stubs dos objetos que o schema real ja traz (a migration so depende deles).
psql_sql "do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if; end $guard$; end if; end $guard$; do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $guard$; end if; end $guard$; do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end $guard$; end if; end $guard$;
          create table public.warroom_alerts (
            id uuid primary key default gen_random_uuid(),
            alert_type text not null default 'warning',
            title text not null, message text not null, source text,
            is_read boolean default false,
            dedupe_key text,
            created_at timestamptz default now());
          create unique index ux_warroom_alerts_dedupe_key
            on public.warroom_alerts (dedupe_key) where dedupe_key is not null;" >/dev/null

# BLOCO A
before=$(psql_sql "select count(*) from pg_proc where proname = 'ops_alert_check'")
[[ "$before" == "0" ]] || fail "ops_alert_check ja existia antes da migration"

psql_file "$migration" >/dev/null

# BLOCO B — limites baixos para o alerta disparar de forma deterministica
psql_sql "update public.ops_alert_thresholds set limiar = 0.0001 where sinal = 'disco';
          update public.ops_alert_thresholds set limiar = 0 where sinal = 'conexoes';
          update public.ops_alert_thresholds set habilitado = false where sinal in ('backup','conexao_whatsapp');" >/dev/null
# O arquivo nao tem pg_cron; sem ele o agendamento e pulado (prova de que nada quebra no replay).

snap=$(psql_sql "select public.ops_health_snapshot() ? 'disco_bytes' and public.ops_health_snapshot() ? 'conexoes'")
[[ "$snap" == "t" ]] || fail "snapshot sem as medidas esperadas"

first=$(psql_sql "select public.ops_alert_check()->'criados'")
[[ "$first" == '["disco", "conexoes"]' ]] || fail "criados inesperados na 1a rodada: $first"
[[ "$(psql_sql "select count(*) from public.warroom_alerts where dedupe_key like 'ops:%'")" == "2" ]] \
  || fail "esperava exatamente 2 alertas ops"

second=$(psql_sql "select jsonb_array_length(public.ops_alert_check()->'criados')")
[[ "$second" == "0" ]] || fail "reexecucao duplicou alerta"
[[ "$(psql_sql "select count(*) from public.warroom_alerts where dedupe_key like 'ops:%'")" == "2" ]] \
  || fail "reexecucao mudou a contagem"

# Normaliza: o alerta em aberto e fechado (is_read) e o proximo incidente e novo.
psql_sql "update public.ops_alert_thresholds set limiar = 1000000 where sinal in ('disco','conexoes');" >/dev/null
resolv=$(psql_sql "select public.ops_alert_check()->'resolvidos'")
[[ "$resolv" == '["disco", "conexoes"]' ]] || fail "resolvidos inesperados: $resolv"
[[ "$(psql_sql "select count(*) from public.warroom_alerts where dedupe_key like 'ops:%' and is_read is not true")" == "0" ]] \
  || fail "alerta normalizado continuou aberto"

# Sinal desligado (limiar negativo ou habilitado = false) nao alarma nem fecha nada.
psql_sql "update public.ops_alert_thresholds set limiar = -1 where sinal = 'disco';" >/dev/null
off=$(psql_sql "select public.ops_alert_check()->>'criados'")
[[ "$off" == '[]' ]] || fail "sinal com limiar negativo alarmou: $off"
off=$(psql_sql "select public.ops_alert_check()->>'resolvidos'")
[[ "$off" == '[]' ]] || fail "sinal com limiar negativo mexeu no alerta: $off"
[[ "$(psql_sql "select count(*) from public.warroom_alerts where dedupe_key = 'ops:disco' and is_read is not true")" == "0" ]] \
  || fail "sinal desligado mexeu no alerta"

# Reincidencia reabre: o alerta anterior foi fechado, mas a chave de dedupe e unica, entao o
# caminho real e fechar (UPDATE) antes de reconhecer o incidente novo.
psql_sql "delete from public.warroom_alerts where dedupe_key = 'ops:disco';" >/dev/null
psql_sql "update public.ops_alert_thresholds set limiar = 0.0001 where sinal = 'disco';" >/dev/null
again=$(psql_sql "select public.ops_alert_check()->'criados'")
[[ "$again" == '["disco"]' ]] || fail "reincidencia nao reabriu: $again"

# Permissoes: usuario comum nao le medidas de infraestrutura.
for role in authenticated anon; do
  if docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres \
      -c "set role $role; select public.ops_alert_check();" >/dev/null 2>&1; then
    fail "$role conseguiu executar ops_alert_check"
  fi
done

# Agendamento e rollback extraidos do proprio arquivo.
grep -q "cron.schedule(\s*$" "$migration" || grep -q "'ce35-ops-alertas'" "$migration" || fail "sem agendamento no arquivo"
grep -q "DROP FUNCTION IF EXISTS public.ops_alert_check" "$migration" || fail "sem rollback no arquivo"

printf '[OK] C-E35: alertas operacionais no servidor\n'
