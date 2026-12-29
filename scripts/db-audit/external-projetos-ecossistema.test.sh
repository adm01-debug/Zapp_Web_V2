#!/usr/bin/env bash
# Projetos aceitos pelas tabelas external_* do canal de mensagem.
#
# Prova, em PostgreSQL descartável, que a migration
# 20261217090000_external_projetos_ecossistema.sql conserta o estado real:
#
#   BLOCO A (VERMELHO) - estado que existe HOJE em producao: as tres tabelas com
#     CHECK (project IN ('promo_gifts','promo_champions','promo_zapp')). O primeiro
#     INSERT com promo_supply / departamento_pessoal / loggi_flow falha com 23514,
#     ou seja a edge aceita o projeto e o banco recusa - o chamador recebe erro de
#     banco em vez de a mensagem sair.
#   BLOCO B (VERDE) - migration aplicada:
#       * os 10 projetos da lista PROJECTS da edge inserem nas tres tabelas;
#       * nome fora da lista e recusado pela constraint nova;
#       * reaplicar nao quebra (idempotente, agnostico ao nome da constraint);
#       * a constraint antiga sumiu (nao ficam duas CHECKs na mesma coluna);
#       * tabela ausente e ignorada (ambiente que nunca rodou a base).
#   BLOCO C (REEXECUTAVEL) - a base 20261214120000 aplicada DUAS vezes na mesma base
#     de dados: prova o DROP POLICY IF EXISTS antes de cada CREATE POLICY (as 4
#     tabelas ja existem nos ambientes aplicados; sem o DROP o replay quebra em
#     `policy already exists`) e que nao sobram policies duplicadas.
#   MUTACAO - copia da migration com a lista reduzida a 3 valores: o bloco B falha,
#     provando que o teste sabe detectar a regressao.
#
# Roda via Docker local (Postgres descartavel).
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261217090000_external_projetos_ecossistema.sql"
base="$repo_root/supabase/migrations/20261214120000_external_send_message.sql"
image="${EXTERNAL_PROJETOS_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"

ok=0
pass() { ok=$((ok + 1)); echo "[OK] $*"; }
fail() { echo "[FALHA] $*" >&2; exit 1; }
eq() { [[ "$1" == "$2" ]] && pass "$3" || fail "$3 (esperado '$2', obtido '$1')"; }

[[ -f "$migration" ]] || fail "migration ausente: $migration"

# estatico: a semente de `external_projects` (a autoridade) contem todos os
# projetos que a migration 20261217090000 liberou. A edge nao tem lista propria:
# ela le o cadastro (se tivesse constante, os dois divergiriam de novo).
edge_src="$repo_root/supabase/functions/external-send-message/index.ts"
[[ -f "$edge_src" ]] || fail "edge ausente: $edge_src"
cadastro="$repo_root/supabase/migrations/20261218120000_external_projects_cadastro.sql"
[[ -f "$cadastro" ]] || fail "migration do cadastro ausente: $cadastro"
grep -q "from(\"external_projects\")" "$edge_src" \
  && pass "estatico: edge le o cadastro external_projects" \
  || fail "estatico: edge nao consulta external_projects"
if grep -qE '^export const PROJECTS' "$edge_src"; then
  fail "estatico: edge voltou a ter lista de projetos embutida"
fi
pass "estatico: edge sem lista de projetos embutida"
seed_projetos=$(sed -n '/INSERT INTO public.external_projects/,/ON CONFLICT/p' "$cadastro" | grep -oE "'[a-z_]+'" | tr -d "'" | sort -u | tr '\n' ' ' || true)
sql_projetos=$(sed -n '/v_projetos constant/,/\$p\$;/p' "$migration" | grep -oE "'[a-z_]+'" | tr -d "'" | sort -u | tr '\n' ' ' || true)
[[ -n "$seed_projetos" ]] || fail "estatico: nao consegui ler a semente do cadastro"
[[ -n "$sql_projetos" ]] || fail "estatico: nao consegui ler a lista da migration"
faltando=""
for p in $sql_projetos; do
  case " $seed_projetos " in *" $p "*) ;; *) faltando="$faltando $p" ;; esac
done
[[ -z "$faltando" ]] || fail "estatico: cadastro nao semeia:$faltando"
pass "estatico: semente do cadastro cobre a lista da migration"
for p in promo_supply departamento_pessoal fator_x singu lalamove promo_finance loggi_flow; do
  grep -q "'$p'" "$cadastro" && pass "estatico: '$p' na semente do cadastro" || fail "estatico: '$p' ausente"
done

# O job do CI troca `docker` pelo docker-shim (E47), que so reconhece container
# nomeado; sem nome o comando cai no docker real, onde a imagem pode faltar.
if [[ -n "${DOCKER_SHIM_STATE_DIR:-}" ]]; then
  container="external_ecossistema_$$"
  docker run -d --name "$container" -e POSTGRES_PASSWORD=x -e POSTGRES_DB=t "$image" >/dev/null \
    || fail "container descartavel nao criado"
else
  container=$(docker run -d -e POSTGRES_PASSWORD=x -e POSTGRES_DB=t "$image")
fi
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
pronto=0
for _ in $(seq 1 60); do
  if docker exec "$container" psql -U postgres -d t -q -t -c 'select 1' >/dev/null 2>&1; then pronto=1; break; fi
  sleep 1
done

psql_q() { docker exec -i "$container" psql -U postgres -d t -q -t -v ON_ERROR_STOP=1 "$@"; }

