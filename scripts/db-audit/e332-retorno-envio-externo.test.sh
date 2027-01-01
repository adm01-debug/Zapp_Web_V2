#!/usr/bin/env bash
# E332 — recibo de envio externo: entrega, leitura, falha, consulta e varredura de pendentes.
# Sobe um Postgres 17 descartavel, aplica a migration da E332 sobre os objetos reais que ela
# toca (stubs das tabelas existentes) e roda os casos da ordem. A volta e reaplicacao no fim.
set -euo pipefail
here="$(cd "$(dirname "$0")/../.." && pwd)"
mig="$here/supabase/migrations/20270101190000_E332_retorno_envio_externo.sql"
volta="$here/supabase/voltas/volta-20270101190000_E332_retorno_envio_externo.sql"
container_name="zapp-e332-$$"
passed=0
failed=0
pass() { passed=$((passed+1)); printf '  [PASS] %s\n' "$1"; }
fail() { failed=$((failed+1)); printf '  [FAIL] %s\n' "$1" >&2; }
eq() { if [ "$1" = "$2" ]; then pass "$3 ($2)"; else fail "$3 (esperado $2, veio $1)"; fi; }

cleanup() { docker rm -f -v "$container_name" >/dev/null 2>&1 || true; }
trap cleanup EXIT

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=postgres postgres:17 >/dev/null
for _ in $(seq 1 60); do
  docker exec "$container_name" pg_isready -U postgres -d postgres >/dev/null 2>&1 && break
  sleep 1
done
docker exec "$container_name" pg_isready -U postgres -d postgres >/dev/null 2>&1 || { echo "postgres nao subiu" >&2; exit 1; }

psql_q() { docker exec "$container_name" psql -X -Atq -U postgres -d postgres -c "$1"; }
psql_f() { docker exec -i "$container_name" psql -X -Atq -U postgres -d postgres -v ON_ERROR_STOP=1 -f -; }
denied_role() {
  docker exec "$container_name" psql -X -Atq -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "set role authenticated; $1" >/dev/null 2>&1 && return 1 || return 0
}

# ---------------------------------------------------------------- cenario base
docker exec -i "$container_name" psql -X -q -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
create schema if not exists auth;
create or replace function auth.role() returns text language sql stable as $$ select nullif(current_setting('role', true), '') $$;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create table public.external_projects (slug text primary key, nome text, ativo boolean not null default true);
create table public.whatsapp_connections (id uuid primary key, name text, phone_number text, instance_id text, status text);
create table public.external_message_log (
  id uuid primary key default gen_random_uuid(), request_id text not null, project text not null,
  audience text, channel text, recipient_ref text not null, instance_id uuid, status text not null,
  provider_message_id text, error_code text, metadata jsonb, created_at timestamptz not null default now(), completed_at timestamptz,
  constraint external_message_log_request_recipient_key unique (request_id, recipient_ref)
);
-- stubs dos objetos que a migration chama
create table public.evento_destinos (id uuid primary key default gen_random_uuid(), dono text, tipo text, segredo_env text, ativo boolean not null default true);
create table public.outbox (id uuid primary key default gen_random_uuid(), topico text, chave_unica text unique, payload jsonb, evento_id uuid, criado_em timestamptz not null default now());
create table public.outbox_entregas (id uuid primary key default gen_random_uuid(), outbox_id uuid, destino_id uuid);
create table public.evento_publicacao_falha (id uuid primary key default gen_random_uuid(), topico text, chave_unica text, erro text);
create or replace function public.is_admin_or_supervisor(p_uid uuid default null) returns boolean language sql stable as $$ select false $$;
create or replace function public.eventos_publicar(p_topico text, p_payload jsonb, p_chave_unica text, p_prioridade int default 5)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into public.outbox (topico, chave_unica, payload, evento_id) values (p_topico, p_chave_unica, p_payload, gen_random_uuid()) returning id into v_id;
  return v_id;
end $$;
insert into public.external_projects (slug, nome) values ('promo_gifts','Promo Gifts'), ('outro_sistema','Outro');
insert into public.whatsapp_connections (id, name, phone_number, instance_id, status)
  values ('11111111-1111-1111-1111-111111111111','principal','5511900000000','inst-1','open');
insert into public.evento_destinos (dono, tipo, segredo_env, ativo)
  values ('outro_sistema','mensagem.externa.*','PROMO_EVENTOS_OUTRO',true);
insert into public.external_message_log (request_id, project, audience, channel, recipient_ref, instance_id, status, provider_message_id, completed_at)
  values ('ped-1','promo_gifts','contato','whatsapp','5511999999999','11111111-1111-1111-1111-111111111111','sent','wamid-1', now());
SQL

docker exec -i "$container_name" psql -X -q -U postgres -d postgres -v ON_ERROR_STOP=1 < "$mig" >/dev/null || { echo "migration nao aplicou" >&2; exit 1; }
pass "migration aplicou"

# helper: chama uma RPC como service_role e imprime o json
rpc() {
  docker exec "$container_name" psql -X -Atq -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "set role service_role; select public.$1" 2>&1
}

# 1. entregue (delivered) grava estado, data e publica na outbox
out="$(rpc "external_message_record_receipt('ped-1','22222222-2222-2222-2222-222222222222','delivered')")"
eq "$(psql_q "select delivery_status from public.external_message_log where request_id='ped-1'")" "delivered" "1. delivered grava o estado"
eq "$(psql_q "select count(*) from public.outbox where topico='mensagem.externa.delivered'")" "1" "1. delivered publica na outbox"

