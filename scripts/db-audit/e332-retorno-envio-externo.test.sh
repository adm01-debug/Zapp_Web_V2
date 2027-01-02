#!/usr/bin/env bash
# E332 — recibo de envio externo: entrega, leitura, falha, consulta e varredura de pendentes.
# Sobe um Postgres 17 descartavel, aplica a migration da E332 sobre os objetos reais que ela
# toca (stubs das tabelas existentes) e roda os casos da ordem. A volta e reaplicacao no fim.
set -euo pipefail
here="$(cd "$(dirname "$0")/../.." && pwd)"
mig="$here/supabase/migrations/20270101190000_e332_retorno_envio_externo.sql"
volta="$here/supabase/voltas/volta-20270101190000_e332_retorno_envio_externo.sql"
container_name="zapp-e332-$$"
passed=0
failed=0
pass() { passed=$((passed+1)); printf '  [PASS] %s\n' "$1"; }
fail() { failed=$((failed+1)); printf '  [FAIL] %s\n' "$1" >&2; }
eq() { if [ "$1" = "$2" ]; then pass "$3 ($2)"; else fail "$3 (esperado $2, veio $1)"; fi; }

cleanup() { docker rm -f -v "$container_name" >/dev/null 2>&1 || true; }
trap cleanup EXIT

postgres_image="${E332_TEST_POSTGRES_IMAGE:-${POSTGRES_TEST_IMAGE:-postgres:17}}"
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=postgres "$postgres_image" >/dev/null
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
create table public.external_projects (
  slug text primary key, nome text, ativo boolean not null default true, criado_em timestamptz not null default now()
);
-- esquema real da 20261214120000: instance_id e texto (o id da instancia na Evolution)
create table public.external_message_log (
  id uuid primary key default gen_random_uuid(),
  request_id text not null,
  project text not null check (project in ('promo_gifts', 'promo_champions', 'promo_zapp',
                         'promo_supply', 'departamento_pessoal', 'fator_x',
                         'singu', 'lalamove', 'promo_finance', 'loggi_flow')),
  audience text not null check (audience in ('collaborator', 'group')),
  channel text not null default 'whatsapp',
  recipient_ref text not null,
  instance_id text,
  status text not null check (status in ('sending', 'sent', 'failed')),
  provider_message_id text,
  error_code text,
  metadata jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint external_message_log_request_recipient_key unique (request_id, recipient_ref)
);
-- stubs do kit de eventos (public.evento_destinos/outbox/outbox_entregas/...)
create table public.evento_destinos (
  nome text primary key,
  url text,
  tipos text[] not null default '{}',
  segredo_env text not null check (segredo_env ~ '^PROMO_EVENTOS_[A-Z0-9_]+$'),
  nome_chave text not null default 'ativa',
  ativo boolean not null default true,
  max_tentativas int not null default 7,
  criado_em timestamptz not null default now()
);
create table public.outbox (
  evento_id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo ~ '^[a-z0-9_]+(\.[a-z0-9_]+)+$'),
  versao int not null default 1,
  origem text not null,
  ocorrido_em timestamptz not null default now(),
  ids jsonb not null default '{}'::jsonb,
  dados jsonb not null default '{}'::jsonb,
  chave_unica text not null,
  unique (tipo, chave_unica)
);
create table public.outbox_entregas (
  evento_id uuid not null references public.outbox(evento_id),
  destino text not null references public.evento_destinos(nome),
  status text not null default 'pendente',
  primary key (evento_id, destino)
);
create table public.evento_publicacao_falha (id bigserial primary key, tipo text not null, chave_negocio text, motivo text not null);
create or replace function public.is_admin_or_supervisor(p_uid uuid default null) returns boolean language sql stable as $$ select false $$;
create or replace function public.eventos_publicar(
  p_tipo text, p_origem text, p_dados jsonb default '{}'::jsonb, p_ids jsonb default '{}'::jsonb,
  p_chave_unica text default null, p_versao int default 1
) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  if p_chave_unica is null then
    raise exception 'chave_negocio_obrigatoria: %', p_tipo using errcode = '22023';
  end if;
  if not exists (select 1 from public.evento_destinos d where d.ativo and (p_tipo = any (d.tipos) or '*' = any (d.tipos))) then
    insert into public.evento_publicacao_falha (tipo, chave_negocio, motivo) values (p_tipo, p_chave_unica, 'sem_destino');
    return null;
  end if;
  insert into public.outbox (tipo, versao, origem, dados, ids, chave_unica)
    values (p_tipo, p_versao, p_origem, p_dados, p_ids, p_chave_unica)
    on conflict (tipo, chave_unica) do nothing
    returning evento_id into v_id;
  if v_id is null then
    select o.evento_id into v_id from public.outbox o where o.tipo = p_tipo and o.chave_unica = p_chave_unica;
    return v_id;
  end if;
  insert into public.outbox_entregas (evento_id, destino)
    select v_id, d.nome from public.evento_destinos d where d.ativo and (p_tipo = any (d.tipos) or '*' = any (d.tipos));
  return v_id;
