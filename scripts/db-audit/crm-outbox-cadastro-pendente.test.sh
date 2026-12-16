#!/usr/bin/env bash
# Outbox do CRM retem a interacao que depende de cadastro.
#
# O Singu (dono do dado de cliente) respondeu ao contrato do Zapp em 14/12:
# sync_interaction_from_zapp nunca recusa a interacao em definitivo - telefone
# fora do cadastro vira CADASTRO PENDENTE (origem=zapp) com a interacao dentro.
# O motivo devolvido enquanto o cadastro nao nasce e recuperavel.
#
# Prova, em PostgreSQL descartavel:
#
#   BLOCO A (VERMELHO) - estado que existe HOJE em producao
#     (20261204260000): CRM_CONTACT_NOT_FOUND entra na lista terminal e a
#     interacao morre em dead_letter. Medido em producao: 484 itens mortos e
#     1 vinculo de contato para 5708 contatos.
#   BLOCO B (VERDE) - 20261218090000 aplicada:
#       * CRM_CONTACT_NOT_FOUND e CRM_CONTACT_PENDING retem o item em 'failed',
#         DEVOLVEM a tentativa (attempt_count volta a 0) e voltam em 6h;
#       * CRM_IDENTITY_MISMATCH / CRM_ALREADY_SYNCED continuam terminais;
#       * erro transitorio segue o backoff curto de 30s e consome tentativa.
#   BLOCO C (BACKFILL) - os itens ja enterrados com motivo de cadastro voltam
#     para 'pending', tentativas zeradas, max_attempts >= 20 e espalhados no
#     tempo (reaplicar a migration e idempotente).
#   MUTACAO - copia da migration com 'CRM_CONTACT_PENDING' fora da lista
#     recuperavel: o item volta a morrer, provando que o teste detecta regressao.
#
# Roda via Docker local (Postgres descartavel).
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
base="$repo_root/supabase/migrations/20261204260000_crm_outbox_motivos_finais.sql"
migration="$repo_root/supabase/migrations/20261218090000_crm_outbox_cadastro_pendente.sql"
image="${CRM_OUTBOX_TEST_POSTGRES_IMAGE:-${POSTGRES_TEST_IMAGE:-postgres:17-alpine}}"

ok=0
pass() { ok=$((ok + 1)); echo "[OK] $*"; }
fail() { echo "[FALHA] $*" >&2; exit 1; }
eq() { [[ "$1" == "$2" ]] && pass "$3" || fail "$3 (esperado '$2', obtido '$1')"; }

[[ -f "$base" ]] || fail "migration base ausente: $base"
[[ -f "$migration" ]] || fail "migration ausente: $migration"

grep -q "v_cadastro" "$migration" && pass "estatico: migration separa motivo de cadastro" || fail "estatico: migration sem v_cadastro"
grep -q "'CRM_CONTACT_PENDING'" "$migration" && pass "estatico: CRM_CONTACT_PENDING e recuperavel" || fail "estatico: CRM_CONTACT_PENDING ausente"
if sed -n '/v_terminal boolean/,/);/p' "$migration" | grep -q "CRM_CONTACT_NOT_FOUND"; then
  fail "estatico: CRM_CONTACT_NOT_FOUND continua terminal"
fi
pass "estatico: CRM_CONTACT_NOT_FOUND saiu da lista terminal"

# O job do CI troca `docker` pelo docker-shim (E47), que so reconhece container
# nomeado; sem nome o comando cai no docker real, onde a imagem pode faltar.
if [[ -n "${DOCKER_SHIM_STATE_DIR:-}" ]]; then
  container="crm_outbox_cadastro_$$"
  docker run -d --name "$container" -e POSTGRES_PASSWORD=x -e POSTGRES_DB=t "$image" >/dev/null \
    || fail "container descartavel nao criado"
else
  container=$(docker run -d -e POSTGRES_PASSWORD=x -e POSTGRES_DB=t "$image")
