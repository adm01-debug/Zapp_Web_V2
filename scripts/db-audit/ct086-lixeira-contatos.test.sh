#!/usr/bin/env bash
# CT-086 - lixeira de contatos: listar, restaurar e expurgar o que passou da retencao.
#
# O defeito que este teste fixa: `delete_contact` so marcava `deleted_at` e NAO existia
# caminho de volta pela interface. Em producao isso deixou mais de mil contatos na
# lixeira sem o operador poder desfaze-lo, e nenhum expurgo definitivo depois do prazo
# de retencao (risco LGPD direto).
#
# A migration e aplicada a partir do proprio arquivo versionado, sobre PostgreSQL 17
# descartavel, com `auth.uid()`/`auth.role()` lendo os claims da sessao simulada e com
# `can_edit_contact`/`is_admin_or_supervisor`/`get_visible_agent_ids` exercendo o papel
# que elas tem em producao (a permissao e decidida por elas, nao por esta migration).
#
# Nenhuma credencial de producao entra aqui.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261213173000_ct086_lixeira_de_contatos.sql"
postgres_image="${CT086_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-ct086-test-$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-ct086-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
ok()   { printf '[ok] %s\n' "$1"; }

psql_sql() {
  docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"
}
psql_file() {
  docker exec -i "$container_name" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"
}
# Roda o SQL como `authenticated` com o claim sub = $2 (uid do usuario simulado).
as_user() {
  local sql="$1" uid="$2" out
  out=$(docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres <<SQL
begin;
select set_config('request.jwt.claims',
  json_build_object('sub', '$uid', 'role', 'authenticated')::text, true);
set local role authenticated;
$sql
commit;
SQL
) || return 1
  # a 1a linha e o eco do set_config; o resto e o resultado da consulta.
  printf '%s\n' "$out" | tail -n +2
}
# Espera falha (mensagem conferida) e devolve a mensagem.
expect_fail() {
  local sql="$1" uid="$2" pattern="$3"
  local out
  if out=$(as_user "$sql" "$uid" 2>&1); then
    fail "esperava erro /$pattern/ mas passou: $sql"
  fi
  grep -qiE "$pattern" <<<"$out" || fail "mensagem inesperada: $out"
}

docker run -d --name "$container_name" -e POSTGRES_PASSWORD=x \
  "$postgres_image" >/dev/null
# Prontidao: `pg_isready` sozinho NAO basta. O entrypoint da imagem sobe um servidor
# TEMPORARIO durante o initdb e o derruba antes do definitivo -- um `pg_isready` verde
# nessa janela e seguido de "socket nao existe" no primeiro psql. Espere uma QUERY REAL
# responder duas vezes seguidas, padrao dos harnesses irmaos.
subiu=0
for _ in $(seq 1 30); do
  if docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
    sleep 1
    if docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
      subiu=1
      break
    fi
  fi
  sleep 1
done
[ "$subiu" = 1 ] || { docker logs "$container_name" >&2 || true; fail "postgres nao subiu"; }

# ---------------------------------------------------------------------------
# Cenario: roles do Supabase, auth.uid()/auth.role() por claim, contacts minimo, as
# tabelas que o expurgo limpa e os predicados que a migration DELEGA a decisao.
# ---------------------------------------------------------------------------
scenario_sql="$(mktemp /tmp/ct086-scenario.XXXXXX)"
cat > "$scenario_sql" <<'SCENARIO'

do $zap$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $zap$;
create schema if not exists auth;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid;
$$;
create function auth.role() returns text language sql stable as $$
  select coalesce(nullif(auth.jwt() ->> 'role', ''), current_user::text);
$$;
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  name text,
  phone text,
  email text,
  company text,
  avatar_url text,
  notes text,
  tags text[] default '{}',
  lead_origin text,
  assigned_to uuid,
  queue_id uuid,
  anonymized_at timestamptz,
  deleted_at timestamptz,
  updated_at timestamptz default now()
);
-- tabelas que `purge_contacts` limpa antes do DELETE do contato
create table public.copilot_sessions (id uuid primary key default gen_random_uuid(), contact_id uuid);
create table public.copilot_feedback (id uuid primary key default gen_random_uuid(), contact_id uuid);
create table public.copilot_help_requests (id uuid primary key default gen_random_uuid(), contact_id uuid);
create table public.copilot_outcomes (id uuid primary key default gen_random_uuid(), contact_id uuid);
create table public.copilot_conversation_scores (id uuid primary key default gen_random_uuid(), contact_id uuid);
-- Em producao `is_admin_or_supervisor` devolve NULL para quem nao tem papel; aqui o
-- oraculo e a tabela de papeis simulada.
create table public._sim_roles (user_id uuid primary key, role text not null);
create function public.is_admin_or_supervisor(_user_id uuid) returns boolean
language sql stable as $$
  select coalesce((select role in ('admin','supervisor')
                     from public._sim_roles where user_id = _user_id), false);
