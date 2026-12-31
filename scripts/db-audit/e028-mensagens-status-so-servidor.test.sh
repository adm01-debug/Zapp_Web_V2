#!/usr/bin/env bash
# E028 — integridade das mensagens: status so pelo servidor e reenvio so das proprias falhas.
#
# Causa raiz: `authenticated` tinha GRANT INSERT e GRANT UPDATE de TABELA em
# public.messages (medido no banco oficial: schema-manifest.json). O envio real passa pela
# RPC public.enqueue_outbound_message (escreve status='sending' e agent_id no servidor), mas
# com o grant de tabela qualquer atendente logado INSERIA mensagem direto pelo PostgREST com
# status de entrega inventado, ou trocava o status de mensagem que ele enxerga para
# 'delivered'. Nada na RLS barrava: as policies sao por CONTATO, nao por coluna.
#
# Schema: harness com as tabelas/funcoes de PERMISSAO e de MENSAGEM reais (subconjunto das
# colunas), as policies de 20261009061939 (INSERT/UPDATE) e a RPC enqueue_outbound_message
# desta versao (20261010211000) aplicadas como arquivo real onde possivel. Prova de papel
# real: tudo roda sob SET ROLE (authenticated / service_role) com claims sinteticas.
#
#  A. ANTES da migration (o defeito): INSERT direto com status forjado passa; UPDATE de
#     status de mensagem do contato passa; desfazer soft delete passa.
#  B. Migracao aplicada 2x (idempotente):
#     1. INSERT direto por authenticated -> recusado (42501 permission denied)
#     2. UPDATE de status -> recusado (42501 status/coluna sem privilegio)
#     3. UPDATE de sender/external_id/agent_id/content -> recusado
#     4. UPDATE de is_read -> permitido (marcar lida continua)
#     5. UPDATE de is_deleted + tombstone exato -> permitido (apagar continua)
#     6. desfazer soft delete -> recusado (message_undelete_forbidden)
#     7. is_deleted com content diferente do tombstone -> recusado
#     8. envio pela RPC enqueue_outbound_message funciona e nasce status='sending'
#     9. RPC recusa contato invisivel (42501) e nao cria linha
#    10. DELETE: atendente comum recusado (nada apagado); admin apaga a mensagem de teste do
#        monitor e NAO apaga mensagem real; nada apagado na tabela inteira
#    11. service_role continua escrevendo status/external_id (Edge)
#    12. ACL: authenticated sem INSERT/UPDATE de tabela, com UPDATE so de is_read/is_deleted;
#        grant de coluna nao vaza para content/status
#  C. Rollback do cabecalho devolve o comportamento anterior (INSERT direto volta a passar).
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261223160000_x361_mensagens_status_so_servidor.sql"
policy_src="$repo_root/supabase/migrations/20261009061939_messages_insert_update_sender_origin.sql"
postgres_image="${E028_MESSAGES_TEST_POSTGRES_IMAGE:-${POSTGRES_TEST_IMAGE:-postgres:17-alpine}}"
container_name="zapp-v2-e028-messages-test-$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-e028-messages-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; [[ -n "${2:-}" ]] && printf '%s\n' "$2" >&2; exit 1; }