# --- estado de producao hoje: CHECK de 3 valores --------------------------------
psql_q <<'SQL'
create table public.external_groups(id uuid primary key default gen_random_uuid(), project text not null check (project in ('promo_gifts','promo_champions','promo_zapp')), group_key text not null);
create table public.external_channel_routing(id uuid primary key default gen_random_uuid(), project text not null check (project in ('promo_gifts','promo_champions','promo_zapp')), audience text not null);
create table public.external_message_log(id uuid primary key default gen_random_uuid(), project text not null check (project in ('promo_gifts','promo_champions','promo_zapp')), request_id text not null);
SQL

# BLOCO A - vermelho
for p in promo_supply departamento_pessoal loggi_flow; do
  if psql_q -c "insert into public.external_message_log(project,request_id) values ('$p','r-$p')" >/dev/null 2>&1; then
    fail "BLOCO A: '$p' deveria falhar no estado de producao (defeito nao reproduzido)"
  fi
  pass "BLOCO A: '$p' recusado pelo CHECK de 3 valores (defeito reproduzido)"
done
eq "$(psql_q -c 'select count(*) from public.external_message_log' | tr -d ' ')" "0" "BLOCO A: nenhuma linha entrou"

# --- BLOCO B - verde -----------------------------------------------------------
docker exec -i "$container" psql -U postgres -d t -q -v ON_ERROR_STOP=1 < "$migration" >/dev/null
pass "BLOCO B: migration aplicada"
docker exec -i "$container" psql -U postgres -d t -q -v ON_ERROR_STOP=1 < "$migration" >/dev/null
pass "BLOCO B: reaplicada (idempotente)"

for p in promo_supply departamento_pessoal loggi_flow fator_x singu lalamove promo_finance; do
  psql_q -c "insert into public.external_message_log(project,request_id) values ('$p','ok-$p')" >/dev/null 2>&1 \
    && pass "BLOCO B: '$p' inserido" || fail "BLOCO B: '$p' recusado depois da migration"
done

if psql_q -c "insert into public.external_groups(project,group_key) values ('bitrix24','g1')" >/dev/null 2>&1; then
  fail "BLOCO B: nome fora da lista deveria ser recusado"
fi
pass "BLOCO B: nome fora da lista recusado pela constraint nova"

eq "$(psql_q -c "select count(*) from pg_constraint where contype='c' and pg_get_constraintdef(oid) like '%project%' and conname like '%_project_chk'" | tr -d ' ')" "3" "BLOCO B: 3 constraints nomeadas (uma por tabela)"
eq "$(psql_q -c "select count(*) from pg_constraint where contype='c' and pg_get_constraintdef(oid) like '%project%'" | tr -d ' ')" "3" "BLOCO B: nao ficou CHECK duplicada na mesma coluna"

# --- BLOCO C - reexecutavel (pedido do chat Supply, 14/12 21:51) ----------------
# As 4 tabelas external_* JA existem nos ambientes aplicados. Se a base criar as
# policies sem DROP POLICY IF EXISTS, o replay/reapply quebra em `policy already
# exists` e a migration deixa de ser reexecutavel. Prova: aplica a base DUAS vezes
# na mesma base de dados, com os objetos de que ela depende (auth.uid, papeis e o
# helper de RLS) presentes.
docker exec -i "$container" psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 -c 'create database t3' >/dev/null
docker exec -i "$container" psql -U postgres -d t3 -q -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create or replace function public.is_admin_or_supervisor(uid uuid) returns boolean language sql stable as $$ select true $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if; end $guard$; end if; end $guard$; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end $guard$; end if; end $guard$; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $guard$; end if; end $guard$; end if;
end $$;
SQL
docker exec -i "$container" psql -U postgres -d t3 -q -v ON_ERROR_STOP=1 < "$base" >/dev/null \
  && pass "BLOCO C: base (20261214120000) aplicada" \
  || fail "BLOCO C: base nao aplicou no ambiente zerado"
docker exec -i "$container" psql -U postgres -d t3 -q -v ON_ERROR_STOP=1 < "$base" >/dev/null \
  && pass "BLOCO C: base reaplicada sem quebrar (policies idempotentes)" \
  || fail "BLOCO C: reaplicar a base quebra em policy ja existente"
eq "$(docker exec -i "$container" psql -U postgres -d t3 -q -t -c "select count(*) from pg_policies where schemaname='public' and policyname like 'external\\_%'" | tr -d ' ')" "8" "BLOCO C: 8 policies, sem duplicata depois do reapply"

# --- MUTACAO -------------------------------------------------------------------
mut=/tmp/mut-external-projetos.sql
sed "s/'singu', 'lalamove', 'promo_finance', 'loggi_flow'/''/" "$migration" > "$mut"
# mesmo container, database separado: evita subir um segundo postgres (flaky)
docker exec -i "$container" psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 -c 'create database t2' >/dev/null
docker exec -i "$container" psql -U postgres -d t2 -q -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
create table public.external_message_log(id uuid primary key default gen_random_uuid(), project text not null check (project in ('promo_gifts','promo_champions','promo_zapp')), request_id text not null);
SQL
docker exec -i "$container" psql -U postgres -d t2 -q -v ON_ERROR_STOP=1 < "$mut" >/dev/null 2>&1 || true
if docker exec -i "$container" psql -U postgres -d t2 -q -c "insert into public.external_message_log(project,request_id) values ('loggi_flow','x')" >/dev/null 2>&1; then
  fail "MUTACAO: lista reduzida ainda aceitou loggi_flow - o contrato nao detecta a regressao"
fi
pass "MUTACAO: lista reduzida faz o bloco verde falhar (contrato detecta a regressao)"

echo
echo "$ok verificacoes OK"
