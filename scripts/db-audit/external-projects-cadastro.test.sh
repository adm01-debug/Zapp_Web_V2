#!/usr/bin/env bash
# Cadastro dos sistemas consumidores (public.external_projects).
#
# Prova, em PostgreSQL descartavel, que a migration
# 20261218120000_external_projects_cadastro.sql entrega o que o coordenador
# pediu: a lista de sistemas deixa de ser constante no codigo / CHECK na tabela
# e vira CADASTRO, para um sistema novo entrar por INSERT sem migration de CHECK
# e sem deploy da edge.
#
#   BLOCO A (VERMELHO) - estado de producao hoje: CHECK de 3 valores na coluna
#     project. `brindes_sicoob` e `fast_gravacoes` batem em 23514, ou seja, o
#     sistema pede canal e o banco recusa.
#   BLOCO B (VERDE) - cadastro aplicado:
#       * as 3 tabelas trocam o CHECK por FK para external_projects;
#       * todo slug da semente insere;
#       * slug nao cadastrado e recusado pela FK (23503);
#       * cadastrar sistema novo com INSERT libera o envio na hora, sem DDL;
#       * `ativo=false` desliga o sistema para a edge sem apagar historico;
#       * reaplicar nao quebra e nao duplica policy;
#       * GRANT/RLS/policies existem (tabela nova em public exige os tres).
#   BLOCO C (ORDEM) - aplicado depois da 20261217090000 (CHECK de 10 nomeadas):
#     a FK substitui a CHECK, nao convivem as duas.
#   MUTACAO - copia da migration sem a FK: o bloco verde falha, provando que o
#     teste detecta a regressao que e o motivo desta migration existir.
#
# Roda via Docker local (Postgres descartavel).
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261218120000_external_projects_cadastro.sql"
anterior="$repo_root/supabase/migrations/20261217090000_external_projetos_ecossistema.sql"
image="${EXTERNAL_PROJECTS_CADASTRO_TEST_IMAGE:-postgres:17-alpine}"

ok=0
pass() { ok=$((ok + 1)); echo "[OK] $*"; }
fail() { echo "[FALHA] $*" >&2; exit 1; }
eq() { [[ "$1" == "$2" ]] && pass "$3" || fail "$3 (esperado '$2', obtido '$1')"; }

[[ -f "$migration" ]] || fail "migration ausente: $migration"
[[ -f "$anterior" ]] || fail "migration anterior ausente: $anterior"

# --- estatico ------------------------------------------------------------------
grep -q "ativo boolean NOT NULL DEFAULT true" "$migration" \
  && pass "estatico: cadastro tem coluna ativo" || fail "estatico: sem coluna ativo"
grep -q "references public.external_projects (slug)" "$migration" \
  && pass "estatico: FK para o cadastro" || fail "estatico: sem FK"
for t in external_groups external_channel_routing external_message_log; do
  grep -q "'$t'" "$migration" && pass "estatico: '$t' no laco da FK" || fail "estatico: '$t' fora do laco"
done
for p in brindes_sicoob fast_gravacoes task_gifts promo_estoki promo_design promo_ecossistema; do
  grep -q "'$p'" "$migration" && pass "estatico: '$p' semeado" || fail "estatico: '$p' ausente da semente"
done

# O job do CI troca `docker` pelo docker-shim (E47), que so reconhece container
# nomeado; sem nome o comando cai no docker real, onde a imagem pode faltar.
if [[ -n "${DOCKER_SHIM_STATE_DIR:-}" ]]; then
  container="external_projects_cadastro_$$"
  docker run -d --name "$container" -e POSTGRES_PASSWORD=x -e POSTGRES_DB=t "$image" >/dev/null \
    || fail "container descartavel nao criado"
else
  container=$(docker run -d -e POSTGRES_PASSWORD=x -e POSTGRES_DB=t "$image")
fi
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
# `pg_isready` responde durante o restart do entrypoint (initdb -> shutdown ->
# start); esperar por uma consulta real evita cair na janela de shutdown.
pronto=0
for _ in $(seq 1 60); do
  if docker exec "$container" psql -U postgres -d t -q -t -c 'select 1' >/dev/null 2>&1; then pronto=1; break; fi
  sleep 1