# 2. lido (read) eleva
rpc "external_message_record_receipt('ped-1','22222222-2222-2222-2222-222222222222','read')" >/dev/null
eq "$(psql_q "select delivery_status from public.external_message_log where request_id='ped-1'")" "read" "2. read eleva o estado"
eq "$(psql_q "select count(*) from public.outbox where topico='mensagem.externa.read'")" "1" "2. read publica na outbox"

# 3. consulta de status devolve o estado atual
out="$(rpc "external_message_status('promo_gifts','ped-1',null)")"
echo "$out" | grep -q '"delivery_status": *"read"' && pass "3. consulta devolve read" || fail "3. consulta nao devolveu read: $out"

# 4. outro projeto nao enxerga a mensagem
out="$(rpc "external_message_status('outro_sistema','ped-1',null)")"
echo "$out" | grep -qiE 'nao_encontrada|nao encontrada|not_found' && pass "4. outro projeto recebe nao encontrada" || fail "4. outro projeto viu a mensagem: $out"

# 5. repetir o mesmo recibo nao duplica nem republica (idempotente)
before_outbox="$(psql_q "select count(*) from public.outbox")"
rpc "external_message_record_receipt('ped-1','22222222-2222-2222-2222-222222222222','read')" >/dev/null
eq "$(psql_q "select count(*) from public.outbox")" "$before_outbox" "5. recibo repetido nao republica"

# 6. falha DEPOIS de entregue e um fato proprio: fica registrada e publica
rpc "external_message_record_receipt('ped-1','22222222-2222-2222-2222-222222222222','failed')" >/dev/null
eq "$(psql_q "select delivery_status from public.external_message_log where request_id='ped-1'")" "failed" "6. failed apos delivered registra a falha"
eq "$(psql_q "select count(*) from public.outbox where topico='mensagem.externa.failed'")" "1" "6. failed publica na outbox"

# 7. depois de failed, delivered/read atrasados nao apagam a falha
rpc "external_message_record_receipt('ped-1','22222222-2222-2222-2222-222222222222','read')" >/dev/null
eq "$(psql_q "select delivery_status from public.external_message_log where request_id='ped-1'")" "failed" "7. read atrasado nao sobrescreve failed"

# 8. mensagem pendente antiga e marcada como falha pela varredura
insert_row() {
  docker exec "$container_name" psql -X -q -U postgres -d postgres -v ON_ERROR_STOP=1 -c "$1" >/dev/null
}
insert_row "insert into public.external_message_log (request_id, project, audience, channel, recipient_ref, instance_id, status, created_at) values ('ped-velho','promo_gifts','contato','whatsapp','5511988888888','11111111-1111-1111-1111-111111111111','pending', now() - interval '3 days')"
out="$(rpc "external_message_marcar_falhas_pendentes(30)")"
eq "$(psql_q "select delivery_status from public.external_message_log where request_id='ped-velho'")" "failed" "8. varredura marca a pendente antiga como failed"
eq "$(psql_q "select count(*) from public.outbox where topico='mensagem.externa.failed'")" "2" "8. varredura publica failed na outbox"

# 9. sem consumidor ativo para o tipo, nada e publicado (so o estado muda)
insert_row "update public.evento_destinos set ativo=false"
insert_row "insert into public.external_message_log (request_id, project, audience, channel, recipient_ref, instance_id, status, created_at) values ('ped-2','promo_gifts','contato','whatsapp','5511977777777','11111111-1111-1111-1111-111111111111','pending', now())"
rpc "external_message_record_receipt('ped-2','22222222-2222-2222-2222-222222222222','delivered')" >/dev/null
eq "$(psql_q "select delivery_status from public.external_message_log where request_id='ped-2'")" "delivered" "9. sem destino o estado ainda e gravado"
eq "$(psql_q "select count(*) from public.outbox where topico='mensagem.externa.delivered'")" "1" "9. sem destino ativo nada e publicado"
insert_row "update public.evento_destinos set ativo=true"

# 10. papel de usuario comum (authenticated) e recusado

denied_role "select public.external_message_status('promo_gifts','ped-1',null)" \
  && pass "10. authenticated nao consulta estado" || fail "10. authenticated consultou o estado"
if docker exec "$container_name" psql -X -Atq -U postgres -d postgres -c "set role authenticated; select count(*) from public.external_message_events" >/dev/null 2>&1; then
  fail "10. authenticated leu a trilha de eventos"
fi
pass "10. authenticated nao le a trilha de eventos"

# ---------------------------------------------------------------- a volta
rows_before="$(psql_q "select count(*) from public.external_message_log")"
docker exec -i "$container_name" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres < "$volta" >/dev/null \
  || fail "a volta nao aplicou"
eq "$(psql_q "select count(*) from public.external_message_log")" "$rows_before" "volta: nenhuma linha de envio foi apagada"
eq "$(psql_q "select count(*) from information_schema.columns where table_name='external_message_log' and column_name='delivery_status'")" "0" \
  "volta: a coluna delivery_status saiu"
eq "$(psql_q "select count(*) from pg_proc where proname='external_message_record_receipt'")" "0" \
  "volta: as RPCs sairam"
docker exec -i "$container_name" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres < "$mig" >/dev/null \
  || fail "migration nao reaplicou depois da volta"
pass "reaplicacao depois da volta"

printf '\n%d casos [PASS]\n' "$passed"
[ "$failed" -eq 0 ]
