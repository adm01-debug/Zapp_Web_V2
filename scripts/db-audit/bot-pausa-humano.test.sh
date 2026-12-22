#!/usr/bin/env bash
# IA-108c (docs/pendencias/disputa-bot-a-atendente-ia108.md): o bot pausa quando
# um atendente RESPONDE numa conversa sem atribuição. Migrations testadas:
#   supabase/migrations/20261209181000_bot_pausa_quando_humano_responde.sql
#   supabase/migrations/20261212100000_ia108c_posse_pelo_eco_do_aparelho.sql
#
# Roda em PostgreSQL 16 descartável, com tabelas mínimas e as funções REAIS de
# posse extraídas dos arquivos de migration (conversation_ownership/conversation_owner de
# 20261129160000, hold_conversation de 20261129162000, get_profile_id_for_user de
# 20260909200000). Nenhuma credencial; nada toca o banco de produção.
#
#   ANTES    — sem a migration, humano responde e nenhuma posse nasce (o furo).
#   DEPOIS   — humano responde sem atribuição: posse 'agent' do perfil dele; mensagem do
#              bot/ausência (service key, agent_id = dono da conexão) não registra;
#              sender 'contact' e mensagem de grupo não registram; agent_id de outra
#              pessoa não registra; resposta seguida é idempotente (1 linha, janela renovada).
#   FALHA    — contato fora do escopo, hold_conversation quebrada e tabela de posse
#              ausente viram WARNING e a mensagem É gravada.
#   PRIVS    — a função do gatilho não tem EXECUTE para anon/authenticated.
#   APARELHO — hold_conversation_from_device: grava posse 'agent' com o dono do evento,
#              dono desconhecido não apaga o dono gravado, não encurta posse mais longa,
#              valida prazo/identificadores, é SECURITY DEFINER e só service_role executa.
#   REAPLICA — as duas migrations são idempotentes.
#
# Uso: bash scripts/db-audit/bot-pausa-humano.test.sh
#      Com docker: BOT_PAUSA_TEST_POSTGRES_IMAGE=postgres:17-alpine (default)
#      Sem docker: usa os binários locais em BOT_PAUSA_PG_BIN (default /usr/lib/postgresql/16/bin)
#                  e BOT_PAUSA_PG_PORT (default 5517); como root, o servidor roda como `postgres`.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
mig_dir="$repo_root/supabase/migrations"
migration="$mig_dir/20261209181000_bot_pausa_quando_humano_responde.sql"
migration_device="$mig_dir/20261212100000_ia108c_posse_pelo_eco_do_aparelho.sql"
postgres_image="${BOT_PAUSA_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
pg_bin="${BOT_PAUSA_PG_BIN:-/usr/lib/postgresql/16/bin}"
pg_port="${BOT_PAUSA_PG_PORT:-5517}"
container_name="zapp-v2-bot-pausa-test-$$"
tmp_base="${TMPDIR:-$repo_root/.tmp}"
mkdir -p "$tmp_base"
tmp_dir="$(mktemp -d "$tmp_base/zapp-v2-bot-pausa-test.XXXXXX")"
mode=local
docker info >/dev/null 2>&1 && mode=docker
passed=0

pg_as() { if [[ "$(id -u)" == 0 ]]; then su postgres -c "$*"; else bash -c "$*"; fi; }

cleanup() {
  if [[ "$mode" == docker ]]; then
    docker rm -f "$container_name" >/dev/null 2>&1 || true
  else
    [[ -d "$tmp_dir/data" ]] && pg_as "'$pg_bin/pg_ctl' -D '$tmp_dir/data' -m immediate stop" >/dev/null 2>&1 || true
  fi
  case "$tmp_dir" in
    */zapp-v2-bot-pausa-test.*) rm -rf -- "$tmp_dir" ;;
  esac
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
ok()   { printf '[OK] %s\n' "$1"; ((passed += 1)); }