done
[[ "$pronto" == "1" ]] || fail "postgres descartavel nao subiu"

psql_q() { docker exec -i "$container" psql -U postgres -d "$1" -q -t -v ON_ERROR_STOP=1 "${@:2}"; }
DBARGS=(-U postgres -d t -q -v ON_ERROR_STOP=1)

# ambiente com o que as migrations esperam: auth.uid, helper de RLS e papeis
docker exec -i "$container" psql "${DBARGS[@]}" <<'SQL' >/dev/null
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $f$ select null::uuid $f$;
create or replace function public.is_admin_or_supervisor(uid uuid) returns boolean language sql stable as $f$ select true $f$;
do $r$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if; end $guard$; end if; end $guard$; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end $guard$; end if; end $guard$; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $guard$; end if; end $guard$; end if;
end $r$;
SQL

# --- BLOCO A: estado de producao hoje (CHECK de 3 valores) ----------------------
docker exec -i "$container" psql "${DBARGS[@]}" <<'SQL' >/dev/null
create table public.external_groups(id uuid primary key default gen_random_uuid(), project text not null check (project in ('promo_gifts','promo_champions','promo_zapp')), group_key text not null);
create table public.external_channel_routing(id uuid primary key default gen_random_uuid(), project text not null check (project in ('promo_gifts','promo_champions','promo_zapp')), audience text not null);
create table public.external_message_log(id uuid primary key default gen_random_uuid(), project text not null check (project in ('promo_gifts','promo_champions','promo_zapp')), request_id text not null);
SQL

for p in brindes_sicoob fast_gravacoes; do
  if psql_q t -c "insert into public.external_message_log(project,request_id) values ('$p','r-$p')" >/dev/null 2>&1; then
    fail "BLOCO A: '$p' deveria falhar no estado de producao (defeito nao reproduzido)"
  fi
  pass "BLOCO A: '$p' recusado pelo CHECK de 3 valores (defeito reproduzido)"
done

# --- BLOCO B: cadastro aplicado ------------------------------------------------
docker exec -i "$container" psql -U postgres -d t -q -v ON_ERROR_STOP=1 < "$migration" >/dev/null
pass "BLOCO B: cadastro aplicado"
docker exec -i "$container" psql -U postgres -d t -q -v ON_ERROR_STOP=1 < "$migration" >/dev/null
pass "BLOCO B: reaplicado (idempotente)"

eq "$(psql_q t -c "select count(*) from pg_constraint where contype='f' and pg_get_constraintdef(oid) like '%external_projects%'" | tr -d ' ')" "3" "BLOCO B: 3 FKs para o cadastro"
eq "$(psql_q t -c "select count(*) from pg_constraint where contype='c' and pg_get_constraintdef(oid) like '%project%'" | tr -d ' ')" "0" "BLOCO B: nenhum CHECK de project sobrou"
eq "$(psql_q t -c "select count(*) from pg_policies where schemaname='public' and policyname like 'external_projects\\_%'" | tr -d ' ')" "3" "BLOCO B: 3 policies sem duplicata no reapply"
eq "$(psql_q t -c "select has_table_privilege('authenticated','public.external_projects','select')::text" | tr -d ' ')" "true" "BLOCO B: authenticated le o cadastro"

for p in brindes_sicoob fast_gravacoes task_gifts promo_estoki promo_design promo_ecossistema; do
  psql_q t -c "insert into public.external_message_log(project,request_id) values ('$p','ok-$p')" >/dev/null 2>&1 \
    && pass "BLOCO B: '$p' inserido (CHECK nao bloqueia mais)" || fail "BLOCO B: '$p' recusado pelo banco"
done

if psql_q t -c "insert into public.external_message_log(project,request_id) values ('sistema_inventado','x')" >/dev/null 2>&1; then
  fail "BLOCO B: slug nao cadastrado deveria ser recusado pela FK"
fi
pass "BLOCO B: slug nao cadastrado recusado pela FK"

