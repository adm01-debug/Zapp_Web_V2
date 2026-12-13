#!/usr/bin/env bash
# CT-086/CT-087 — lixeira de contatos: listar, restaurar dentro de 30 dias e expurgar o
# que venceu.
#
# O defeito que este teste fixa: `delete_contact` so marcava `deleted_at` e NAO existia
# caminho de volta pela interface (nenhuma RPC de restauracao, nenhuma tela). Em producao
# isso deixou mais de mil contatos na lixeira sem o operador poder desfaze-lo.
#
# A migration e aplicada a partir do proprio arquivo versionado, sobre PostgreSQL 17
# descartavel, com `auth.uid()`/`auth.role()` lendo os claims da sessao simulada e com
# `is_admin_or_supervisor`/`can_delete_contacts` no papel que elas tem em producao (a
# permissao e decidida por elas, nao por esta migration).
#
# Nenhuma credencial de producao entra aqui.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261213120000_ct087_lixeira_contatos.sql"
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
  printf '%s
' "$out" | tail -n +2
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
# nessa janela e seguido de "socket nao existe" no primeiro psql (falha intermitente
# medida em 3 de 6 execucoes locais). Espere uma QUERY REAL responder duas vezes seguidas,
# padrao dos harnesses irmaos (talkx-template-columns, talkx-n102a-ddl).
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
# Cenario: roles do Supabase, auth.uid()/auth.role() por claim, contacts minimo,
# e os dois predicados que a migration DELEGA a decisao.
# ---------------------------------------------------------------------------
scenario_sql="$(mktemp /tmp/ct086-scenario.XXXXXX)"
cat > "$scenario_sql" <<'SCENARIO'

create role authenticated nologin;
create role anon nologin;
create role service_role nologin bypassrls;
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
  anonymized_at timestamptz,
  deleted_at timestamptz,
  updated_at timestamptz default now()
);
-- Em producao `is_admin_or_supervisor` devolve NULL para quem nao tem papel; aqui o
-- oraculo e a tabela de papeis simulada.
create table public._sim_roles (user_id uuid primary key, role text not null);
create function public.is_admin_or_supervisor(_user_id uuid) returns boolean
language sql stable as $$
  select coalesce((select role in ('admin','supervisor')
                     from public._sim_roles where user_id = _user_id), false);
$$;
-- Em producao `can_delete_contacts` decide por contato (responsavel/fila/papel); aqui
-- reduzimos ao papel, que e o eixo exercitado por esta migration.
create function public.can_delete_contacts(p_ids uuid[]) returns boolean
language sql stable as $$
  select coalesce((select role in ('admin','supervisor')
                     from public._sim_roles where user_id = auth.uid()), false);
$$;
grant usage on schema public, auth to authenticated, anon, service_role;
grant select, insert, update, delete on public.contacts to authenticated;
-- os predicados simulados sao SECURITY INVOKER: precisam ler a tabela de papeis.
grant select on public._sim_roles to authenticated, anon, service_role;
grant select on public.contacts to anon;
SCENARIO
psql_file "$scenario_sql" || fail "cenario nao aplicou"


psql_file "$migration" || fail "migration nao aplicou"

# ---------------------------------------------------------------------------
# Massa: 3 contatos na lixeira (recente, 20 dias, 40 dias) + 1 ativo + 1 expurgado.
# ---------------------------------------------------------------------------
ADMIN='11111111-1111-1111-1111-111111111111'
AGENTE='22222222-2222-2222-2222-222222222222'
psql_sql "
insert into public._sim_roles values ('$ADMIN','admin'), ('$AGENTE','agent');
insert into public.contacts (id, name, phone, email, company, deleted_at) values
  ('aaaaaaaa-0000-0000-0000-000000000001','Ana Recente','11999990001','ana@x.com','ACME', now() - interval '1 hour'),
  ('aaaaaaaa-0000-0000-0000-000000000002','Bia Vinte','11999990002',null,null,           now() - interval '20 days'),
  ('aaaaaaaa-0000-0000-0000-000000000003','Caio Antigo','11999990003',null,null,         now() - interval '40 days'),
  ('aaaaaaaa-0000-0000-0000-000000000004','Dora Ativa','11999990004',null,null,          null),
  ('aaaaaaaa-0000-0000-0000-000000000005','Eva Expurgada','11999990005',null,null,        now() - interval '50 days');
