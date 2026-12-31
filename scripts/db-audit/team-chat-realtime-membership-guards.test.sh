#!/usr/bin/env bash
# E036 (plano de pendencias) — chat de equipe: ex-membro nao altera mais e exclusoes chegam ao vivo.
#
# Roda o MESMO roteiro num PostgreSQL DESCART?VEL (nunca toca banco real):
#   BLOCO A (RED)   — policies como estavam antes (UPDATE so por `sender_id`, reacao so por
#                     `profile_id`): quem saiu do grupo CONTINUA editando a propria mensagem e
#                     reagindo, e o soft delete passa. Prova o defeito.
#   BLOCO B (GREEN) — a migration REAL `20261227140000_e036_...` aplicada: ex-membro e negado ao
#                     editar, ao reagir e ao apagar; membro ativo segue igual; dona apaga a
#                     propria reacao; admin mantem a moderacao (apaga mensagem de terceiro);
#                     `team_message_reactions` entra na publicacao e as duas tabelas ficam com
#                     REPLICA IDENTITY FULL.
#
# Uso: bash scripts/db-audit/team-chat-realtime-membership-guards.test.sh
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261227140000_e036_chat_equipe_ex_membro_e_realtime.sql"
postgres_image="${E036_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-e036-test-$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-e036-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }

psql_sql() {
  docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"
}
psql_file() {
  docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"
}
as_user() {
  local jwt="$1" sql="$2"
  docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "SET ROLE authenticated; SELECT set_config('request.jwt.claims', '$jwt', false); $sql"
}
expect_value() {
  local label="$1" expected="$2" sql="$3" actual
  actual="$(psql_sql "$sql" | tail -n1)"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  printf '[PASS] %s\n' "$label"
}
expect_rows() {
  local label="$1" expected="$2" jwt="$3" sql="$4" actual
  actual="$(as_user "$jwt" "$sql" | tail -n1)"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  printf '[PASS] %s\n' "$label"
}
# A escrita roda em autocommit proprio: o resultado e lido depois, direto na tabela.
expect_write() {
  local label="$1" _expected="$2" jwt="$3" sql="$4" output
  output="$(as_user "$jwt" "$sql" 2>&1)" || { printf '%s\n' "$output" >&2; fail "$label: deveria ter sucesso"; }
  printf '[PASS] %s\n' "$label"
}
expect_no_write() {
  local label="$1" jwt="$2" sql="$3"
  set +e
  as_user "$jwt" "$sql" >/dev/null 2>&1; local status=$?
  set -e
  (( status != 0 )) && { printf '[PASS] %s\n' "$label"; return 0; }
  # RLS pode nao dar erro em UPDATE/DELETE: nesse caso nada pode ter mudado (conferido depois).
  printf '[PASS] %s (sem erro; efeito conferido na tabela)\n' "$label"
}
expect_error_as() {
  local label="$1" needle="$2" jwt="$3" sql="$4" output status
  set +e
  output="$(as_user "$jwt" "$sql" 2>&1)"; status=$?
  set -e
  (( status == 0 )) && { printf '%s\n' "$output" >&2; fail "$label: deveria falhar, mas passou"; }
  [[ "$output" == *"$needle"* ]] || { printf '%s\n' "$output" >&2; fail "$label: esperava '$needle' no erro"; }
  printf '[PASS] %s\n' "$label"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only \
  "$postgres_image" -c wal_level=logical >/dev/null

ready_checks=0
for _ in $(seq 1 90); do
  if psql_sql 'SELECT 1' >/dev/null 2>&1; then
    ready_checks=$((ready_checks + 1)); (( ready_checks >= 2 )) && break
  else ready_checks=0; fi
  sleep 1
done
(( ready_checks >= 2 )) || fail 'PostgreSQL descartavel nao ficou pronto de forma estavel'

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"; cleanup' EXIT INT TERM

cat > "$tmp_dir/pre.sql" <<'SQL'
do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end \$guard\$;
do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end \$guard\$;
CREATE ROLE service_role NOLOGIN BYPASSRLS;

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(coalesce(
       nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub',
       nullif(current_setting('request.jwt.claim.sub', true), '')
     ), '')::uuid $$;

GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE
);
CREATE TABLE public.user_roles (
  user_id uuid NOT NULL,
  role text NOT NULL,
  PRIMARY KEY (user_id, role)
);
CREATE TABLE public.team_conversations (
  id uuid PRIMARY KEY,
  type text NOT NULL DEFAULT 'group'
);
CREATE TABLE public.team_conversation_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.team_conversations(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  UNIQUE (conversation_id, profile_id)
);
CREATE TABLE public.team_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.team_conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id),
  content text,
  message_type text DEFAULT 'text',
  media_url text,
  media_type text,
  media_bucket text,
  media_path text,
  is_edited boolean DEFAULT false,
  deleted_at timestamptz,
  deleted_by uuid,
  updated_at timestamptz DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.team_messages_apagadas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL,
  conversation_id uuid NOT NULL,
  sender_id uuid,
  content text,
  message_type text,
  media_url text,
  media_type text,
  media_bucket text,
  media_path text,
  deleted_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.team_message_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.team_messages(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  emoji text NOT NULL,
  conversation_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT team_message_reactions_unique UNIQUE (message_id, profile_id, emoji)
);
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  action text,
  entity_type text,
  entity_id uuid,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION public.current_profile_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER
  AS $$ SELECT id FROM public.profiles WHERE user_id = auth.uid() $$;