# sistema novo entra por INSERT, sem migration nem deploy
psql_q t -c "insert into public.external_projects(slug,nome) values ('repo_novo_v9','Repo Novo V9')" >/dev/null
psql_q t -c "insert into public.external_message_log(project,request_id) values ('repo_novo_v9','novo-1')" >/dev/null 2>&1 \
  && pass "BLOCO B: sistema novo cadastrado por INSERT ja envia" || fail "BLOCO B: sistema novo cadastrado continuou recusado"
# desligar preserva historico
psql_q t -c "update public.external_projects set ativo=false where slug='repo_novo_v9'" >/dev/null
eq "$(psql_q t -c "select ativo::text from public.external_projects where slug='repo_novo_v9'" | tr -d ' ')" "false" "BLOCO B: desligar grava ativo=false"
eq "$(psql_q t -c "select count(*) from public.external_message_log where project='repo_novo_v9'" | tr -d ' ')" "1" "BLOCO B: historico do sistema desligado permanece"

# --- BLOCO C: ordem real (depois da 20261217090000) ----------------------------
docker exec -i "$container" psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 -c 'create database t2' >/dev/null
docker exec -i "$container" psql -U postgres -d t2 -q -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $f$ select null::uuid $f$;
create or replace function public.is_admin_or_supervisor(uid uuid) returns boolean language sql stable as $f$ select true $f$;
do $r$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if; end $guard$; end if; end $guard$; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end $guard$; end if; end $guard$; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $guard$; end if; end $guard$; end if;
end $r$;
create table public.external_groups(id uuid primary key default gen_random_uuid(), project text not null check (project in ('promo_gifts','promo_champions','promo_zapp')), group_key text not null);
create table public.external_channel_routing(id uuid primary key default gen_random_uuid(), project text not null check (project in ('promo_gifts','promo_champions','promo_zapp')), audience text not null);
create table public.external_message_log(id uuid primary key default gen_random_uuid(), project text not null check (project in ('promo_gifts','promo_champions','promo_zapp')), request_id text not null);
SQL
docker exec -i "$container" psql -U postgres -d t2 -q -v ON_ERROR_STOP=1 < "$anterior" >/dev/null \
  && pass "BLOCO C: 20261217090000 aplicada (CHECK de 10)" || fail "BLOCO C: migration anterior nao aplicou"
eq "$(psql_q t2 -c "select count(*) from pg_constraint where contype='c' and conname like '%_project_chk'" | tr -d ' ')" "3" "BLOCO C: CHECK nomeadas antes do cadastro"
docker exec -i "$container" psql -U postgres -d t2 -q -v ON_ERROR_STOP=1 < "$migration" >/dev/null \
  && pass "BLOCO C: cadastro aplicado por cima" || fail "BLOCO C: cadastro nao aplicou depois da anterior"
eq "$(psql_q t2 -c "select count(*) from pg_constraint where contype='c' and pg_get_constraintdef(oid) like '%project%'" | tr -d ' ')" "0" "BLOCO C: CHECK substituida (nao convivem)"
eq "$(psql_q t2 -c "select count(*) from pg_constraint where contype='f' and pg_get_constraintdef(oid) like '%external_projects%'" | tr -d ' ')" "3" "BLOCO C: FK no lugar da CHECK"

# --- BLOCO D: chave por sistema (20261218140000) --------------------------------
keys="$repo_root/supabase/migrations/20261218140000_external_project_keys.sql"
[[ -f "$keys" ]] || fail "migration de chaves ausente: $keys"
grep -q "api_key_hash" "$keys" && pass "D: chave guardada como hash" || fail "D: coluna de hash ausente"
if grep -q "api_key\b.*text" "$keys"; then fail "D: guarda a chave em claro"; fi
pass "D: nenhuma coluna com a chave em claro"

docker exec -i "$container" psql -U postgres -d t -q -v ON_ERROR_STOP=1 < "$keys" >/dev/null
pass "D: chave por sistema aplicada"
docker exec -i "$container" psql -U postgres -d t -q -v ON_ERROR_STOP=1 < "$keys" >/dev/null
pass "D: reaplicado (idempotente)"