psql_sql() { docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"; }
psql_file() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"; }

expect_error() {
  local label="$1" needle="$2" sql="$3" output status
  set +e
  output="$(docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c '\set VERBOSITY verbose' -c "$sql" 2>&1)"; status=$?
  set -e
  (( status == 0 )) && { printf '%s\n' "$output" >&2; fail "$label: deveria falhar, mas passou"; }
  [[ "$output" == *"$needle"* ]] || { printf '%s\n' "$output" >&2; fail "$label: esperava '$needle' no erro"; }
  printf '[PASS] %s\n' "$label"
}
expect_value() {
  local label="$1" expected="$2" sql="$3" actual
  actual="$(psql_sql "$sql" | tail -n1)"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  printf '[PASS] %s\n' "$label"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
for f in "$migration" "$policy_src"; do
  [[ -f "$f" ]] || fail "arquivo real ausente: $f"
done
grep -q '^-- ROLLBACK (SQL executavel' "$migration" || fail 'cabecalho de rollback ausente na migration nova'

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null

ready_checks=0
for _ in $(seq 1 90); do
  if psql_sql 'SELECT 1' >/dev/null 2>&1; then
    ready_checks=$((ready_checks + 1)); (( ready_checks >= 2 )) && break
  else ready_checks=0; fi
  sleep 1
done
(( ready_checks >= 2 )) || fail 'PostgreSQL descartavel nao ficou pronto'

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
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE
  AS $$ SELECT coalesce(
       nullif(current_setting('request.jwt.claim.role', true), ''),
       nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
     )::text $$;

-- Permissao, igual a producao.
CREATE TABLE public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, description text, category text
);
CREATE TABLE public.role_permissions (
  role text NOT NULL, permission_id uuid NOT NULL REFERENCES public.permissions(id),
  PRIMARY KEY (role, permission_id)
);
CREATE TABLE public.user_roles (
  user_id uuid NOT NULL, role text NOT NULL, PRIMARY KEY (user_id, role)
);
CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid)
  RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT EXISTS (
       SELECT 1 FROM public.user_roles
       WHERE user_id = _user_id AND role IN ('admin', 'supervisor')) $$;

CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid NOT NULL UNIQUE, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.whatsapp_connections (
  id uuid PRIMARY KEY, status text NOT NULL, instance_id text, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.contacts (
  id uuid PRIMARY KEY,
  whatsapp_connection_id uuid REFERENCES public.whatsapp_connections(id),
  assigned_to uuid
);
CREATE TABLE public._visibilidade (user_id uuid NOT NULL, contact_id uuid NOT NULL, PRIMARY KEY (user_id, contact_id));
CREATE FUNCTION public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)
  RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT EXISTS (
       SELECT 1 FROM public._visibilidade v
       WHERE v.contact_id = _contact_id AND v.user_id = _user_id) $$;

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid REFERENCES public.contacts(id),
  client_message_id uuid,
  whatsapp_connection_id uuid,
  agent_id uuid,
  sender text NOT NULL CHECK (sender IN ('agent', 'contact')),
  content text NOT NULL,
  message_type text NOT NULL DEFAULT 'text',
  media_url text,
  caption text,
  reply_to_id uuid,
  is_read boolean DEFAULT false,
  is_deleted boolean DEFAULT false,
  is_edited boolean NOT NULL DEFAULT false,
  external_id text,
  status text,
  status_updated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_messages_contact_client_message_id
  ON public.messages(contact_id, client_message_id) WHERE client_message_id IS NOT NULL;

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
  LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER update_messages_updated_at BEFORE UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Grants de PRODUCAO antes da E028: tabela inteira para authenticated.
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY messages_select_policy ON public.messages FOR SELECT TO authenticated
  USING (public.is_contact_visible_to_user(contact_id, auth.uid()));
CREATE POLICY messages_update_policy ON public.messages FOR UPDATE TO authenticated
  USING (public.is_contact_visible_to_user(contact_id, auth.uid()));
CREATE POLICY messages_insert_policy ON public.messages FOR INSERT TO authenticated
  WITH CHECK (public.is_contact_visible_to_user(contact_id, auth.uid()));

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO service_role;
GRANT SELECT ON public.contacts, public.whatsapp_connections, public.profiles TO authenticated;
GRANT SELECT ON public.contacts, public.whatsapp_connections, public.profiles TO service_role;
SQL