# psql dentro do banco descartável; stdin = SQL. Devolve stdout+stderr (para ler WARNING).
psql_in() {
  if [[ "$mode" == docker ]]; then
    docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres
  else
    "$pg_bin/psql" -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -p "$pg_port" -U postgres -d postgres
  fi
}
q()   { printf '%s\n' "$1" | psql_in 2>&1; }
qf()  { psql_in < "$1" 2>&1; }

assert_eq() { # label esperado obtido
  [[ "$3" == "$2" ]] || fail "$1: esperado '$2', obtido '$3'"
  ok "$1 = $3"
}
assert_contains() { # label trecho texto
  [[ "$3" == *"$2"* ]] || { printf '%s\n' "$3" >&2; fail "$1: esperava conter '$2'"; }
  ok "$1"
}

# Bloco `create/CREATE OR REPLACE FUNCTION <nome> ... $$;` de um arquivo real.
extract_fn() { # arquivo nome
  awk -v name="$2" '
    !on && index(tolower($0), "create or replace function " name "(") == 1 { on = 1 }
    on { print }
    on && $0 == "$$;" { exit }
  ' "$1"
}

# ── banco descartável ────────────────────────────────────────────────────────
if [[ "$mode" == docker ]]; then
  docker run -d --name "$container_name" -e POSTGRES_HOST_AUTH_METHOD=trust "$postgres_image" >/dev/null
else
  [[ -x "$pg_bin/initdb" ]] || fail "sem docker e sem binários do Postgres em $pg_bin"
  mkdir -p "$tmp_dir/data"
  if [[ "$(id -u)" == 0 ]]; then chown postgres "$tmp_dir" "$tmp_dir/data"; fi
  pg_as "'$pg_bin/initdb' -D '$tmp_dir/data' -U postgres --auth=trust >/dev/null"
  pg_as "'$pg_bin/pg_ctl' -D '$tmp_dir/data' -o '-p $pg_port -k $tmp_dir -c listen_addresses=127.0.0.1' -l '$tmp_dir/pg.log' -w start >/dev/null"
fi
# A imagem oficial do postgres reinicia o servidor uma vez no bootstrap: um
# `select 1` pode cair na instancia temporaria e o `show server_version_num`
# seguinte ja pega o socket desligando ("FATAL: the database system is shutting
# down"). Como `q` junta stderr no stdout, o erro virava a "versao" lida e o
# teste falhava por infraestrutura (run 50825996890). O proprio loop de
# readiness passa a exigir a versao 17, repetindo ate o servidor definitivo.
# Na primeira iteracao o socket pode nem existir ainda e o `psql` sai com 2;
# com `set -e` + `pipefail` isso derrubava o script na hora (exit 2 silencioso,
# run 50885054277). Por isso a consulta do readiness e a unica que tolera erro.
ready=0
for _ in $(seq 1 60); do
  _ver="$(q 'show server_version_num' 2>/dev/null || true)"
  if [[ "$_ver" == 17* ]]; then ready=1; break; fi
  sleep 1
done
[[ "$ready" == 1 ]] || fail "o banco descartável não é Postgres 17"
ok "Postgres 17 descartável no ar"

# ── identificadores sintéticos ───────────────────────────────────────────────
P_H='10000000-0000-0000-0000-0000000000a1'; U_H='20000000-0000-0000-0000-0000000000a1'   # atendente
P_O='10000000-0000-0000-0000-0000000000a2'; U_O='20000000-0000-0000-0000-0000000000a2'   # dono da conexão (bot)
CONN='50000000-0000-0000-0000-0000000000a1'
C_SEM='30000000-0000-0000-0000-000000000001'    # sem atribuição
C_BOT='30000000-0000-0000-0000-000000000002'
C_CTT='30000000-0000-0000-0000-000000000003'
C_OUT='30000000-0000-0000-0000-000000000004'
C_IDEM='30000000-0000-0000-0000-000000000005'
C_HID='30000000-0000-0000-0000-000000000006'    # fora do escopo do atendente
C_BOOM='30000000-0000-0000-0000-000000000007'
C_NOTAB='30000000-0000-0000-0000-000000000008'
C_ANTES='30000000-0000-0000-0000-000000000009'
GRP='60000000-0000-0000-0000-0000000000a1'