update public.contacts set anonymized_at = now() - interval '1 day'
 where id = 'aaaaaaaa-0000-0000-0000-000000000005';
" || fail "massa nao inseriu"

# 1) Retencao e fonte unica.
[[ "$(psql_sql "select public.contact_trash_retention_days()")" == "30" ]] \
  || fail "prazo de retencao diferente de 30"

# 2) Admin lista a lixeira: so os vivos (expurgado fora), com dias restantes e total.
linhas=$(as_user "select name || '|' || days_left from public.list_deleted_contacts() order by deleted_at desc;" "$ADMIN")
grep -q "Ana Recente|30" <<<"$linhas" || fail "dias restantes de Ana: $linhas"
grep -q "Bia Vinte|10" <<<"$linhas" || fail "dias restantes de Bia: $linhas"
grep -q "Caio Antigo|0" <<<"$linhas" || fail "vencido deveria sair com 0 dias: $linhas"
grep -q "Eva Expurgada" <<<"$linhas" && fail "contato anonimizado apareceu na lixeira"
grep -q "Dora Ativa" <<<"$linhas" && fail "contato ativo apareceu na lixeira"
ok "lixeira lista somente soft-deletados nao expurgados, com dias restantes"

total=$(as_user "select total_count from public.list_deleted_contacts() limit 1;" "$ADMIN")
[[ "$total" == "3" ]] || fail "total do filtro deveria ser 3, veio '$total'"
busca=$(as_user "select name from public.list_deleted_contacts('Bia');" "$ADMIN")
[[ "$busca" == "Bia Vinte" ]] || fail "busca por nome deveria achar Bia, veio '$busca'"
busca_tel=$(as_user "select name from public.list_deleted_contacts('90004');" "$ADMIN")
[[ -z "$busca_tel" ]] || fail "busca por telefone vazou contato ativo"
ok "busca por nome/telefone com total coerente"

# 3) Agente sem papel nao entra na lixeira (o servidor recusa, nao a UI).
expect_fail "select * from public.list_deleted_contacts();" "$AGENTE" "admin ou supervisor"
ok "agente comum recebe insufficient_privilege na lixeira"

# 4) Restaurar dentro do prazo volta o contato para a lista ativa.
n=$(as_user "select public.restore_contacts(array['aaaaaaaa-0000-0000-0000-000000000001']::uuid[]);" "$ADMIN")
[[ "$n" == "1" ]] || fail "restore deveria devolver 1, veio $n"
[[ "$(psql_sql "select deleted_at is null from public.contacts where id='aaaaaaaa-0000-0000-0000-000000000001'")" == "t" ]] \
  || fail "deleted_at nao foi limpo"
ok "restore dentro do prazo devolve o contato"

# 5) Restaurar vencido ou expurgado e recusado, sem tocar em nada.
expect_fail "select public.restore_contacts(array['aaaaaaaa-0000-0000-0000-000000000003']::uuid[]);" "$ADMIN" "prazo|vencido"
expect_fail "select public.restore_contacts(array['aaaaaaaa-0000-0000-0000-000000000005']::uuid[]);" "$ADMIN" "prazo|expurgado"
ok "restore recusa vencido e expurgado"

# 6) Agente comum nao restaura (mesmo papel exigido pela lixeira).
expect_fail "select public.restore_contacts(array['aaaaaaaa-0000-0000-0000-000000000002']::uuid[]);" "$AGENTE" "admin ou supervisor"
[[ "$(psql_sql "select deleted_at is not null from public.contacts where id='aaaaaaaa-0000-0000-0000-000000000002'")" == "t" ]] \
  || fail "agente restaurou contato que nao podia"