$$;
create function public.get_visible_agent_ids(_user_id uuid) returns setof uuid
language sql stable as $$
  select _user_id;
$$;
create function public.get_profile_id_for_user(_user_id uuid) returns uuid
language sql stable as $$
  select _user_id;
$$;
-- Em producao `can_edit_contact` decide por contato (responsavel/fila/papel); aqui
-- reduzimos ao papel (5o argumento = is_admin_or_supervisor), que e o eixo desta migration.
create function public.can_edit_contact(
  p_assigned_to uuid, p_queue_id uuid, p_visible uuid[], p_profile uuid, p_admin boolean
) returns boolean language sql stable as $$
  select coalesce(p_admin, false);
$$;
grant usage on schema public, auth to authenticated, anon, service_role;
grant select, insert, update, delete on public.contacts to authenticated;
grant select on public._sim_roles to authenticated, anon, service_role;
SCENARIO
psql_file "$scenario_sql" || fail "cenario nao aplicou"

psql_file "$migration" || fail "migration nao aplicou"

# ---------------------------------------------------------------------------
# Massa: 3 contatos na lixeira (1 hora, 20 dias, 40 dias) + 1 ativo.
# ---------------------------------------------------------------------------
ADMIN='11111111-1111-1111-1111-111111111111'
AGENTE='22222222-2222-2222-2222-222222222222'
psql_sql "
insert into public._sim_roles values ('$ADMIN','admin'), ('$AGENTE','agent');
insert into public.contacts (id, name, phone, email, company, deleted_at) values
  ('aaaaaaaa-0000-0000-0000-000000000001','Ana Recente','11999990001','ana@x.com','ACME', now() - interval '1 hour'),
  ('aaaaaaaa-0000-0000-0000-000000000002','Bia Vinte','11999990002',null,null,           now() - interval '20 days'),
  ('aaaaaaaa-0000-0000-0000-000000000003','Caio Antigo','11999990003',null,null,         now() - interval '40 days'),
  ('aaaaaaaa-0000-0000-0000-000000000004','Dora Ativa','11999990004',null,null,          null);
" || fail "massa nao inseriu"

# 1) Retencao: uma unica fonte (`contact_trash_purge_after`), 30 dias a partir do deleted_at.
[[ "$(psql_sql "select (public.contact_trash_purge_after(now()) - now())::text")" == "30 days" ]] \
  || fail "prazo de retencao diferente de 30 dias"

# 2) Admin lista a lixeira: dias restantes coerentes, ativo fora.
linhas=$(as_user "select name || '|' || days_left from public.contacts_trash() order by deleted_at desc;" "$ADMIN")
grep -q "Ana Recente|30" <<<"$linhas"  || fail "dias restantes de Ana: $linhas"
grep -q "Bia Vinte|10"  <<<"$linhas"  || fail "dias restantes de Bia: $linhas"
grep -q "Caio Antigo|0" <<<"$linhas"  || fail "vencido deveria sair com 0 dias: $linhas"
grep -q "Dora Ativa" <<<"$linhas" && fail "contato ativo apareceu na lixeira"
ok "lixeira lista somente soft-deletados, com dias restantes"

# 3) Busca por nome e por telefone, sem vazar o que nao esta na lixeira.
total=$(as_user "select count(*) from public.contacts_trash();" "$ADMIN")
[[ "$total" == "3" ]] || fail "a lixeira deveria listar 3 contatos, veio '$total'"
busca=$(as_user "select name from public.contacts_trash('Bia');" "$ADMIN")
[[ "$busca" == "Bia Vinte" ]] || fail "busca por nome deveria achar Bia, veio '$busca'"
busca_tel=$(as_user "select name from public.contacts_trash('90004');" "$ADMIN")
[[ -z "$busca_tel" ]] || fail "busca por telefone vazou contato ativo"
ok "busca por nome e telefone, sem vazar contato ativo"

# 4) Agente comum nao ve a lixeira: a RPC filtra por `can_edit_contact` (zero linhas,
# nao erro) -- o servidor decide, a UI nao esconde.
[[ "$(as_user "select count(*) from public.contacts_trash();" "$AGENTE")" == "0" ]] \
  || fail "agente comum enxergou a lixeira"
ok "agente comum nao ve contato fora do seu alcance"

# 5) Restaurar dentro do prazo volta o contato para a lista ativa.
n=$(as_user "select public.restore_contacts(array['aaaaaaaa-0000-0000-0000-000000000001']::uuid[]);" "$ADMIN")
[[ "$n" == "1" ]] || fail "restore deveria devolver 1, veio $n"
[[ "$(psql_sql "select deleted_at is null from public.contacts where id='aaaaaaaa-0000-0000-0000-000000000001'")" == "t" ]] \
  || fail "deleted_at nao foi limpo"
