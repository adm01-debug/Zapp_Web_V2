#!/usr/bin/env bash
# Harness de migration em PostgreSQL DESCARTÁVEL — prova fora de produção da
# migration 20261014010805_absent_agents_use_presence (card de banco "presenca real:
# reatribuicao por agente ausente usa agent_presence").
#
# Prova, num container efêmero (nunca toca banco real):
#   BLOCO A (RED) — com o corpo ANTERIOR, verbatim do repositório
#     (20260829040000_fix_reassign_absent_agents_last_seen_at.sql), um agente com
#     HEARTBEAT FRESCO em agent_presence e sem user_sessions recente é tratado como
#     AUSENTE e perde a carteira (o defeito do cartão).
#   BLOCO B (GREEN) — a migration REAL é aplicada; o mesmo agente mantém a carteira;
#     ausentes (só heartbeat parado) e offline explícito são realocados para quem tem
#     heartbeat fresco; fila sem candidato fresco não move nada.
#   Também: trigger anti-hijack REAL aplicado dos arquivos do repo (morde
#     nao-admin em UPDATE direto, libera admin e service_role sob a funcao),
#     guarda de papel, entrada inválida (NULL/negativo), ACL por papel real,
#     governanca do parametro (omitido usa default 2; explicito 30 muda o
#     resultado) e Rollback TOTAL (todas as linhas: default 30 + ACL nos 4
#     papeis + criterio antigo por comportamento).
#
# Uso: bash scripts/db-audit/absent-agents-presence.test.sh
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261014010805_absent_agents_use_presence.sql"
cname="zapp-v2-absent-presence-test-$$"

cleanup() {
  if [[ "$cname" =~ ^zapp-v2-absent-presence-test-[0-9]+$ ]]; then
    docker rm -f "$cname" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FALHOU] %s\n' "$1" >&2; exit 1; }

[ -f "$migration" ] || fail "migration nao encontrada: $migration"

# Imagem por POSTGRES_TEST_IMAGE (o workflow injeta TAG@sha256): o Docker local
# usa o alias da tag e o runner, o digest. Sem ler a variavel, o harness fica
# preso a `postgres:17-alpine` e depende de pull anonimo do Docker Hub.
pg_image="${POSTGRES_TEST_IMAGE:-postgres:17-alpine}"
if ! docker run --rm -d --name "$cname" -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=postgres \
  "$pg_image" >/dev/null; then
  printf 'FAIL: PostgreSQL de teste n?o iniciou (container %s nao pode ser criado)\n' "$cname" >&2
  exit 2
fi

# A saida do container e o que o retry-disposable reconhece como bootstrap; sem
# esta linha e sem o dump abaixo, uma subida lenta termina em `exit 2` mudo e o
# wrapper nao repete -- foi o que o CI mostrou (exit 2 em 1,4s, nenhuma saida).
if ! docker inspect -f '{{.State.Running}}' "$cname" 2>/dev/null | grep -q true; then
  printf 'FAIL: PostgreSQL de teste n?o iniciou (container %s n?o esta rodando)\n' "$cname" >&2
  docker logs "$cname" >&2 2>&1 || true
  exit 2
fi

pronto=0
for _ in $(seq 1 60); do
  if docker exec "$cname" pg_isready -U postgres -d postgres >/dev/null 2>&1; then
    pronto=1
    break
  fi
  sleep 1
done
if [[ "$pronto" -ne 1 ]]; then
  printf 'FAIL: PostgreSQL de teste n?o iniciou em 60s (container %s)\n' "$cname" >&2
  docker logs "$cname" >&2 2>&1 || true
  exit 2
fi