ok "restore exige o mesmo papel da lixeira"

# 7) restore_contact(id) devolve id e propaga o erro do lote.
[[ "$(as_user "select public.restore_contact('aaaaaaaa-0000-0000-0000-000000000002');" "$ADMIN")" \
   == "aaaaaaaa-0000-0000-0000-000000000002" ]] || fail "restore_contact nao devolveu o id"
ok "restore_contact devolve o id restaurado"

# 8) Expurgo anonimiza o vencido, preserva a linha e e idempotente.
n=$(as_user "select public.expire_deleted_contacts();" "$ADMIN")
[[ "$n" == "1" ]] || fail "expurgo deveria anonimizar 1, veio $n"
anon=$(psql_sql "select anonymized_at is not null and name = 'Contato expurgado' and email is null
                   from public.contacts where id='aaaaaaaa-0000-0000-0000-000000000003'")
[[ "$anon" == "t" ]] || fail "expurgo nao anonimizou a linha"
[[ "$(psql_sql "select count(*) from public.contacts where id='aaaaaaaa-0000-0000-0000-000000000003'")" == "1" ]] \
  || fail "expurgo apagou a linha (FKs/historico seriam perdidos)"
n2=$(as_user "select public.expire_deleted_contacts();" "$ADMIN")
[[ "$n2" == "0" ]] || fail "expurgo nao e idempotente (2a passada: $n2)"
ok "expurgo anonimiza, preserva a linha e e idempotente"

# 9) Agente comum nao expurga.
expect_fail "select public.expire_deleted_contacts();" "$AGENTE" "admin|supervisor"

# 10) anon nao executa nenhuma das quatro (grants revogados de PUBLIC/anon).
for fn in "select public.contact_trash_retention_days()" \
          "select * from public.list_deleted_contacts()" \
          "select public.restore_contacts(array[]::uuid[])" \
          "select public.expire_deleted_contacts()"; do
  docker exec "$container_name" psql -X -qAt -U postgres -d postgres \
    -c "set role anon; $fn;" >/dev/null 2>&1 \
    && fail "anon executou: $fn"
done
ok "anon nao executa nenhuma RPC da lixeira"

# 11) PUBLIC (grantee 0) tambem perdeu o EXECUTE -- o REVOKE cita PUBLIC, anon, e o
# `acldefault` de funcao concede EXECUTE a PUBLIC por padrao: se alguem trocar o REVOKE
# por um GRANT sem revogar, `anon` continua barrado pelo papel mas qualquer papel novo
# herda o privilegio. Conferido no ACL real, nao no texto da migration.
pub=$(psql_sql "select count(*) from pg_proc p
  join aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a on true
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('contact_trash_retention_days','list_deleted_contacts',
                     'restore_contacts','restore_contact','expire_deleted_contacts')
   and a.grantee = 0 and a.privilege_type = 'EXECUTE'")
[[ "$pub" == "0" ]] || fail "PUBLIC ainda tem EXECUTE em $pub funcao(oes) da lixeira"
ok "PUBLIC nao tem EXECUTE em nenhuma RPC da lixeira"

# 12) A migration e reaplicavel: o replay do repo aplica a cadeia inteira em base nova e
# uma migration nova pode ser reaplicada em ambiente que ja a recebeu. Tudo aqui e
# CREATE OR REPLACE + REVOKE/GRANT, entao a segunda passada tem de ser silenciosa.
psql_file "$migration" >/dev/null 2>&1 || fail "migration nao e reaplicavel (2a passada quebrou)"
ok "migration reaplicavel sem erro"

printf '\n[CT-086] OK — lixeira lista, restaura dentro do prazo, recusa vencido/expurgado, expurga por anonimizacao.\n'