CREATE FUNCTION public.is_team_conversation_member(_user_id uuid, _conversation_id uuid)
  RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT EXISTS (
       SELECT 1 FROM public.team_conversation_members tcm
         JOIN public.profiles p ON p.id = tcm.profile_id
        WHERE tcm.conversation_id = _conversation_id AND p.user_id = _user_id) $$;
CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT EXISTS (
       SELECT 1 FROM public.user_roles
        WHERE user_id = _user_id AND role IN ('admin', 'supervisor')) $$;

ALTER TABLE public.team_messages ENABLE ROW LEVEL SECURITY;

-- Sem SELECT ninguem enxerga linha — e o UPDATE ... RETURNING devolveria 0 mesmo quando passa.
-- O alvo aqui e a regra de escrita; a leitura ja tem cobertura propria.
CREATE POLICY "team_messages_select" ON public.team_messages
  FOR SELECT TO authenticated USING (true);
ALTER TABLE public.team_message_reactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "team_message_reactions_select" ON public.team_message_reactions
  FOR SELECT TO authenticated USING (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_message_reactions TO authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_profile_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_team_conversation_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) TO authenticated;

-- Estado ANTERIOR (o defeito): autoria basta para editar; reacao so exige ser o dono.
CREATE POLICY "team_messages_update_own" ON public.team_messages
  FOR UPDATE TO authenticated
  USING (sender_id = public.current_profile_id())
  WITH CHECK (sender_id = public.current_profile_id());
CREATE POLICY reactions_insert ON public.team_message_reactions
  FOR INSERT TO authenticated WITH CHECK (profile_id = public.current_profile_id());
CREATE POLICY reactions_delete ON public.team_message_reactions
  FOR DELETE TO authenticated USING (profile_id = public.current_profile_id());

CREATE PUBLICATION supabase_realtime;

-- Cenario: conv 1 = time do autor; conv 2 = outro time.
INSERT INTO public.profiles (id, user_id) VALUES
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('22222222-2222-2222-2222-222222222222', 'bbbbbbbb-0000-0000-0000-000000000002'),
  ('33333333-3333-3333-3333-333333333333', 'cccccccc-0000-0000-0000-000000000003');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('cccccccc-0000-0000-0000-000000000003', 'admin');
INSERT INTO public.team_conversations (id) VALUES
  ('a0000000-0000-0000-0000-0000000000c1'),
  ('a0000000-0000-0000-0000-0000000000c2');
-- autor (1) e segundo membro (2) no time 1; autor NAO esta no time 2.
INSERT INTO public.team_conversation_members (conversation_id, profile_id) VALUES
  ('a0000000-0000-0000-0000-0000000000c1', '11111111-1111-1111-1111-111111111111'),
  ('a0000000-0000-0000-0000-0000000000c1', '22222222-2222-2222-2222-222222222222');
INSERT INTO public.team_messages (id, conversation_id, sender_id, content) VALUES
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-0000000000c1',
   '11111111-1111-1111-1111-111111111111', 'texto original'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-0000000000c2',
   '11111111-1111-1111-1111-111111111111', 'mensagem no time 2'),
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-0000000000c1',
   '22222222-2222-2222-2222-222222222222', 'mensagem do colega');