psql_sql() { docker exec "$cname" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"; }
psql_file() { docker exec -i "$cname" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"; }
as_user() {
  local jwt="$1" sql="$2"
  docker exec "$cname" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "SET ROLE authenticated; SELECT set_config('request.jwt.claims', '$jwt', false); $sql"
}
as_service() {
  local sql="$1"
  docker exec "$cname" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "SET ROLE service_role; SELECT set_config('request.jwt.claims', '{\"role\":\"service_role\"}', false); $sql"
}
expect_value() {
  local l="$1" e="$2" s="$3" a
  a="$(psql_sql "$s" | tail -n1)"
  [[ "$a" == "$e" ]] || fail "$l: esperado '$e', obtido '$a'"
  printf '[PASS] %s\n' "$l"
}
expect_error_code_as() {
  local l="$1" jwt="$2" sql="$3" code="$4" out
  out="$(as_user "$jwt" "$sql" 2>&1 || true)"
  grep -q "$code" <<<"$out" || fail "$l: esperado erro $code, obtido: $out"
  printf '[PASS] %s\n' "$l"
}

admin_jwt='{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}'
agent_jwt='{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated"}'

# ---------------------------------------------------------------------------
# Schema mínimo que a função real espera + fixtures.
# ---------------------------------------------------------------------------
psql_sql "
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $guard$; do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if; end $guard$; do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end $guard$;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  \$\$ select nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub','')::uuid \$\$;
create table public.profiles (id uuid primary key, user_id uuid, is_active boolean default true, max_chats integer);
create table public.user_roles (user_id uuid, role text);
create function public.is_admin_or_supervisor(p_id uuid) returns boolean language sql stable as
  \$\$ select exists(select 1 from public.user_roles ur where ur.user_id = p_id and ur.role in ('admin','supervisor')) \$\$;
create table public.contacts (id uuid primary key, assigned_to uuid, queue_id uuid,
  conversation_status text default 'open', deleted_at timestamptz, updated_at timestamptz default now());
create table public.queue_members (queue_id uuid, profile_id uuid, is_active boolean default true);
create table public.conversation_events (id bigserial primary key, contact_id uuid, event_type text,
  from_agent_id uuid, to_agent_id uuid, metadata jsonb);
create table public.agent_presence (user_id uuid primary key, status text default 'online',
  updated_at timestamptz default now());
create table public.user_sessions (id bigserial primary key, user_id uuid, is_active boolean, last_activity_at timestamptz);
-- Trigger fiel ao repo (migration 20260315172343): BEFORE UPDATE regrava updated_at.
create or replace function public.update_updated_at_column() returns trigger language plpgsql as \$\$ begin new.updated_at = now(); return new; end \$\$;
create trigger update_contacts_updated_at before update on public.contacts for each row execute function public.update_updated_at_column();
" >/dev/null

# Trigger anti-hijack REAL (o mesmo que dispara em producao): aplica os arquivos
# do repo em ordem, nao copia o corpo a mao (20260924203300 cria a trava,
# 20260929790000 e a versao vigente da funcao do trigger).
psql_file "$repo_root/supabase/migrations/20260924203300_prevent_contact_assignee_hijack.sql" >/dev/null
psql_file "$repo_root/supabase/migrations/20260929790000_contacts_hijack_guards_only_on_change.sql" >/dev/null
# Grants minimos p/ o UPDATE direto como authenticated (prova de que o trigger morde).
psql_sql "grant usage on schema public to authenticated, anon, service_role; grant select, update on public.contacts to authenticated;" >/dev/null

seed() {
  # Guarda de papel só checa admin/supervisor (is_admin_or_supervisor por user_id).
  psql_sql "
  insert into public.user_roles values ('00000000-0000-0000-0000-0000000000a1','admin');
  insert into public.profiles (id,user_id,is_active) values
    ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a1',true),
    ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000b2',true),
    ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000b3',true),
    ('00000000-0000-0000-0000-0000000000b4','00000000-0000-0000-0000-0000000000b4',true),
    ('00000000-0000-0000-0000-0000000000b5','00000000-0000-0000-0000-0000000000b5',true),
    ('00000000-0000-0000-0000-0000000000b6','00000000-0000-0000-0000-0000000000b6',true),
    ('00000000-0000-0000-0000-0000000000b7','00000000-0000-0000-0000-0000000000b7',true);
  -- q1: ausente(b2) + livre(b4) + parado(b6) + offline(b7); q2: ausente2(b5) + parado(b6)
  insert into public.queue_members (queue_id,profile_id) values
    ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000b2'),
    ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000b4'),
    ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000b6'),
    ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000b7'),
    ('00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000b5'),
    ('00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000b6'),
    ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000b3');
  -- PRESENTE b3: heartbeat fresco, SEM user_sessions, 5 contatos em q1 (carga alta p/ determinismo)
  insert into public.contacts (id,assigned_to,queue_id) values
    ('00000000-0000-0000-0000-0000000000c3','00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000d1'),
    ('00000000-0000-0000-0000-0000000000c4','00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000d1'),
    ('00000000-0000-0000-0000-0000000000c5','00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000d1'),
    ('00000000-0000-0000-0000-0000000000c6','00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000d1'),
    ('00000000-0000-0000-0000-0000000000c7','00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000d1');
  -- ausente1: 2 contatos em q1, sem heartbeat
  insert into public.contacts (id,assigned_to,queue_id) values
    ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000d1'),
    ('00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000d1');
  -- offline explícito b7: heartbeat fresco mas status offline -> ausente
  insert into public.contacts (id,assigned_to,queue_id) values
    ('00000000-0000-0000-0000-0000000000f7','00000000-0000-0000-0000-0000000000b7','00000000-0000-0000-0000-0000000000d1');
  -- heartbeat parado b6: 1 contato em q1
  insert into public.contacts (id,assigned_to,queue_id) values
    ('00000000-0000-0000-0000-0000000000f6','00000000-0000-0000-0000-0000000000b6','00000000-0000-0000-0000-0000000000d1');
  -- ausente2 b5: 2 contatos em q2 (fila sem candidato fresco)
  insert into public.contacts (id,assigned_to,queue_id) values
    ('00000000-0000-0000-0000-0000000000a5','00000000-0000-0000-0000-0000000000b5','00000000-0000-0000-0000-0000000000d2'),
    ('00000000-0000-0000-0000-0000000000b5','00000000-0000-0000-0000-0000000000b5','00000000-0000-0000-0000-0000000000d2');
  -- presença: b3 e b4 frescos online; b6 heartbeat parado; b7 offline explícito
  insert into public.agent_presence (user_id,status,updated_at) values
    ('00000000-0000-0000-0000-0000000000b3','online', now()),
    ('00000000-0000-0000-0000-0000000000b4','online', now()),
    ('00000000-0000-0000-0000-0000000000b6','online', now() - interval '10 minutes'),
    ('00000000-0000-0000-0000-0000000000b7','offline', now());
  -- user_sessions: SO b4 tem sessao recente (é o que o critério antigo exigia do substituto)
  insert into public.user_sessions (user_id,is_active,last_activity_at)
    values ('00000000-0000-0000-0000-0000000000b4',true, now());
  " >/dev/null
}

reset_contacts() {
  psql_sql "
  alter table public.contacts disable trigger update_contacts_updated_at;
  update public.contacts set assigned_to = case id
    when '00000000-0000-0000-0000-0000000000c3' then '00000000-0000-0000-0000-0000000000b3'
    when '00000000-0000-0000-0000-0000000000c4' then '00000000-0000-0000-0000-0000000000b3'
    when '00000000-0000-0000-0000-0000000000c5' then '00000000-0000-0000-0000-0000000000b3'
    when '00000000-0000-0000-0000-0000000000c6' then '00000000-0000-0000-0000-0000000000b3'
    when '00000000-0000-0000-0000-0000000000c7' then '00000000-0000-0000-0000-0000000000b3'
    when '00000000-0000-0000-0000-0000000000e1' then '00000000-0000-0000-0000-0000000000b2'
    when '00000000-0000-0000-0000-0000000000e2' then '00000000-0000-0000-0000-0000000000b2'
    when '00000000-0000-0000-0000-0000000000f7' then '00000000-0000-0000-0000-0000000000b7'
    when '00000000-0000-0000-0000-0000000000f6' then '00000000-0000-0000-0000-0000000000b6'
    when '00000000-0000-0000-0000-0000000000a5' then '00000000-0000-0000-0000-0000000000b5'
    when '00000000-0000-0000-0000-0000000000b5' then '00000000-0000-0000-0000-0000000000b5'
  end::uuid, updated_at = '2020-01-01', conversation_status = 'open';
  alter table public.contacts enable trigger update_contacts_updated_at;
  delete from public.conversation_events;
  " >/dev/null
}

# ===========================================================================
# BLOCO A (RED) — corpo ANTERIOR, verbatim do repositório.
# ===========================================================================
psql_sql "
CREATE OR REPLACE FUNCTION public.reassign_absent_agents(inactive_minutes integer DEFAULT 30)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS \$function\$
DECLARE v_absent RECORD; v_new_agent UUID; v_reassigned INTEGER := 0; v_contact RECORD;
BEGIN
  IF (current_setting('request.jwt.claims', true)::jsonb->>'role') = 'authenticated'
     AND NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'reassign_absent_agents: requer perfil admin ou supervisor';
  END IF;
  FOR v_absent IN
    SELECT p.id AS agent_id FROM profiles p
    WHERE p.is_active = true AND EXISTS (SELECT 1 FROM contacts c WHERE c.assigned_to = p.id)
      AND NOT EXISTS (SELECT 1 FROM user_sessions us
        WHERE us.user_id = p.user_id AND us.is_active = true
          AND us.last_activity_at > now() - (inactive_minutes || ' minutes')::interval)
  LOOP
    FOR v_contact IN SELECT c.id, c.queue_id FROM contacts c WHERE c.assigned_to = v_absent.agent_id
    LOOP
      SELECT qm.profile_id INTO v_new_agent FROM queue_members qm JOIN profiles p ON p.id = qm.profile_id
      WHERE (v_contact.queue_id IS NULL OR qm.queue_id = v_contact.queue_id)
        AND qm.is_active = true AND p.is_active = true AND p.id != v_absent.agent_id
        AND EXISTS (SELECT 1 FROM user_sessions us
          WHERE us.user_id = p.user_id AND us.is_active = true
            AND us.last_activity_at > now() - (inactive_minutes || ' minutes')::interval)
      ORDER BY (SELECT COUNT(*) FROM contacts cc WHERE cc.assigned_to = qm.profile_id) ASC LIMIT 1;
      IF v_new_agent IS NOT NULL THEN
        UPDATE contacts SET assigned_to = v_new_agent WHERE id = v_contact.id;
        INSERT INTO conversation_events (contact_id, event_type, from_agent_id, to_agent_id, metadata)
        VALUES (v_contact.id, 'absence_reassign', v_absent.agent_id, v_new_agent,
                jsonb_build_object('reason', 'agent_inactive', 'inactive_minutes', inactive_minutes));
        v_reassigned := v_reassigned + 1;
      END IF;
    END LOOP;
  END LOOP;
  RETURN v_reassigned;
END; \$function\$;
" >/dev/null
seed
# Chama o corpo antigo como admin (authenticated + admin) para disparar o defeito.
as_user "$admin_jwt" "select public.reassign_absent_agents(30);" >/dev/null
# O agente PRESENTE (heartbeat fresco, sem user_sessions) perde a carteira -> defeito.
expect_value "RED: criterio antigo trata quem tem heartbeat como ausente (b3 perde os 5 contatos)" \
  "0" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b3'"
expect_value "RED: quem tem heartbeat foi para o substituto escolhido por user_sessions (b4 = 9)" \
  "9" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b4'"

# ===========================================================================
# BLOCO B (GREEN) — migration REAL aplicada.
# ===========================================================================
psql_file "$migration" >/dev/null
reset_contacts

expect_value "GREEN: b3 (heartbeat fresco, sem user_sessions) NAO perde a carteira" \
  "5" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b3'"

# Reatribuição real como admin (authenticated + admin).
v_reassign="$(as_user "$admin_jwt" "select public.reassign_absent_agents(2);" | tail -n1)"
[[ "$v_reassign" == "4" ]] || fail "GREEN: retorno esperado 4 (b2=2, b7=1, b6=1), obtido '$v_reassign'"
printf '[PASS] %s\n' "GREEN: retorno conta 4 contatos (b2=2, b7=1 offline, b6=1 parado)"

expect_value "GREEN: ausente1 (sem heartbeat) realocado para o candidato fresco b4" \
  "0" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b2'"
expect_value "GREEN: offline explicito b7 realocado (nao online)" \
  "0" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b7'"
expect_value "GREEN: heartbeat parado b6 realocado (frescor importa)" \
  "0" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b6'"
expect_value "GREEN: substituto fresco b4 recebeu os 4" \
  "4" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b4'"
expect_value "GREEN: fila q2 sem candidato fresco NAO move nada (b5 mantem 2)" \
  "2" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b5'"

# --- gatilho de updated_at (BEFORE UPDATE): so a linha movida muda; o resto fica ---------
expect_value "gatilho: b3 (nao movido) mantem updated_at original (5)" \
  "5" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b3' and updated_at = '2020-01-01'"
expect_value "gatilho: so as 4 linhas movidas tiveram updated_at regravado" \
  "4" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b4' and updated_at > '2020-01-01'"
expect_value "FSM: reatribuicao nao muda conversation_status (segue 'open')" \
  "4" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b4' and conversation_status='open'"

expect_value "GREEN: eventos gravados = 4 ('absence_reassign')" \
  "4" "select count(*) from public.conversation_events where event_type='absence_reassign'"
expect_value "GREEN: evento aponta origem/destino corretos" \
  "1" "select count(*) from public.conversation_events where from_agent_id='00000000-0000-0000-0000-0000000000b6' and to_agent_id='00000000-0000-0000-0000-0000000000b4'"

# --- trigger anti-hijack REAL: morde quem deve morder, libera quem deve passar --
# UPDATE direto como authenticated nao-admin desviando contato alheio (c3, de b3
# para b4): o trigger instalado dos arquivos REAIS barra. Prova que ele esta vivo
# no harness (sem ele, esse UPDATE passaria e o GREEN acima seria vacuo).
expect_error_code_as "Trigger vivo: nao-admin nao desvia contato alheio" \
  "$agent_jwt" "update public.contacts set assigned_to='00000000-0000-0000-0000-0000000000b4' where id='00000000-0000-0000-0000-0000000000c3';" "Sem permissao para atribuir contato a este agente"

# service_role sob a funcao: guard pula (role <> authenticated) e trigger pula;
# os mesmos 4 contatos sao realocados (passa quando deve passar).
reset_contacts
v_svc="$(as_service "select public.reassign_absent_agents(2);" | tail -n1)"
[[ "$v_svc" == "4" ]] || fail "service_role: retorno esperado 4, obtido '$v_svc'"
printf '[PASS] %s\n' "service_role: UPDATE sob a funcao passa no trigger (4 realocados)"
expect_value "service_role: b4 recebeu os 4" \
  "4" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b4'"
expect_value "service_role: eventos gravados = 4 ('absence_reassign')" \
  "4" "select count(*) from public.conversation_events where event_type='absence_reassign'"

# --- guarda de papel: authenticated sem admin/supervisor nao executa -------------
expect_error_code_as "Authenticated nao-admin e barrado (raise do guard)" \
  "$agent_jwt" "select public.reassign_absent_agents(2);" "requer perfil admin ou supervisor"

# --- entrada invalida -----------------------------------------------------------
expect_error_code_as "inactive_minutes NULL -> 22023" \
  "$admin_jwt" "do \$\$ begin perform public.reassign_absent_agents(NULL); exception when others then raise notice 'SQLSTATE=%', SQLSTATE; end \$\$;" "22023"
expect_error_code_as "inactive_minutes negativo -> 22023" \
  "$admin_jwt" "do \$\$ begin perform public.reassign_absent_agents(-5); exception when others then raise notice 'SQLSTATE=%', SQLSTATE; end \$\$;" "22023"

# --- default da janela ----------------------------------------------------------
expect_value "GREEN: default de inactive_minutes e 2" \
  "2" "select (regexp_match(pg_get_function_arguments('public.reassign_absent_agents(integer)'::regprocedure::oid),'DEFAULT ([0-9]+)'))[1] from pg_proc where oid='public.reassign_absent_agents(integer)'::regprocedure;"

# --- ACL por papel real ---------------------------------------------------------
expect_value "ACL: authenticated executa" "t" \
  "select has_function_privilege('authenticated','public.reassign_absent_agents(integer)','EXECUTE');"
expect_value "ACL: service_role executa" "t" \
  "select has_function_privilege('service_role','public.reassign_absent_agents(integer)','EXECUTE');"
expect_value "ACL: anon NAO executa" "f" \
  "select has_function_privilege('anon','public.reassign_absent_agents(integer)','EXECUTE');"
expect_value "ACL: PUBLIC NAO executa" "f" \
  "select has_function_privilege('public','public.reassign_absent_agents(integer)','EXECUTE');"

# --- o parametro governa; o default so preenche a omissao (ponto 3) ---------------
# Chamada sem argumento usa o default 2: mesmo resultado do explicito 2 (4).
reset_contacts
v_def="$(as_user "$admin_jwt" "select public.reassign_absent_agents();" | tail -n1)"
[[ "$v_def" == "4" ]] || fail "default omitido: esperado 4 (igual ao explicito 2), obtido '$v_def'"
printf '[PASS] %s\n' "Parametro omitido usa o default 2 (4 realocados)"
# Explicito 30: janela larga torna o heartbeat parado de b6 (10 min) fresco — b6
# deixa de ser ausente E vira candidato em q2, entao b5 (q2) vai para b6.
reset_contacts
v_wide="$(as_user "$admin_jwt" "select public.reassign_absent_agents(30);" | tail -n1)"
[[ "$v_wide" == "5" ]] || fail "explicito 30: esperado 5 (b2=2, b7=1, b5=2 via b6 fresco), obtido '$v_wide'"
printf '[PASS] %s\n' "Explicito 30 governa: janela larga inclui b6 como fresco (5 realocados)"
expect_value "Explicito 30: b4 recebe 3 (e1, e2, f7)" \
  "3" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b4'"
expect_value "Explicito 30: b6 mantem f6 e recebe q2 (b6=3)" \
  "3" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b6'"
expect_value "Explicito 30: b3 presente mantem os 5" \
  "5" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b3'"

# --- Rollback executavel: TODAS as linhas (nao so a 1a), ACL + comportamento -----
psql_sql "$(sed -n 's/^--   //p' "$migration")" >/dev/null
expect_value "Rollback roda: volta default 30 e o criterio antigo" \
  "30" "select (regexp_match(pg_get_function_arguments('public.reassign_absent_agents(integer)'::regprocedure::oid),'DEFAULT ([0-9]+)'))[1] from pg_proc where oid='public.reassign_absent_agents(integer)'::regprocedure;"
expect_value "Rollback: authenticated executa" "t" \
  "select has_function_privilege('authenticated','public.reassign_absent_agents(integer)','EXECUTE');"
expect_value "Rollback: service_role executa" "t" \
  "select has_function_privilege('service_role','public.reassign_absent_agents(integer)','EXECUTE');"
expect_value "Rollback: anon NAO executa" "f" \
  "select has_function_privilege('anon','public.reassign_absent_agents(integer)','EXECUTE');"
expect_value "Rollback: PUBLIC NAO executa" "f" \
  "select has_function_privilege('public','public.reassign_absent_agents(integer)','EXECUTE');"
# Comportamento pos-rollback: criterio antigo (user_sessions; so b4 tem sessao
# recente) com default 30 — b3 com heartbeat fresco perde a carteira (9 = 5+2+1+1).
reset_contacts
v_rb="$(as_user "$admin_jwt" "select public.reassign_absent_agents();" | tail -n1)"
[[ "$v_rb" == "9" ]] || fail "pos-rollback (criterio antigo, default 30): esperado 9, obtido '$v_rb'"
printf '[PASS] %s\n' "pos-rollback: criterio antigo restaurado por comportamento (9 realocados)"
expect_value "pos-rollback: b3 perde os 5 (criterio user_sessions)" \
  "0" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b3'"
expect_value "pos-rollback: b4 concentra os 9" \
  "9" "select count(*) from public.contacts where assigned_to='00000000-0000-0000-0000-0000000000b4'"

printf '\nTODOS OS BLOCOS PASSARAM\n'