end $$;
insert into public.external_projects (slug, nome) values ('promo_gifts','Promo Gifts'), ('promo_supply','Promo Supply');
insert into public.evento_destinos (nome, tipos, segredo_env, ativo)
  values ('promo-supply', array['mensagem.externa.delivered','mensagem.externa.read','mensagem.externa.failed'],
          'PROMO_EVENTOS_PROMO_SUPPLY', true);
insert into public.external_message_log (request_id, project, audience, channel, recipient_ref, instance_id, status, provider_message_id, completed_at)
  values ('ped-1','promo_gifts','collaborator','whatsapp','5511999999999','inst-1','sent','wamid-1', now());
SQL

docker exec -i "$container_name" psql -X -q -U postgres -d postgres -v ON_ERROR_STOP=1 < "$mig" >/dev/null || { echo "migration nao aplicou" >&2; exit 1; }
pass "migration aplicou"

# O consumidor e cadastrado DEPOIS da migration: a tabela e dela.
insert_row() {
  docker exec "$container_name" psql -X -q -U postgres -d postgres -v ON_ERROR_STOP=1 -c "$1" >/dev/null
}
insert_row "insert into public.external_message_consumidores (project, destino_eventos) values ('promo_gifts','promo-supply')"
pass "consumidor cadastrado"

# helper: chama uma RPC como service_role e imprime o json
rpc() {
  docker exec "$container_name" psql -X -Atq -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "set role service_role; select public.$1" 2>&1
}

# 1. entregue (delivered) grava estado, data e publica na outbox
out="$(rpc "external_message_record_receipt('wamid-1','inst-1','delivered')")"
eq "$(psql_q "select delivery_status from public.external_message_log where request_id='ped-1'")" "delivered" "1. delivered grava o estado"
eq "$(psql_q "select count(*) from public.outbox where tipo='mensagem.externa.delivered'")" "1" "1. delivered publica na outbox"

# 2. lido (read) eleva
rpc "external_message_record_receipt('wamid-1','inst-1','read')" >/dev/null
eq "$(psql_q "select delivery_status from public.external_message_log where request_id='ped-1'")" "read" "2. read eleva o estado"
eq "$(psql_q "select count(*) from public.outbox where tipo='mensagem.externa.read'")" "1" "2. read publica na outbox"

# 3. consulta de status devolve o estado atual
out="$(rpc "external_message_status('promo_gifts','ped-1',null)")"
echo "$out" | grep -q '"delivery_status": *"read"' && pass "3. consulta devolve read" || fail "3. consulta nao devolveu read: $out"

# 4. outro projeto nao enxerga a mensagem
if out="$(rpc "external_message_status('promo_supply','ped-1',null)")"; then
  fail "4. outro projeto viu a mensagem: $out"
elif echo "$out" | grep -q 'mensagem_nao_encontrada'; then
  pass "4. outro projeto recebe mensagem_nao_encontrada"
else
  fail "4. erro diferente do esperado: $out"
fi