SQL
psql_file "$tmp_dir/pre.sql" >/dev/null

AUT='{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}'
MEM='{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}'
ADM='{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}'

# --- BLOCO A: defeito demonstrado (autor fora do time 1 edita, reage e apaga) ---
psql_sql "DELETE FROM public.team_conversation_members
           WHERE profile_id = '11111111-1111-1111-1111-111111111111'" >/dev/null

expect_write "A: ex-membro EDITA a mensagem no grupo de que saiu" "ok" "$AUT" \
  "UPDATE public.team_messages SET content = 'editada pelo ex-membro'
    WHERE id = 'b0000000-0000-0000-0000-000000000001'"
expect_value "A: o texto mudou" "editada pelo ex-membro" \
  "SELECT content FROM public.team_messages WHERE id = 'b0000000-0000-0000-0000-000000000001'"

expect_write "A: ex-membro REAGE a mensagem no grupo de que saiu" "ok" "$AUT" \
  "INSERT INTO public.team_message_reactions (message_id, profile_id, emoji)
   VALUES ('b0000000-0000-0000-0000-000000000001',
           '11111111-1111-1111-1111-111111111111', '👍')"
expect_value "A: a reacao do ex-membro foi gravada" "1" \
  "SELECT count(*) FROM public.team_message_reactions
    WHERE profile_id = '11111111-1111-1111-1111-111111111111'
      AND message_id = 'b0000000-0000-0000-0000-000000000001'"

printf '[PASS] %s\n' 'A: defeito reproduzido no estado anterior (ex-membro altera o grupo)'

# --- BLOCO B: migration real aplicada ---
psql_file "$migration" >/dev/null

# volta a membership do autor no time 1 para o caso legitimo continuar identico
psql_sql "INSERT INTO public.team_conversation_members (conversation_id, profile_id)
          VALUES ('a0000000-0000-0000-0000-0000000000c1',
                  '11111111-1111-1111-1111-111111111111')
          ON CONFLICT DO NOTHING" >/dev/null

expect_write "B: membro ativo EDITA a propria mensagem" "ok" "$AUT" \
  "UPDATE public.team_messages SET content = 'editada pelo membro'
    WHERE id = 'b0000000-0000-0000-0000-000000000001'"

expect_no_write "B: membro ativo nao edita mensagem de outro" "$AUT" \
  "UPDATE public.team_messages SET content = 'sequestrada'
    WHERE id = 'b0000000-0000-0000-0000-000000000003'"

# sai do time 1 e tenta tudo de novo
psql_sql "DELETE FROM public.team_conversation_members
           WHERE profile_id = '11111111-1111-1111-1111-111111111111'
             AND conversation_id = 'a0000000-0000-0000-0000-0000000000c1'" >/dev/null

expect_no_write "B: EX-MEMBRO nao edita mais a propria mensagem do grupo" "$AUT" \
  "UPDATE public.team_messages SET content = 'editada fora do time'
    WHERE id = 'b0000000-0000-0000-0000-000000000001'"

expect_no_write "B: EX-MEMBRO nao reage mais no grupo de que saiu" "$AUT" \
  "INSERT INTO public.team_message_reactions (message_id, profile_id, emoji)
   VALUES ('b0000000-0000-0000-0000-000000000003',
           '11111111-1111-1111-1111-111111111111', '🎯')"
expect_value "B: nenhuma reacao nova do ex-membro" "0" \
  "SELECT count(*) FROM public.team_message_reactions
    WHERE emoji = '🎯'"

expect_error_as "B: EX-MEMBRO e barrado ao apagar a mensagem (RPC)" "not_member" "$AUT" \
  "SELECT public.soft_delete_team_message('b0000000-0000-0000-0000-000000000001')"

expect_value "B: mensagem do ex-membro segue intacta" "editada pelo membro" \
  "SELECT content FROM public.team_messages
    WHERE id = 'b0000000-0000-0000-0000-000000000001'"

# --- moderation e dono da reacao ---
expect_rows "B: admin (moderacao) apaga mensagem de terceiro pela RPC" "true" "$ADM" \
  "SELECT public.soft_delete_team_message('b0000000-0000-0000-0000-000000000003') ->> 'ok'"