ok "restore dentro do prazo devolve o contato"

# 6) O prazo de 30 dias governa o EXPURGO, nao a restauracao: contato vencido ainda pode
# voltar (apagar e irreversivel, restaurar nao). Fixa o desenho para ninguem "corrigir"
# isso recusando restore de vencido sem decidir no produto.
[[ "$(as_user "select public.restore_contacts(array['aaaaaaaa-0000-0000-0000-000000000003']::uuid[]);" "$ADMIN")" == "1" ]] \
  || fail "restore de vencido (ainda nao expurgado) deveria funcionar"
psql_sql "update public.contacts set deleted_at = now() - interval '40 days'
           where id='aaaaaaaa-0000-0000-0000-000000000003';" >/dev/null
ok "restore de vencido funciona enquanto nao houve expurgo"

# 7) Agente comum nao restaura (mesmo predicado da lixeira), e a mensagem diz por que.
expect_fail "select public.restore_contacts(array['aaaaaaaa-0000-0000-0000-000000000002']::uuid[]);" "$AGENTE" "nenhum contato restaurado|permissao"
[[ "$(psql_sql "select deleted_at is not null from public.contacts where id='aaaaaaaa-0000-0000-0000-000000000002'")" == "t" ]] \
  || fail "agente restaurou contato que nao podia"
ok "restore exige o mesmo predicado da lixeira"

# 8) Expurgo definitivo so depois de 30 dias: apaga o vencido e preserva o que esta no prazo.
n=$(as_user "select public.purge_contacts(array['aaaaaaaa-0000-0000-0000-000000000003']::uuid[]);" "$ADMIN")
[[ "$n" == "1" ]] || fail "expurgo deveria apagar 1, veio $n"
[[ "$(psql_sql "select count(*) from public.contacts where id='aaaaaaaa-0000-0000-0000-000000000003'")" == "0" ]] \
  || fail "expurgo nao apagou a linha vencida"
[[ "$(psql_sql "select count(*) from public.contacts where deleted_at is not null")" == "1" ]] \
  || fail "expurgo levou contato dentro do prazo"
ok "expurgo apaga o vencido e preserva o que esta no prazo"

# 9) Expurgo de quem nao venceu, de agente comum ou sem id: recusa explicita.
expect_fail "select public.purge_contacts(array['aaaaaaaa-0000-0000-0000-000000000002']::uuid[]);" "$ADMIN" "30 dias"
expect_fail "select public.purge_contacts(array['aaaaaaaa-0000-0000-0000-000000000002']::uuid[]);" "$AGENTE" "admin ou supervisor"
ok "expurgo recusa dentro do prazo e exige admin/supervisor"

# 10) anon nao executa nenhuma das quatro (grants revogados de PUBLIC/anon).
for fn in "select public.contact_trash_purge_after(now())" \
          "select * from public.contacts_trash()" \
          "select public.restore_contacts(array[]::uuid[])" \
          "select public.purge_contacts(array[]::uuid[])"; do
  docker exec "$container_name" psql -X -qAt -U postgres -d postgres \
    -c "set role anon; $fn;" >/dev/null 2>&1 \
    && fail "anon executou: $fn"
done
ok "anon nao executa nenhuma RPC da lixeira"

# 11) PUBLIC (grantee 0) tambem perdeu o EXECUTE -- `acldefault` de funcao concede EXECUTE
# a PUBLIC por padrao: se alguem trocar o REVOKE por um GRANT sem revogar, `anon` continua
# barrado pelo papel mas qualquer papel novo herda o privilegio. Conferido no ACL real.
pub=$(psql_sql "select count(*) from pg_proc p
  join aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a on true
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('contact_trash_purge_after','contacts_trash',
                     'restore_contacts','purge_contacts')
   and a.grantee = 0 and a.privilege_type = 'EXECUTE'")
[[ "$pub" == "0" ]] || fail "PUBLIC ainda tem EXECUTE em $pub funcao(oes) da lixeira"
ok "PUBLIC nao tem EXECUTE em nenhuma RPC da lixeira"

# 12) A migration e reaplicavel: tudo aqui e CREATE OR REPLACE + REVOKE/GRANT, entao a
# segunda passada tem de ser silenciosa.
psql_file "$migration" >/dev/null 2>&1 || fail "migration nao e reaplicavel (2a passada quebrou)"
ok "migration reaplicavel sem erro"

printf '\n[CT-086] OK - lixeira lista, restaura (inclusive vencido), expurga so depois de 30 dias.\n'