cat > "$tmp_dir/rpc.sql" <<'SQL'
-- RPC real desta versao (20261010211000) com as guardas de media simplificadas: a E028 nao
-- mexe na RPC, so no grant da tabela; aqui basta a prova de que o envio continua funcionando.
CREATE OR REPLACE FUNCTION public.enqueue_outbound_message(
  p_contact_id uuid,
  p_client_message_id uuid,
  p_content text,
  p_message_type text DEFAULT 'text',
  p_media_url text DEFAULT NULL,
  p_reply_to_id uuid DEFAULT NULL,
  p_whatsapp_connection_id uuid DEFAULT NULL,
  p_caption text DEFAULT NULL
) RETURNS public.messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_profile_id uuid;
  v_connection_id uuid;
  v_message public.messages%ROWTYPE;
  v_message_type text := COALESCE(NULLIF(p_message_type, ''), 'text');
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501';
  END IF;
  IF p_contact_id IS NULL OR p_client_message_id IS NULL OR p_content IS NULL
     OR length(p_content) > 65536 THEN
    RAISE EXCEPTION 'invalid_outbound_message' USING ERRCODE = '22023';
  END IF;
  SELECT contact.whatsapp_connection_id INTO v_connection_id
  FROM public.contacts AS contact WHERE contact.id = p_contact_id FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'message_contact_not_authorized' USING ERRCODE = '42501';
  END IF;
  SELECT profile.id INTO v_profile_id
  FROM public.profiles AS profile
  WHERE profile.user_id = auth.uid() AND profile.is_active = true LIMIT 1 FOR SHARE;
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'active_profile_not_found' USING ERRCODE = '42501';
  END IF;
  IF public.is_contact_visible_to_user(p_contact_id, auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'message_contact_not_authorized' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.messages (
    contact_id, client_message_id, whatsapp_connection_id, agent_id,
    sender, content, message_type, media_url, reply_to_id,
    is_read, status, external_id, status_updated_at
  ) VALUES (
    p_contact_id, p_client_message_id, v_connection_id, v_profile_id,
    'agent', p_content, v_message_type, p_media_url, p_reply_to_id,
    true, 'sending', NULL, statement_timestamp()
  )
  ON CONFLICT (contact_id, client_message_id)
    WHERE client_message_id IS NOT NULL
  DO NOTHING RETURNING * INTO v_message;

  IF v_message.id IS NULL THEN
    SELECT * INTO v_message FROM public.messages AS message
    WHERE message.contact_id = p_contact_id AND message.client_message_id = p_client_message_id;
    IF v_message.id IS NULL OR v_message.agent_id IS DISTINCT FROM v_profile_id THEN
      RAISE EXCEPTION 'client_message_id_reused_with_different_payload' USING ERRCODE = '23505';
    END IF;
  END IF;
  RETURN v_message;
END;
$function$;

REVOKE ALL ON FUNCTION public.enqueue_outbound_message(
  uuid, uuid, text, text, text, uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enqueue_outbound_message(
  uuid, uuid, text, text, text, uuid, uuid, text) TO authenticated;
SQL

cat > "$tmp_dir/seed.sql" <<'SQL'
DELETE FROM public.messages;
DELETE FROM public._visibilidade;
DELETE FROM public.contacts;
DELETE FROM public.whatsapp_connections;
DELETE FROM public.profiles;
DELETE FROM public.user_roles;

INSERT INTO public.user_roles (user_id, role) VALUES
  ('11111111-1111-1111-1111-111111111111', 'agent'),
  ('33333333-3333-3333-3333-333333333333', 'admin');

INSERT INTO public.profiles (id, user_id, is_active) VALUES
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', true),
  ('b0000000-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', true);

INSERT INTO public.whatsapp_connections (id, status, instance_id) VALUES
  ('e0000000-0000-0000-0000-000000000001', 'connected', 'inst-1');

INSERT INTO public.contacts (id, whatsapp_connection_id, assigned_to) VALUES
  ('c0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001',
   'a0000000-0000-0000-0000-000000000001'),
  ('c0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001',
   'a0000000-0000-0000-0000-000000000001');

-- ALICE (atendente) ve o c1; ADMIN e admin; ninguem ve o c2 pelo vinculo.
INSERT INTO public._visibilidade (user_id, contact_id) VALUES
  ('11111111-1111-1111-1111-111111111111', 'c0000000-0000-0000-0000-000000000001'),
  ('33333333-3333-3333-3333-333333333333', 'c0000000-0000-0000-0000-000000000001');

INSERT INTO public.messages
  (id, contact_id, agent_id, sender, content, message_type, external_id, is_deleted, is_read, status) VALUES
  ('10000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', NULL,
   'contact', 'oi, preciso de ajuda', 'text', 'wamid-rec', false, false, NULL),
  ('10000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001',
   'b0000000-0000-0000-0000-000000000001', 'agent', 'ja volto', 'text', 'wamid-sent', false, false, 'sent'),
  ('10000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', NULL,
   'contact', 'apagada com conteudo preservado', 'text', 'wamid-del', true, false, NULL),
  ('10000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000001',
   'b0000000-0000-0000-0000-000000000001', 'agent', '[TESTE MONITOR] 20/12/2026 10:00', 'text', NULL, false, false, NULL),
  ('10000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000002',
   'b0000000-0000-0000-0000-000000000001', 'agent', 'de outro contato', 'text', 'wamid-hidden', false, false, 'sent');
SQL

psql_file "$tmp_dir/pre.sql"
psql_file "$tmp_dir/rpc.sql"
psql_file "$tmp_dir/seed.sql"

ALICE='{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}'
ADMIN='{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}'
as_alice() { printf "SET ROLE authenticated; SELECT set_config('request.jwt.claims','%s',false); %s;" "$ALICE" "$1"; }
as_admin() { printf "SET ROLE authenticated; SELECT set_config('request.jwt.claims','%s',false); %s;" "$ADMIN" "$1"; }

M_RECV='10000000-0000-0000-0000-000000000001'
M_SENT='10000000-0000-0000-0000-000000000002'
M_DELETED='10000000-0000-0000-0000-000000000003'
M_TEST='10000000-0000-0000-0000-000000000004'
M_HIDDEN='10000000-0000-0000-0000-000000000005'

echo '-- BLOCO A: ANTES da migration (o defeito) ------------------------------------------'

expect_value 'A1 authenticated INSERE mensagem direto na tabela com status forjado (defeito)' '1' \
  "$(as_alice "INSERT INTO public.messages (contact_id, sender, content, status, external_id, agent_id) VALUES ('c0000000-0000-0000-0000-000000000001','agent','forjada','delivered','wamid-forjada','a0000000-0000-0000-0000-000000000001'); SELECT count(*) FROM public.messages WHERE content = 'forjada'")"
expect_value 'A2 authenticated troca o status de mensagem ja enviada (defeito)' 'delivered' \
  "$(as_alice "UPDATE public.messages SET status = 'delivered' WHERE id = '$M_SENT'; SELECT status FROM public.messages WHERE id = '$M_SENT'")"
expect_value 'A3 authenticated desfaz soft delete (defeito)' 'f' \
  "$(as_alice "UPDATE public.messages SET is_deleted = false WHERE id = '$M_DELETED'; SELECT is_deleted FROM public.messages WHERE id = '$M_DELETED'")"

echo
echo '-- Aplicando a migration (2x, idempotente) ------------------------------------------'
psql_file "$migration"
psql_file "$migration"
psql_file "$tmp_dir/seed.sql"

echo
echo '-- BLOCO B: DEPOIS da migration -----------------------------------------------------'

expect_error 'B1 INSERT direto por authenticated e recusado (permission denied)' \
  'permission denied for table messages' \
  "$(as_alice "INSERT INTO public.messages (contact_id, sender, content, status) VALUES ('c0000000-0000-0000-0000-000000000001','agent','forjada','delivered')")"
expect_error 'B2a UPDATE de status e recusado (coluna sem privilegio)' \
  'permission denied for table messages' \
  "$(as_alice "UPDATE public.messages SET status = 'delivered' WHERE id = '$M_SENT'")"
expect_error 'B2b nem o status junto com is_read passa (UPDATE misto)' \
  'permission denied for table messages' \
  "$(as_alice "UPDATE public.messages SET status = 'read', is_read = true WHERE id = '$M_SENT'")"
expect_error 'B3 UPDATE de sender e recusado' 'permission denied for table messages' \
  "$(as_alice "UPDATE public.messages SET sender = 'agent' WHERE id = '$M_RECV'")"
expect_error 'B4 UPDATE de external_id e recusado' 'permission denied for table messages' \
  "$(as_alice "UPDATE public.messages SET external_id = 'wamid-fake' WHERE id = '$M_SENT'")"
expect_error 'B5 UPDATE de agent_id e recusado' 'permission denied for table messages' \
  "$(as_alice "UPDATE public.messages SET agent_id = 'a0000000-0000-0000-0000-000000000001' WHERE id = '$M_SENT'")"
expect_error 'B6 UPDATE de content e recusado' 'permission denied for table messages' \
  "$(as_alice "UPDATE public.messages SET content = 'HACKEADO' WHERE id = '$M_RECV'")"

expect_value 'B7 marcar como lida continua funcionando (is_read)' 't' \
  "$(as_alice "UPDATE public.messages SET is_read = true WHERE id = '$M_RECV'; SELECT is_read FROM public.messages WHERE id = '$M_RECV'")"
expect_value 'B8 desmarcar como lida continua funcionando (is_read = false)' 'f' \
  "$(as_alice "UPDATE public.messages SET is_read = false WHERE id = '$M_RECV'; SELECT is_read FROM public.messages WHERE id = '$M_RECV'")"
expect_value 'B9 apagar mensagem continua funcionando (is_deleted, tombstone aplicado pelo servidor)' 't' \
  "$(as_alice "UPDATE public.messages SET is_deleted = true WHERE id = '$M_RECV'; SELECT is_deleted AND content = '[Mensagem apagada]' FROM public.messages WHERE id = '$M_RECV'")"
expect_error 'B10 desfazer soft delete e recusado (message_undelete_forbidden)' \
  'message_undelete_forbidden' \
  "$(as_alice "UPDATE public.messages SET is_deleted = false WHERE id = '$M_DELETED'")"
expect_error 'B11 trocar is_deleted junto com content e recusado (content sem privilegio)' \
  'permission denied for table messages' \
  "$(as_alice "UPDATE public.messages SET is_deleted = true, content = 'texto vivo' WHERE id = '$M_HIDDEN'")"
expect_value 'B12 envio pela RPC enqueue_outbound_message funciona e nasce sending' 'sending|agent' \
  "$(as_alice "SELECT status || '|' || sender FROM public.enqueue_outbound_message('c0000000-0000-0000-0000-000000000001'::uuid, 'dddddddd-0000-0000-0000-000000000001'::uuid, 'enviado pela rpc')")"
expect_value 'B13 o envio pela RPC grava agent_id do proprio atendente' 'a0000000-0000-0000-0000-000000000001' \
  "SELECT agent_id FROM public.messages WHERE client_message_id = 'dddddddd-0000-0000-0000-000000000001'"
expect_error 'B14 a RPC recusa contato invisivel (42501) e nao cria linha' \
  'message_contact_not_authorized' \
  "$(as_alice "SELECT public.enqueue_outbound_message('c0000000-0000-0000-0000-000000000002'::uuid, 'dddddddd-0000-0000-0000-000000000002'::uuid, 'nao pode')")"
expect_value 'B15 a recusa da RPC nao deixou residuo' '0' \
  "SELECT count(*) FROM public.messages WHERE client_message_id = 'dddddddd-0000-0000-0000-000000000002'"

expect_value 'B16 atendente comum NAO apaga mensagem (RLS sem policy de DELETE)' '10000000-0000-0000-0000-000000000004' \
  "$(as_alice "DELETE FROM public.messages WHERE id = '$M_TEST'; SELECT id FROM public.messages WHERE id = '$M_TEST'")"
expect_value 'B17 admin apaga a mensagem de teste do monitor' '0' \
  "$(as_admin "DELETE FROM public.messages WHERE id = '$M_TEST'; SELECT count(*) FROM public.messages WHERE id = '$M_TEST'")"
expect_value 'B18 admin NAO apaga mensagem real pela policy de teste' '10000000-0000-0000-0000-000000000002' \
  "$(as_admin "DELETE FROM public.messages WHERE id = '$M_SENT'; SELECT id FROM public.messages WHERE id = '$M_SENT'")"
expect_value 'B19 nada apagado em massa (as 5 mensagens do seed, uma delas enviada pela RPC, menos a de teste)' '5' \
  "SELECT count(*) FROM public.messages"

expect_value 'B20 service_role continua escrevendo status/external_id (Edge)' 'delivered|wamid-edge' \
  "SET ROLE service_role; UPDATE public.messages SET status = 'delivered', external_id = 'wamid-edge' WHERE id = '$M_SENT'; SELECT status || '|' || external_id FROM public.messages WHERE id = '$M_SENT'"

expect_value 'B21 ACL: authenticated sem INSERT na tabela' 'f' \
  "SELECT has_table_privilege('authenticated','public.messages','INSERT')"
expect_value 'B22 ACL: authenticated sem UPDATE de tabela' 'f' \
  "SELECT has_table_privilege('authenticated','public.messages','UPDATE')"
expect_value 'B23 ACL: authenticated com UPDATE de is_read' 't' \
  "SELECT has_column_privilege('authenticated','public.messages','is_read','UPDATE')"
expect_value 'B24 ACL: authenticated com UPDATE de is_deleted' 't' \
  "SELECT has_column_privilege('authenticated','public.messages','is_deleted','UPDATE')"
expect_value 'B25 ACL: authenticated SEM UPDATE de content' 'f' \
  "SELECT has_column_privilege('authenticated','public.messages','content','UPDATE')"
expect_value 'B26 ACL: authenticated SEM UPDATE de status' 'f' \
  "SELECT has_column_privilege('authenticated','public.messages','status','UPDATE')"
expect_value 'B27 ACL: anon nao ganhou nada' 'f' \
  "SELECT has_table_privilege('anon','public.messages','INSERT') OR has_column_privilege('anon','public.messages','is_read','UPDATE')"
expect_value 'B28 a guarda da E028 esta armada em public.messages' 't' \
  "SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_guard_message_e028_soft_delete' AND tgrelid = 'public.messages'::regclass AND NOT tgisinternal)"
expect_value 'B29 a funcao de guarda nao e executavel por authenticated' 'f' \
  "SELECT has_function_privilege('authenticated','public.guard_message_e028_client_write()','EXECUTE')"

echo
echo '-- BLOCO C: ROLLBACK -------------------------------------------------------------'
psql_sql 'BEGIN; DROP POLICY IF EXISTS "Admins can delete monitoring test messages" ON public.messages; DROP TRIGGER IF EXISTS trg_guard_message_e028_soft_delete ON public.messages; DROP FUNCTION IF EXISTS public.guard_message_e028_client_write(); REVOKE UPDATE (is_read, is_deleted) ON TABLE public.messages FROM authenticated; GRANT INSERT, UPDATE ON TABLE public.messages TO authenticated; COMMIT;' >/dev/null
psql_file "$tmp_dir/seed.sql"
expect_value 'C1 rollback devolve o INSERT direto por authenticated' '1' \
  "$(as_alice "INSERT INTO public.messages (contact_id, sender, content, status) VALUES ('c0000000-0000-0000-0000-000000000001','agent','pos rollback','delivered'); SELECT count(*) FROM public.messages WHERE content = 'pos rollback'")"
expect_value 'C2 rollback devolve o UPDATE de status' 'delivered' \
  "$(as_alice "UPDATE public.messages SET status = 'delivered' WHERE id = '$M_SENT'; SELECT status FROM public.messages WHERE id = '$M_SENT'")"
expect_value 'C3 rollback remove a guarda' 'f' \
  "SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_guard_message_e028_soft_delete' AND tgrelid = 'public.messages'::regclass AND NOT tgisinternal)"

printf '\n[OK] integridade das mensagens (status so pelo servidor) verificada\n'