# 5. repetir o mesmo recibo nao duplica nem republica (idempotente)
before_outbox="$(psql_q "select count(*) from public.outbox")"
rpc "external_message_record_receipt('wamid-1','inst-1','read')" >/dev/null
eq "$(psql_q "select count(*) from public.outbox")" "$before_outbox" "5. recibo repetido nao republica"

# 6. falha DEPOIS de entregue e um fato proprio: fica registrada e publica
insert_row "update public.external_message_log set delivery_status='delivered', read_at=null where request_id='ped-1'"
rpc "external_message_record_receipt('wamid-1','inst-1','failed')" >/dev/null
eq "$(psql_q "select delivery_status from public.external_message_log where request_id='ped-1'")" "failed" "6. failed apos delivered registra a falha"
eq "$(psql_q "select count(*) from public.outbox where tipo='mensagem.externa.failed'")" "1" "6. failed publica na outbox"

# 7. depois de failed, delivered/read atrasados nao apagam a falha
rpc "external_message_record_receipt('wamid-1','inst-1','read')" >/dev/null
eq "$(psql_q "select delivery_status from public.external_message_log where request_id='ped-1'")" "failed" "7. read atrasado nao sobrescreve failed"

# 8. mensagem pendente antiga e marcada como falha pela varredura
insert_row "insert into public.external_message_log (request_id, project, audience, channel, recipient_ref, instance_id, status, created_at) values ('ped-velho','promo_gifts','collaborator','whatsapp','5511988888888','inst-1','sending', now() - interval '3 days')"
out="$(rpc "external_message_marcar_falhas_pendentes(30)")"
eq "$(psql_q "select delivery_status from public.external_message_log where request_id='ped-velho'")" "failed" "8. varredura marca a pendente antiga como failed"
eq "$(psql_q "select count(*) from public.outbox where tipo='mensagem.externa.failed'")" "2" "8. varredura publica failed na outbox"

# 9. sem consumidor ativo para o tipo, nada e publicado (so o estado muda)
insert_row "update public.evento_destinos set ativo=false where nome='promo-supply'"
insert_row "update public.external_message_consumidores set ativo=false where project='promo_gifts'"
insert_row "insert into public.external_message_log (request_id, project, audience, channel, recipient_ref, instance_id, status, created_at) values ('ped-2','promo_gifts','collaborator','whatsapp','5511977777777','inst-1','sending', now())"
insert_row "update public.external_message_log set provider_message_id='wamid-2', status='sent', completed_at=now() where request_id='ped-2'"
rpc "external_message_record_receipt('wamid-2','inst-1','delivered')" >/dev/null
eq "$(psql_q "select delivery_status from public.external_message_log where request_id='ped-2'")" "delivered" "9. sem destino o estado ainda e gravado"
eq "$(psql_q "select count(*) from public.outbox where tipo='mensagem.externa.delivered'")" "1" "9. sem destino ativo nada e publicado"
insert_row "update public.evento_destinos set ativo=true where nome='promo-supply'"
insert_row "update public.external_message_consumidores set ativo=true where project='promo_gifts'"

# 10. papel de usuario comum (authenticated) e recusado

denied_role "select public.external_message_status('promo_gifts','ped-1',null)" \
  && pass "10. authenticated nao consulta estado" || fail "10. authenticated consultou o estado"
leu="$(docker exec "$container_name" psql -X -Atq -U postgres -d postgres -c "begin; set local role authenticated; select count(*) from public.external_message_events; rollback;" 2>/dev/null | head -1 || true)"
if [ "$leu" = "0" ]; then pass "10. authenticated nao le a trilha de eventos"; elif [ -z "$leu" ]; then pass "10. authenticated nao le a trilha de eventos"; else fail "10. authenticated leu $leu evento(s)"; fi
leu="$(docker exec "$container_name" psql -X -Atq -U postgres -d postgres -c "begin; set local role authenticated; select count(*) from public.external_message_consumidores; rollback;" 2>/dev/null | head -1 || true)"
if [ "$leu" = "0" ]; then pass "10. authenticated nao le o mapa de consumidores"; elif [ -z "$leu" ]; then pass "10. authenticated nao le o mapa de consumidores"; else fail "10. authenticated leu $leu consumidor(es)"; fi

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