human="SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims='{\"role\":\"authenticated\"}'; SET LOCAL request.jwt.claim.sub='$U_H';"
botsess="SET LOCAL ROLE service_role; SET LOCAL request.jwt.claims='{\"role\":\"service_role\"}';"

# ── esquema mínimo + funções reais de posse ──────────────────────────────────
q "
DO \$g\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END \$g\$;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid \$\$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS \$\$
  SELECT nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role' \$\$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid UNIQUE, is_active boolean DEFAULT true);
CREATE TABLE public.contacts (id uuid PRIMARY KEY, whatsapp_connection_id uuid, assigned_to uuid, queue_id uuid);
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid REFERENCES public.contacts(id),
  whatsapp_group_id uuid,
  whatsapp_connection_id uuid,
  sender text NOT NULL CHECK (sender IN ('agent','contact')),
  agent_id uuid REFERENCES public.profiles(id),
  content text NOT NULL,
  status text
);
GRANT SELECT, INSERT ON public.messages TO authenticated, service_role;
GRANT SELECT ON public.contacts, public.profiles TO authenticated, service_role;
CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE AS \$\$ SELECT false \$\$;
-- Visibilidade mínima: todo contato é visível, exceto C_HID.
CREATE FUNCTION public.is_contact_visible_to_user(p_contact_id uuid, p_user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER AS \$\$
  SELECT p_contact_id <> '$C_HID'::uuid AND EXISTS (SELECT 1 FROM public.profiles WHERE user_id = p_user_id) \$\$;
INSERT INTO public.profiles VALUES ('$P_H', '$U_H'), ('$P_O', '$U_O');
INSERT INTO public.contacts (id, whatsapp_connection_id) VALUES
  ('$C_SEM','$CONN'),('$C_BOT','$CONN'),('$C_CTT','$CONN'),('$C_OUT','$CONN'),('$C_IDEM','$CONN'),
  ('$C_HID','$CONN'),('$C_BOOM','$CONN'),('$C_NOTAB','$CONN'),('$C_ANTES','$CONN');
" >/dev/null
extract_fn "$mig_dir/20260909200000_harden_inbox_contact_authorization.sql" 'public.get_profile_id_for_user' > "$tmp_dir/get_profile.sql"
[[ -s "$tmp_dir/get_profile.sql" ]] || fail "não achei get_profile_id_for_user na migration real"
qf "$tmp_dir/get_profile.sql" >/dev/null
qf "$mig_dir/20261129160000_ia108_lease_de_posse_bot_atendente.sql" >/dev/null
extract_fn "$mig_dir/20261129162000_ia108_assumir_e_devolver_registram_posse.sql" 'public.hold_conversation' > "$tmp_dir/hold.sql"
[[ -s "$tmp_dir/hold.sql" ]] || fail "não achei hold_conversation na migration real"
qf "$tmp_dir/hold.sql" >/dev/null
q "GRANT EXECUTE ON FUNCTION public.get_profile_id_for_user(uuid), public.hold_conversation(uuid, integer) TO authenticated, service_role;" >/dev/null
ok "esquema mínimo e funções reais de posse carregados"

owner_of() { q "SELECT coalesce(public.conversation_owner('$1','$CONN'), 'ninguem');"; }
rows_of()  { q "SELECT count(*) FROM public.conversation_ownership WHERE contact_id='$1';"; }
msgs_of()  { q "SELECT count(*) FROM public.messages WHERE contact_id='$1';"; }
human_insert() { # contato agent_id  -> saída do psql (para ler WARNING)
  q "BEGIN; $human INSERT INTO public.messages (contact_id, whatsapp_connection_id, sender, agent_id, content, status)
     VALUES ('$1', '$CONN', 'agent', '$2', 'resposta do atendente', 'sending'); COMMIT;"
}

# ── ANTES: sem a migration o furo existe ─────────────────────────────────────
human_insert "$C_ANTES" "$P_H" >/dev/null
assert_eq "ANTES: humano responde e a posse NÃO nasce (o furo)" ninguem "$(owner_of "$C_ANTES")"

# ── aplica a migration real ──────────────────────────────────────────────────
qf "$migration" >/dev/null
ok "migration 20261209181000 aplicada"
qf "$migration_device" >/dev/null
q "GRANT EXECUTE ON FUNCTION public.hold_conversation_from_device(uuid, uuid, uuid, integer) TO service_role;" >/dev/null
ok "migration 20261212100000 aplicada"

# ── DEPOIS ───────────────────────────────────────────────────────────────────
out="$(human_insert "$C_SEM" "$P_H")"
[[ "$out" != *WARNING* ]] || { printf '%s\n' "$out" >&2; fail "resposta humana válida não deveria gerar WARNING"; }
assert_eq "humano responde sem atribuição: conversation_owner" agent "$(owner_of "$C_SEM")"
assert_eq "posse pertence ao perfil do atendente" "$P_H" "$(q "SELECT owner_user_id FROM public.conversation_ownership WHERE contact_id='$C_SEM';")"
assert_eq "janela de ~30 min (entre 29 e 31)" t "$(q "SELECT held_until BETWEEN now() + interval '29 minutes' AND now() + interval '31 minutes' FROM public.conversation_ownership WHERE contact_id='$C_SEM';")"

# bot / ausência: service key, agent_id = dono da conexão (não nulo), sem auth.uid()
q "BEGIN; $botsess INSERT INTO public.messages (contact_id, whatsapp_connection_id, sender, agent_id, content, status)
   VALUES ('$C_BOT', '$CONN', 'agent', '$P_O', 'resposta do bot', 'sending'); COMMIT;" >/dev/null
assert_eq "mensagem do bot gravada" 1 "$(msgs_of "$C_BOT")"
assert_eq "mensagem do bot (agent_id do dono, sem auth.uid) NÃO registra posse" 0 "$(rows_of "$C_BOT")"

# sender 'contact' (cliente) não pausa
q "BEGIN; $botsess INSERT INTO public.messages (contact_id, whatsapp_connection_id, sender, content)
   VALUES ('$C_CTT', '$CONN', 'contact', 'oi'); COMMIT;" >/dev/null
assert_eq "mensagem do cliente NÃO registra posse" 0 "$(rows_of "$C_CTT")"

# sessão humana, mas a mensagem é assinada por outra pessoa: não registra
human_insert "$C_OUT" "$P_O" >/dev/null
assert_eq "mensagem assinada por OUTRO perfil NÃO registra posse" 0 "$(rows_of "$C_OUT")"

# mensagem de grupo (contact_id nulo): o gatilho nem dispara e a gravação passa
q "BEGIN; $human INSERT INTO public.messages (contact_id, whatsapp_group_id, whatsapp_connection_id, sender, agent_id, content)
   VALUES (NULL, '$GRP', '$CONN', 'agent', '$P_H', 'oi grupo'); COMMIT;" >/dev/null
assert_eq "mensagem de grupo gravada sem posse" 1 "$(q "SELECT count(*) FROM public.messages WHERE whatsapp_group_id='$GRP';")"

# idempotência: duas respostas seguidas, 1 linha, janela renovada
human_insert "$C_IDEM" "$P_H" >/dev/null
q "UPDATE public.conversation_ownership SET held_until = now() + interval '1 minute' WHERE contact_id='$C_IDEM';" >/dev/null
human_insert "$C_IDEM" "$P_H" >/dev/null
assert_eq "respostas seguidas: 1 linha de posse" 1 "$(rows_of "$C_IDEM")"
assert_eq "respostas seguidas: 2 mensagens gravadas" 2 "$(msgs_of "$C_IDEM")"
assert_eq "resposta seguida renova a janela para ~30 min" t "$(q "SELECT held_until > now() + interval '29 minutes' FROM public.conversation_ownership WHERE contact_id='$C_IDEM';")"

# ── FALHA: nunca barra a mensagem ────────────────────────────────────────────
out="$(human_insert "$C_HID" "$P_H")"
assert_contains "contato fora do escopo: vira WARNING" "WARNING:  messages_pausa_bot_quando_humano_responde" "$out"
assert_eq "contato fora do escopo: mensagem gravada" 1 "$(msgs_of "$C_HID")"
assert_eq "contato fora do escopo: sem posse" 0 "$(rows_of "$C_HID")"

q "CREATE OR REPLACE FUNCTION public.hold_conversation(p_contact_id uuid, p_minutes integer DEFAULT 30)
   RETURNS timestamptz LANGUAGE plpgsql AS \$\$ BEGIN RAISE EXCEPTION 'quebrada de proposito'; END \$\$;" >/dev/null
out="$(human_insert "$C_BOOM" "$P_H")"
assert_contains "hold_conversation quebrada: vira WARNING" "quebrada de proposito" "$out"
assert_eq "hold_conversation quebrada: mensagem gravada" 1 "$(msgs_of "$C_BOOM")"
qf "$tmp_dir/hold.sql" >/dev/null

out="$(q "BEGIN; ALTER TABLE public.conversation_ownership RENAME TO conversation_ownership_off;
   $human INSERT INTO public.messages (contact_id, whatsapp_connection_id, sender, agent_id, content)
   VALUES ('$C_NOTAB', '$CONN', 'agent', '$P_H', 'sem tabela de posse');
   RESET ROLE; SELECT 'gravadas=' || count(*) FROM public.messages WHERE contact_id='$C_NOTAB'; ROLLBACK;")"
assert_contains "tabela de posse ausente: vira WARNING" "WARNING:  messages_pausa_bot_quando_humano_responde" "$out"
assert_contains "tabela de posse ausente: mensagem gravada" "gravadas=1" "$out"

# ── PRIVS ────────────────────────────────────────────────────────────────────
for role in anon authenticated public; do
  [[ "$role" == public ]] && sql="SELECT has_function_privilege('public', 'public.messages_pausa_bot_quando_humano_responde()', 'EXECUTE')" \
    || sql="SELECT has_function_privilege('$role', 'public.messages_pausa_bot_quando_humano_responde()', 'EXECUTE')"
  assert_eq "função do gatilho sem EXECUTE para $role" f "$(q "$sql")"
done
assert_eq "função do gatilho é SECURITY DEFINER com search_path fixo" "t|t" \
  "$(q "SELECT (prosecdef)::text || '|' || (proconfig @> ARRAY['search_path=public, pg_temp'])::text FROM pg_proc WHERE proname='messages_pausa_bot_quando_humano_responde';" | sed 's/true/t/g;s/false/f/g')"

# ── APARELHO: resposta digitada no celular (eco fromMe do webhook) ───────────
P_U='10000000-0000-0000-0000-0000000000a3'   # perfil dono da conexão
C_DISP='30000000-0000-0000-0000-000000000010'
C_DISP2='30000000-0000-0000-0000-000000000011'
C_DISP3='30000000-0000-0000-0000-000000000012'
C_DISP4='30000000-0000-0000-0000-000000000013'
q "INSERT INTO public.contacts (id, whatsapp_connection_id) VALUES
     ('$C_DISP','$CONN'),('$C_DISP2','$CONN'),('$C_DISP3','$CONN'),('$C_DISP4','$CONN');" >/dev/null
dev_rpc() { # contato dono minutos -> saida do psql
  q "BEGIN; $botsess SELECT public.hold_conversation_from_device('$1', '$CONN', $2, $3); COMMIT;"
}
dev_rpc "$C_DISP" "'$P_O'" 30 >/dev/null
assert_eq "aparelho: conversation_owner = agent" agent "$(owner_of "$C_DISP")"
assert_eq "aparelho: dono gravado é o da conexão" "$P_O" "$(q "SELECT owner_user_id FROM public.conversation_ownership WHERE contact_id='$C_DISP';")"
assert_eq "aparelho: janela de ~30 min" t "$(q "SELECT held_until BETWEEN now() + interval '29 minutes' AND now() + interval '31 minutes' FROM public.conversation_ownership WHERE contact_id='$C_DISP';")"

dev_rpc "$C_DISP2" null 30 >/dev/null
assert_eq "aparelho: sem dono no evento ainda registra posse" agent "$(owner_of "$C_DISP2")"
assert_eq "aparelho: sem dono no evento, owner_user_id nulo" "" "$(q "SELECT coalesce(owner_user_id::text,'') FROM public.conversation_ownership WHERE contact_id='$C_DISP2';")"
dev_rpc "$C_DISP2" "'$P_O'" 30 >/dev/null
assert_eq "aparelho: dono chega depois e preenche a posse" "$P_O" "$(q "SELECT owner_user_id FROM public.conversation_ownership WHERE contact_id='$C_DISP2';")"

dev_rpc "$C_DISP3" "'$P_O'" 30 >/dev/null
q "UPDATE public.conversation_ownership SET held_until = now() + interval '120 minutes' WHERE contact_id='$C_DISP3';" >/dev/null
dev_rpc "$C_DISP3" null 30 >/dev/null
assert_eq "aparelho: posse mais longa não é encurtada" t "$(q "SELECT held_until > now() + interval '119 minutes' FROM public.conversation_ownership WHERE contact_id='$C_DISP3';")"
assert_eq "aparelho: dono já gravado sobrevive a evento sem dono" "$P_O" "$(q "SELECT owner_user_id FROM public.conversation_ownership WHERE contact_id='$C_DISP3';")"

dev_rpc "$C_DISP4" "'$P_O'" 30 >/dev/null
dev_rpc "$C_DISP4" "'$P_O'" 30 >/dev/null
assert_eq "aparelho: eco repetido mantém 1 linha de posse" 1 "$(rows_of "$C_DISP4")"

out="$(dev_rpc "$C_DISP4" "'$P_O'" 0 || true)"
assert_contains "aparelho: prazo 0 é recusado" "fora de 1..720" "$out"
out="$(dev_rpc "$C_DISP4" "'$P_O'" 721 || true)"
assert_contains "aparelho: prazo acima de 720 é recusado" "fora de 1..720" "$out"
out="$(q "BEGIN; $botsess SELECT public.hold_conversation_from_device(NULL, '$CONN', NULL, 30); COMMIT;" || true)"
assert_contains "aparelho: contato nulo é recusado" "contato e conexao obrigatorios" "$out"

out="$(q "BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims='{\"role\":\"authenticated\"}';
   SET LOCAL request.jwt.claim.sub='$U_H'; SELECT public.hold_conversation_from_device('$C_DISP4', '$CONN', NULL, 30); COMMIT;" || true)"
assert_contains "aparelho: authenticated NÃO executa a RPC" "permission denied" "$out"
assert_eq "aparelho: RPC é SECURITY DEFINER com search_path fixo" "t|t" \
  "$(q "SELECT (prosecdef)::text || '|' || (proconfig @> ARRAY['search_path=public, pg_temp'])::text FROM pg_proc WHERE proname='hold_conversation_from_device';" | sed 's/true/t/g;s/false/f/g')"
for role in anon authenticated; do
  assert_eq "aparelho: RPC sem EXECUTE para $role" f \
    "$(q "SELECT has_function_privilege('$role', 'public.hold_conversation_from_device(uuid, uuid, uuid, integer)', 'EXECUTE')")"
done
assert_eq "aparelho: RPC com EXECUTE para service_role" t \
  "$(q "SELECT has_function_privilege('service_role', 'public.hold_conversation_from_device(uuid, uuid, uuid, integer)', 'EXECUTE')")"

# ── REAPLICA ─────────────────────────────────────────────────────────────────
qf "$migration" >/dev/null
qf "$migration_device" >/dev/null
assert_eq "reaplicar as migrations mantém 1 RPC de posse pelo aparelho" 1 \
  "$(q "SELECT count(*) FROM pg_proc WHERE proname='hold_conversation_from_device';")"
assert_eq "reaplicar a migration mantém 1 gatilho" 1 "$(q "SELECT count(*) FROM pg_trigger WHERE tgname='trg_messages_pausa_bot_humano' AND NOT tgisinternal;")"

printf '\n%d verificações OK\n' "$passed"