fi
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
# `pg_isready` responde durante o restart do entrypoint (initdb -> shutdown ->
# start); a consulta real e o sinal de que o banco aceita conexao.
pronto=0
for _ in $(seq 1 60); do
  if docker exec "$container" psql -U postgres -d t -q -t -c 'select 1' >/dev/null 2>&1; then pronto=1; break; fi
  sleep 1
done
[[ "$pronto" == "1" ]] || fail "Postgres descartavel nao subiu"

sql() {
  local db="$1"; shift
  if [[ $# -gt 0 ]]; then
    docker exec -i "$container" psql -U postgres -d "$db" -v ON_ERROR_STOP=1 -tAq -c "$*"
  else
    docker exec -i "$container" psql -U postgres -d "$db" -v ON_ERROR_STOP=1 -tAq
  fi
}
apply() { docker exec -i "$container" psql -U postgres -d "$1" -v ON_ERROR_STOP=1 -q < "$2"; }

# Schema minimo com as constraints reais que a funcao respeita.
schema() {
  sql "$1" <<'SQL'
do $$
declare r text;
begin
  foreach r in array array['anon','authenticated','service_role'] loop
    if not exists (select 1 from pg_roles where rolname = r) then
      execute format('create role %I nologin', r);
    end if;
  end loop;
end $$;
create schema if not exists auth;
create or replace function auth.role() returns text language sql stable as $$ select 'service_role'::text $$;
create table public.crm_sync_outbox (
  id uuid primary key,
  closure_id uuid,
  contact_id uuid,
  idempotency_key text not null,
  normalized_phone text,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  attempt_count integer not null default 0,
  max_attempts integer not null default 5,
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  last_error_code text,
  external_interaction_id text,
  external_contact_id text,
  external_company_id text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  lease_token uuid,
  constraint crm_sync_outbox_status_check
    check (status in ('pending','processing','succeeded','failed','dead_letter')),
  constraint crm_sync_outbox_lease_state check (
    (status = 'processing' and locked_at is not null and locked_by is not null and lease_token is not null)
    or (status <> 'processing' and locked_at is null and locked_by is null and lease_token is null)
  ),
  constraint crm_sync_outbox_attempt_check check (attempt_count >= 0),
  constraint crm_sync_outbox_max_attempts_check check (max_attempts between 1 and 20),
  constraint crm_sync_outbox_phone_check check (normalized_phone ~ '^[0-9]{8,15}$')
);
SQL
}

# Semeia um item em 'processing' (tentativa 1, lease ativo) e o faz falhar.
fail_once() {
  local db="$1" id="$2" code="$3"
  sql "$db" <<SQL
insert into public.crm_sync_outbox (id, idempotency_key, normalized_phone, status)
values ('$id', 'idem-$id', '11988776655', 'pending')
on conflict (id) do nothing;
update public.crm_sync_outbox
   set status = 'processing', attempt_count = 1, locked_at = now(), locked_by = 'contrato', lease_token = '$id'::uuid
 where id = '$id'::uuid;
select public.fail_crm_sync_outbox('$id'::uuid, '$id'::uuid, '$code');
SQL
}

# "<status>|<attempt_count>|<available_at em horas a partir de agora>"
state() {
  sql "$1" "select status || '|' || attempt_count || '|' || round(extract(epoch from (available_at - now())) / 3600)::int
             from public.crm_sync_outbox where id = '$2'::uuid;"
}

A1=11111111-1111-1111-1111-111111111111
B1=22222222-2222-2222-2222-222222222222
B2=33333333-3333-3333-3333-333333333333
B3=44444444-4444-4444-4444-444444444444
B4=55555555-5555-5555-5555-555555555555
C1=66666666-6666-6666-6666-666666666666
C2=77777777-7777-7777-7777-777777777777

# ---------- BLOCO A: estado de producao (20261204260000) ----------
echo "== BLOCO A: estado atual em producao"
schema t
apply t "$base"
fail_once t "$A1" CRM_CONTACT_NOT_FOUND
eq "$(state t "$A1")" "dead_letter|1|0" "A: contact_not_found morre em dead_letter hoje (defeito)"

# ---------- BLOCO B: migration aplicada ----------
echo "== BLOCO B: 20261218090000 aplicada"
apply t "$migration"
fail_once t "$B1" CRM_CONTACT_NOT_FOUND
eq "$(state t "$B1")" "failed|0|6" "B: contact_not_found retido, tentativa devolvida, volta em 6h"
fail_once t "$B2" CRM_CONTACT_PENDING
eq "$(state t "$B2")" "failed|0|6" "B: contact_pending retido, tentativa devolvida, volta em 6h"
fail_once t "$B3" CRM_IDENTITY_MISMATCH
eq "$(state t "$B3")" "dead_letter|1|0" "B: identidade divergente continua terminal"
fail_once t "$B4" CRM_SYNC:500
eq "$(state t "$B4")" "failed|1|0" "B: erro transitorio consome tentativa e volta em 30s"

# ---------- BLOCO C: backfill dos enterrados ----------
echo "== BLOCO C: backfill"
sql t <<SQL
insert into public.crm_sync_outbox (id, idempotency_key, normalized_phone, status, attempt_count, max_attempts, last_error_code)
values ('$C1', 'idem-c1', '11988776655', 'dead_letter', 0, 5, 'CRM_CONTACT_NOT_FOUND'),
       ('$C2', 'idem-c2', '11988776655', 'dead_letter', 0, 5, 'CRM_CONTACT_PENDING');
SQL
apply t "$migration"
eq "$(sql t "select count(*) from public.crm_sync_outbox where id in ('$C1'::uuid,'$C2'::uuid) and status = 'pending' and attempt_count = 0 and max_attempts = 20;")" \
   "2" "C: enterrados com motivo de cadastro voltam para pending com teto de 20 tentativas"
eq "$(sql t "select (extract(epoch from (max(available_at) - min(available_at))) >= 30)::text from public.crm_sync_outbox where id in ('$C1'::uuid,'$C2'::uuid);")" \
   "true" "C: itens voltam espalhados no tempo (>= 30s entre eles)"
eq "$(sql t "select count(*) from public.crm_sync_outbox where status = 'dead_letter' and last_error_code in ('CRM_CONTACT_NOT_FOUND','CRM_CONTACT_PENDING');")" \
   "0" "C: nao sobra motivo de cadastro enterrado"

# ---------- BLOCO D: progressao real da espera de cadastro ----------
# Defeito medido: attempt_count era somado pelo claim e devolvido pelo fail, entao
# o intervalo ficava travado em 6h para sempre e max_attempts nunca era atingido.
echo "== BLOCO D: progressao 6h -> 168h"
D1=88888888-8888-8888-8888-888888888888
espera() { # cadastro_waits|available_at em horas
  sql "$1" "select coalesce(cadastro_waits, -1) || '|' || round(extract(epoch from (available_at - now())) / 3600)::int
             from public.crm_sync_outbox where id = '$2'::uuid;"
}
for esperado in "1|6" "2|12" "3|24" "4|48" "5|96" "6|168" "7|168"; do
  fail_once t "$D1" CRM_CONTACT_PENDING
  eq "$(espera t "$D1")" "$esperado" "D: espera de cadastro em ${esperado#*|}h (waits=${esperado%%|*})"
done
eq "$(sql t "select coalesce(cadastro_waits, 0) >= 7 from public.crm_sync_outbox where id = '$D1'::uuid;")" \
   "t" "D: contador proprio avanca a cada volta (nao fica preso em 6h)"
eq "$(sql t "select count(*) from public.v_crm_outbox_cadastro_pendente where id = '$D1'::uuid;")" \
   "1" "D: item de espera longa aparece na fila de triagem"
eq "$(sql t "select (public.requeue_crm_sync_outbox('failed', 'CRM_CONTACT_PENDING', 10) >= 1)::text;")" \
   "true" "D: triagem devolve os itens a fila quando o cadastro nasce"
eq "$(espera t "$D1")" "0|0" "D: devolvido com contador zerado e volta em ~15min"
# ---------- MUTACAO ----------
echo "== MUTACAO: sem CRM_CONTACT_PENDING na lista recuperavel"
# Container novo, nao um segundo banco no mesmo container: o docker-shim (E47)
# reescreve todo `-d <banco>` para o banco isolado do container, entao um
# `create database tm` nunca e usado e o bloco herda a tabela do BLOCO B --
# medido no run 49577313031, step "Provar que a fila CRM retem interacao
# dependente de cadastro": `relation "crm_sync_outbox" already exists`.
mut_container="crm_outbox_mut_$$"
# `trap ... EXIT` e unico por shell: um segundo trap SUBSTITUI o da linha 58, e
# entao o primeiro container nunca era derrubado -- o banco dele ia com as
# fixtures de role para o proximo step (`role "anon" already exists`).
# O corpo do trap e avaliado no exit, quando `container` ja vale `$mut_container`,
# por isso o nome original precisa ser salvo em `orig_container` agora.
orig_container="$container"
trap 'docker rm -f "$orig_container" >/dev/null 2>&1 || true; docker rm -f "$mut_container" >/dev/null 2>&1 || true' EXIT
if [[ -n "${DOCKER_SHIM_STATE_DIR:-}" ]]; then
  docker run -d --name "$mut_container" -e POSTGRES_PASSWORD=x -e POSTGRES_DB=t "$image" >/dev/null \
    || fail "container da mutacao nao criado"
else
  mut_container=$(docker run -d -e POSTGRES_PASSWORD=x -e POSTGRES_DB=t "$image")
fi
pronto=0
for _ in $(seq 1 60); do
  if docker exec "$mut_container" psql -U postgres -d t -q -t -c 'select 1' >/dev/null 2>&1; then pronto=1; break; fi
  sleep 1
done
[[ "$pronto" == "1" ]] || fail "Postgres da mutacao nao subiu"
# O trap so roda no EXIT, quando `container` ja aponta para o container da
# mutacao (reatribuido na linha seguinte): sem guardar o nome do primeiro aqui
# ele nunca e removido, e as roles que criou (anon/authenticated/service_role)
# ficam no cluster compartilhado do job -- o contrato seguinte quebra com
# `role "anon" already exists`. Um `docker rm` por container: o docker-shim
# (E47) so processa um nome por chamada.
#
# A ORDEM e invertida de proposito -- mutacao primeiro, base depois. O shim so
# dropa as roles nascidas DEPOIS do snapshot daquele container, e as tres
# nasceram no BLOCO B: ja constavam do snapshot da mutacao, entao so o `rm` da
# base pode remove-las. Removendo a base antes, o banco da mutacao ainda existe
# e seus grants seguram as roles (`role "authenticated" cannot be dropped
# because some objects depend on it`, run 50596419456 as 07:31:28), e o
# `secdef-guard-check` seguinte morre com `role "authenticated" already exists`.
base_container="$container"
trap 'docker rm -f "$mut_container" >/dev/null 2>&1 || true; docker rm -f "$base_container" >/dev/null 2>&1 || true' EXIT
container="$mut_container"
mkdir -p /tmp/crm-outbox-mut
mut=/tmp/crm-outbox-mut/migration.sql
sed "/v_cadastro boolean/s/'CRM_CONTACT_PENDING'/'MOTIVO_NAO_RECUPERAVEL'/" "$migration" > "$mut"
schema t
apply t "$base"
apply t "$mut"
fail_once t "$B2" CRM_CONTACT_PENDING
eq "$(state t "$B2")" "failed|1|0" "mutacao: sem o motivo na lista, a tentativa e consumida (teste detecta)"
rm -rf /tmp/crm-outbox-mut

echo
echo "Todas as $ok verificacoes OK"