eq "$(psql_q t -c "select relrowsecurity::text from pg_class where oid='public.external_project_keys'::regclass" | tr -d ' ')" \
   "true" "D: RLS ligada na tabela de chaves"
eq "$(psql_q t -c "select count(*) from pg_policies where schemaname='public' and policyname like 'external_project_keys\_%'" | tr -d ' ')" \
   "1" "D: uma policy de leitura, sem duplicata no reapply"
eq "$(psql_q t -c "select has_table_privilege('authenticated','public.external_project_keys','select')::text" | tr -d ' ')" \
   "true" "D: authenticated le o cadastro de chaves"
eq "$(psql_q t -c "select has_table_privilege('anon','public.external_project_keys','select')::text" | tr -d ' ')" \
   "false" "D: anon nao le chave"

chave=$(printf 'a%.0s' $(seq 1 64))
docker exec -i "$container" psql -U postgres -d t -q -v ON_ERROR_STOP=1 \
  -c "insert into public.external_project_keys (project, api_key_hash) values ('promo_gifts', '$chave')" >/dev/null
pass "D: chave do Gifts cadastrada"
if docker exec -i "$container" psql -U postgres -d t -q -c \
   "insert into public.external_project_keys (project, api_key_hash) values ('promo_supply', '$chave')" >/dev/null 2>&1; then
  fail "D: a mesma chave foi aceita por dois sistemas"
fi
pass "D: hash unico - uma chave nao vale para dois sistemas"
if docker exec -i "$container" psql -U postgres -d t -q -c \
   "insert into public.external_project_keys (project, api_key_hash) values ('promo_zapp', 'nao-e-hash')" >/dev/null 2>&1; then
  fail "D: hash fora do formato sha256 foi aceito"
fi
pass "D: hash fora do formato sha256 recusado"
if docker exec -i "$container" psql -U postgres -d t -q -c \
   "insert into public.external_project_keys (project, api_key_hash) values ('sistema_fantasma', '$(printf 'b%.0s' $(seq 1 64))')" >/dev/null 2>&1; then
  fail "D: sistema fora do cadastro ganhou chave"
fi
pass "D: chave so para sistema cadastrado (FK)"

# --- MUTACAO -------------------------------------------------------------------
# A migration existe por dois motivos: tirar o CHECK de 3 valores e ligar a FK ao
# cadastro. A mutacao mata o DROP do CHECK (o resto fica igual), entao a FK
# convive com o CHECK antigo e o sistema cadastrado continua recusado: e o
# sintoma que o bloco verde tem de pegar.
mut=/tmp/mut-cadastro.sql
sed "s/execute format('alter table public.%I drop constraint %I', v_tabela, v_con);/v_con := v_con; \/* mutacao: CHECK preservada *\//" "$migration" > "$mut"
grep -q "drop constraint %I" "$mut" && fail "MUTACAO: a copia ainda remove o CHECK"
docker exec -i "$container" psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 -c 'create database t3' >/dev/null
docker exec -i "$container" psql -U postgres -d t3 -q -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $f$ select null::uuid $f$;
create or replace function public.is_admin_or_supervisor(uid uuid) returns boolean language sql stable as $f$ select true $f$;
do $r$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if; end $guard$; end if; end $guard$; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end $guard$; end if; end $guard$; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $guard$; end if; end $guard$; end if;
end $r$;
create table public.external_message_log(id uuid primary key default gen_random_uuid(), project text not null check (project in ('promo_gifts','promo_champions','promo_zapp')), request_id text not null);
SQL
docker exec -i "$container" psql -U postgres -d t3 -q -v ON_ERROR_STOP=1 < "$mut" >/dev/null 2>&1 || true
if docker exec -i "$container" psql -U postgres -d t3 -q -c "insert into public.external_message_log(project,request_id) values ('brindes_sicoob','x')" >/dev/null 2>&1; then
  fail "MUTACAO: com o CHECK preservado 'brindes_sicoob' passou - o bloco verde nao depende do DROP"
fi
pass "MUTACAO: CHECK preservado faz o bloco verde falhar (o teste detecta a regressao)"

echo
echo "$ok verificacoes OK"