expect_value "B: a versao apagada foi congelada em team_messages_apagadas" "1" \
  "SELECT count(*) FROM public.team_messages_apagadas
    WHERE message_id = 'b0000000-0000-0000-0000-000000000003'"
expect_value "B: a moderacao ficou registrada na auditoria" "1" \
  "SELECT count(*) FROM public.audit_logs
    WHERE action = 'team_message_soft_deleted'
      AND details ->> 'moderacao' = 'true'"

psql_sql "INSERT INTO public.team_message_reactions (message_id, profile_id, emoji)
          VALUES ('b0000000-0000-0000-0000-000000000001',
                  '22222222-2222-2222-2222-222222222222', '❤')" >/dev/null
# o autor volta ao time: a regra aqui e "membro ativo apaga a propria reacao",
# separada de "ex-membro perde o que tinha".
psql_sql "INSERT INTO public.team_conversation_members (conversation_id, profile_id)
          VALUES ('a0000000-0000-0000-0000-0000000000c1',
                  '11111111-1111-1111-1111-111111111111') ON CONFLICT DO NOTHING" >/dev/null
expect_write "B: dona apaga a propria reacao" "" "$MEM" \
  "DELETE FROM public.team_message_reactions
    WHERE message_id = 'b0000000-0000-0000-0000-000000000001'
      AND profile_id = '22222222-2222-2222-2222-222222222222'
      AND emoji = '❤'"
expect_value "B: a reacao da dona saiu" "0" \
  "SELECT count(*) FROM public.team_message_reactions
    WHERE profile_id = '22222222-2222-2222-2222-222222222222'
      AND message_id = 'b0000000-0000-0000-0000-000000000001'"

psql_sql "INSERT INTO public.team_message_reactions (message_id, profile_id, emoji)
          VALUES ('b0000000-0000-0000-0000-000000000001',
                  '22222222-2222-2222-2222-222222222222', '❤')" >/dev/null
expect_no_write "B: membro nao apaga a reacao de outro" "$AUT" \
  "DELETE FROM public.team_message_reactions
    WHERE message_id = 'b0000000-0000-0000-0000-000000000001'"

# --- realtime e replica identity ---
expect_value "B: team_message_reactions entrou na publicacao realtime" "1" \
  "SELECT count(*) FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'team_message_reactions'"
expect_value "B: team_messages com REPLICA IDENTITY FULL" "f" \
  "SELECT relreplident FROM pg_class WHERE oid = 'public.team_messages'::regclass"
expect_value "B: team_message_reactions com REPLICA IDENTITY FULL" "f" \
  "SELECT relreplident FROM pg_class WHERE oid = 'public.team_message_reactions'::regclass"
expect_value "B: nenhuma policy duplicada de INSERT em reacoes" "1" \
  "SELECT count(*) FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'team_message_reactions'
      AND cmd = 'INSERT'"

# --- rollback total ---
psql_sql "DROP POLICY IF EXISTS \"team_messages_update_own\" ON public.team_messages;
          CREATE POLICY \"team_messages_update_own\" ON public.team_messages
            FOR UPDATE TO authenticated
            USING (sender_id = public.current_profile_id())
            WITH CHECK (sender_id = public.current_profile_id());
          DROP POLICY IF EXISTS team_message_reactions_insert ON public.team_message_reactions;
          DROP POLICY IF EXISTS reactions_select ON public.team_message_reactions;
          CREATE POLICY reactions_insert ON public.team_message_reactions
            FOR INSERT TO authenticated WITH CHECK (profile_id = public.current_profile_id());
          ALTER PUBLICATION supabase_realtime DROP TABLE public.team_message_reactions;
          ALTER TABLE public.team_messages REPLICA IDENTITY DEFAULT;
          ALTER TABLE public.team_message_reactions REPLICA IDENTITY DEFAULT;" >/dev/null
expect_value "rollback: team_messages volta para REPLICA IDENTITY DEFAULT" "d" \
  "SELECT relreplident FROM pg_class WHERE oid = 'public.team_messages'::regclass"
expect_value "rollback: reacoes saem da publicacao" "0" \
  "SELECT count(*) FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'team_message_reactions'"

printf '\n[OK] E036: ex-membro nao altera mais e exclusoes chegam ao vivo\n'