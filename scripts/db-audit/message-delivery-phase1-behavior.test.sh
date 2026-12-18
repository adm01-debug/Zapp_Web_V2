#!/usr/bin/env bash
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
postgres_image="${MESSAGE_DELIVERY_TEST_POSTGRES_IMAGE:-${POSTGRES_TEST_IMAGE:-postgres:17-alpine}}"
container_name="zapp-message-phase1-$RANDOM-$$"
test_password="message_phase1_test_only"
concurrency_dir=""

cleanup() {
  if [[ "$container_name" =~ ^zapp-message-phase1-[0-9]+-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
  if [[ "$concurrency_dir" == /tmp/zapp-message-phase1.* ]]; then
    rm -rf -- "$concurrency_dir"
  fi
}
trap cleanup EXIT INT TERM
fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
psql_test() { docker exec -i "$container_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD="$test_password" "$postgres_image" >/dev/null
ready=false
for _ in $(seq 1 90); do
  markers="$(docker logs "$container_name" 2>&1 | grep -c 'database system is ready to accept connections' || true)"
  if [[ "$markers" -ge 2 ]] && docker exec "$container_name" \
    psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done
[[ "$ready" = true ]] || fail 'PostgreSQL 17 descartavel nao ficou pronto'

psql_test >/dev/null <<'SQL'
CREATE EXTENSION pgcrypto;
DO $zap$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $zap$;
DO $zap$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END $zap$;
DO $zap$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END $zap$;
ALTER ROLE service_role BYPASSRLS;
-- Supabase Cloud grants service_role EXECUTE on newly created functions via
-- default privileges; it is not a member of authenticated in the canonical DB.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO service_role;
CREATE SCHEMA IF NOT EXISTS auth;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.role', true), '')
$$;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.role() TO PUBLIC;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY, user_id uuid UNIQUE NOT NULL,
  role text NOT NULL DEFAULT 'agent', is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE public.queues (id uuid PRIMARY KEY);
CREATE TABLE public.queue_members (
  queue_id uuid REFERENCES public.queues(id),
  profile_id uuid REFERENCES public.profiles(id), is_active boolean NOT NULL,
  PRIMARY KEY(queue_id, profile_id)
);
CREATE TABLE public.whatsapp_connections (
  id uuid PRIMARY KEY, instance_id text, status text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.contacts (
  id uuid PRIMARY KEY, phone text NOT NULL,
  assigned_to uuid REFERENCES public.profiles(id),
  queue_id uuid REFERENCES public.queues(id),
  whatsapp_connection_id uuid REFERENCES public.whatsapp_connections(id),
  conversation_status text NOT NULL DEFAULT 'open',
  conversation_status_changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE,
  whatsapp_connection_id uuid REFERENCES public.whatsapp_connections(id),
  sender text NOT NULL, content text NOT NULL,
  message_type text NOT NULL DEFAULT 'text', media_url text,
  caption text, media_filename text, media_mimetype text,
  media_type text, media_size integer, ptt boolean NOT NULL DEFAULT false,
  is_read boolean DEFAULT false, agent_id uuid REFERENCES public.profiles(id),
  external_id text, status text DEFAULT 'sent',
  status_updated_at timestamptz DEFAULT now(),
  reply_to_id uuid REFERENCES public.messages(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (sender IN ('agent','contact')),
  media_meta jsonb DEFAULT '{}'::jsonb,
  CHECK (message_type IN ('text','image','audio','video','document','sticker','location','poll','contact'))
);
CREATE TABLE public.conversation_closures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  closed_by uuid REFERENCES public.profiles(id), close_reason text NOT NULL,
  outcome text, classification text, notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.conversation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  event_type text NOT NULL, performed_by uuid REFERENCES public.profiles(id),
  metadata jsonb DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION public.is_admin_or_supervisor(p_user_id uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE SET search_path=public,pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM public.profiles
    WHERE user_id=p_user_id AND is_active AND role IN ('admin','supervisor'))
$$;
CREATE FUNCTION public.get_profile_id_for_user(p_user_id uuid) RETURNS uuid
LANGUAGE sql SECURITY DEFINER STABLE SET search_path=public,pg_temp AS $$
  SELECT id FROM public.profiles WHERE user_id=p_user_id LIMIT 1
$$;
CREATE FUNCTION public.is_contact_visible_to_user(p_contact_id uuid,p_user_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path=public,pg_temp AS $$
  SELECT p_user_id=auth.uid() AND EXISTS(
    SELECT 1 FROM public.contacts c WHERE c.id=p_contact_id AND (
      public.is_admin_or_supervisor(p_user_id)
      OR c.assigned_to=public.get_profile_id_for_user(p_user_id)
      OR EXISTS(SELECT 1 FROM public.queue_members qm
        WHERE qm.queue_id=c.queue_id
          AND qm.profile_id=public.get_profile_id_for_user(p_user_id)
          AND qm.is_active)
    )
  )
$$;

-- Mirror the canonical contacts FSM trigger: it overwrites the supplied
-- timestamp with NOW(), which is transaction_timestamp() in PostgreSQL.
CREATE FUNCTION public.enforce_conversation_status_transition() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
  IF OLD.conversation_status = NEW.conversation_status THEN RETURN NEW; END IF;
  IF NOT (
    (OLD.conversation_status='open' AND NEW.conversation_status IN ('waiting','resolved','archived'))
    OR (OLD.conversation_status='waiting' AND NEW.conversation_status IN ('open','resolved'))
    OR (OLD.conversation_status='resolved' AND NEW.conversation_status IN ('open','archived'))
    OR (OLD.conversation_status='archived' AND NEW.conversation_status='open')
  ) THEN
    RAISE EXCEPTION 'Invalid conversation_status transition: % -> %',
      OLD.conversation_status, NEW.conversation_status USING ERRCODE='23514';
  END IF;
  NEW.conversation_status_changed_at = NOW();
  RETURN NEW;
END $$;
CREATE TRIGGER trg_contacts_fsm_transition
BEFORE UPDATE ON public.contacts FOR EACH ROW
WHEN (OLD.conversation_status IS DISTINCT FROM NEW.conversation_status)
EXECUTE FUNCTION public.enforce_conversation_status_transition();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages,
  public.conversation_closures, public.conversation_events TO authenticated;
GRANT SELECT, UPDATE ON public.contacts TO authenticated;
GRANT SELECT ON public.profiles, public.queue_members,
  public.whatsapp_connections TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

INSERT INTO public.profiles(id,user_id,role,is_active) VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','agent',true),
 ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','agent',true),
 ('10000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000003','admin',true),
 ('10000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000004','agent',false);
INSERT INTO public.queues VALUES ('30000000-0000-0000-0000-000000000001');
INSERT INTO public.queue_members VALUES
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',true);
INSERT INTO public.whatsapp_connections(id,instance_id,status) VALUES
 ('40000000-0000-0000-0000-000000000001','canonical-one','connected'),
 ('40000000-0000-0000-0000-000000000002','disconnected','disconnected');
INSERT INTO public.contacts(id,phone,assigned_to,queue_id,whatsapp_connection_id) VALUES
 ('50000000-0000-0000-0000-000000000001','5511999990001','10000000-0000-0000-0000-000000000001',NULL,'40000000-0000-0000-0000-000000000001'),
 ('50000000-0000-0000-0000-000000000002','5511999990002','10000000-0000-0000-0000-000000000002',NULL,'40000000-0000-0000-0000-000000000001'),
 ('50000000-0000-0000-0000-000000000003','5511999990003',NULL,'30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001'),
 ('50000000-0000-0000-0000-000000000004','5511999990004',NULL,NULL,'40000000-0000-0000-0000-000000000002'),
 ('50000000-0000-0000-0000-000000000005','5511999990005','10000000-0000-0000-0000-000000000001',NULL,'40000000-0000-0000-0000-000000000001'),
 ('50000000-0000-0000-0000-000000000006','5511999990006','10000000-0000-0000-0000-000000000001',NULL,'40000000-0000-0000-0000-000000000001'),
 ('50000000-0000-0000-0000-000000000007','+55 (11) 99999-0007','10000000-0000-0000-0000-000000000001',NULL,'40000000-0000-0000-0000-000000000001');
SQL

preflight_runtime_proof="$(psql_test -At < "$repo_root/scripts/db-audit/message-delivery-phase1-runtime.sql")"
RUNTIME_PROOF="$preflight_runtime_proof" node --input-type=module <<'NODE'
const proof = JSON.parse(process.env.RUNTIME_PROOF);
const ok = proof.server_major === 17
  && proof.database === 'postgres'
  && proof.service_role_inherits_authenticated === false
  && proof.message_column_count === 0
  && proof.closure_column_count === 0
  && proof.event_column_count === 0
  && proof.column_contract_count === 0
  && proof.validated_constraint_count === 0
  && proof.index_count === 0
  && proof.function_count === 0
  && proof.authenticated_enqueue_effective === false
  && proof.authenticated_enqueue_direct === false
  && proof.authenticated_close_effective === false
  && proof.authenticated_close_direct === false
  && proof.service_enqueue_effective === false
  && proof.service_enqueue_direct === false
  && proof.service_close_effective === false
  && proof.service_close_direct === false
  && proof.service_delivery_effective_count === 0
  && proof.service_delivery_direct_count === 0
  && proof.service_internal_guard_execute === false
  && proof.service_internal_guard_direct_count === 0;
if (!ok) {
  console.error(`preflight runtime proof inesperado: ${JSON.stringify(proof)}`);
  process.exit(1);
}
NODE

psql_test < "$repo_root/supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql" >/dev/null

pre_hardening_runtime_proof="$(psql_test -At < "$repo_root/scripts/db-audit/message-delivery-phase1-runtime.sql")"
RUNTIME_PROOF="$pre_hardening_runtime_proof" node --input-type=module <<'NODE'
const proof = JSON.parse(process.env.RUNTIME_PROOF);
const ok = proof.service_role_inherits_authenticated === false
  && proof.service_enqueue_effective === true
  && proof.service_enqueue_direct === true
  && proof.service_internal_guard_execute === true
  && proof.service_internal_guard_direct_count === 3
  && proof.service_delivery_effective_count === 3
  && proof.service_delivery_direct_count === 3;
if (!ok) {
  console.error(`pre-hardening runtime proof inesperado: ${JSON.stringify(proof)}`);
  process.exit(1);
}
NODE

expect_failure() {
  local expected="$1" sql="$2" output status
  set +e
  output="$(psql_test -v VERBOSITY=verbose -c "$sql" 2>&1)"
  status=$?
  set -e
  [[ "$status" -ne 0 ]] || fail "$expected deveria falhar"
  grep -q "$expected" <<<"$output" || fail "erro esperado ausente: $expected"
}
agent_one="BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);"
agent_two="BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);"
inactive="BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000004',true);"
service_role="BEGIN; SET LOCAL ROLE service_role; SELECT set_config('request.jwt.claim.role','service_role',true);"

expect_failure 'authentication_required' "$service_role SELECT public.enqueue_outbound_message('50000000-0000-0000-0000-000000000001',gen_random_uuid(),'service-cannot-enqueue','text',NULL,NULL,NULL); COMMIT;"
psql_test < "$repo_root/supabase/migrations/20260909240000_revoke_service_role_message_enqueue_and_guards.sql" >/dev/null
psql_test < "$repo_root/supabase/migrations/20260909250000_allow_location_in_atomic_outbound_delivery.sql" >/dev/null
location_runtime_proof="$(psql_test -At < "$repo_root/scripts/db-audit/message-delivery-phase1-runtime.sql")"
RUNTIME_PROOF="$location_runtime_proof" node --input-type=module <<'NODE'
const proof = JSON.parse(process.env.RUNTIME_PROOF);
if (!(proof.function_count === 8
  && proof.safe_api_function_count === 5
  && proof.authenticated_enqueue_direct === true
  && proof.authenticated_rich_enqueue_direct === false
  && proof.service_enqueue_direct === false
  && proof.definition_sha256 === '7bfca6ba72e24deb3bb7d502b02583dddcf64e79760e316722e560a7f4375030')) {
  console.error('location runtime proof inesperado: ' + JSON.stringify(proof));
  process.exit(1);
}
console.log('location_definition_sha256=' + proof.definition_sha256);
NODE
psql_test < "$repo_root/supabase/migrations/20260909260000_add_atomic_rich_outbound_messages.sql" >/dev/null
rich_runtime_proof="$(psql_test -At < "$repo_root/scripts/db-audit/message-delivery-phase1-runtime.sql")"
RUNTIME_PROOF="$rich_runtime_proof" node --input-type=module <<'NODE'
const proof = JSON.parse(process.env.RUNTIME_PROOF);
if (!(proof.function_count === 9
  && proof.safe_api_function_count === 6
  && proof.authenticated_enqueue_direct === true
  && proof.authenticated_rich_enqueue_direct === true
  && proof.service_enqueue_direct === false
  && proof.service_rich_enqueue_direct === false
  && proof.definition_sha256 === '3911c42177edfdba13af479b404a05fc8e9453f5f81538a1892db6e195b31472')) {
  console.error('rich runtime proof inesperado: ' + JSON.stringify(proof));
  process.exit(1);
}
console.log('rich_definition_sha256=' + proof.definition_sha256);
NODE
psql_test < "$repo_root/supabase/migrations/20260909270000_normalize_atomic_delivery_phone.sql" >/dev/null
expect_failure 'permission denied for function enqueue_outbound_message' "$service_role SELECT public.enqueue_outbound_message('50000000-0000-0000-0000-000000000001',gen_random_uuid(),'service-cannot-enqueue','text',NULL,NULL,NULL); COMMIT;"
expect_failure 'permission denied for function enqueue_rich_outbound_message' "$service_role SELECT public.enqueue_rich_outbound_message('50000000-0000-0000-0000-000000000001',gen_random_uuid(),'poll','poll','{\"name\":\"x\",\"values\":[\"a\",\"b\"],\"selectableCount\":1}'::jsonb,NULL,NULL); COMMIT;"
expect_failure 'messages_delivery_claim_state' "$service_role INSERT INTO public.messages(contact_id,client_message_id,agent_id,sender,content,message_type,status,delivery_claim_token,delivery_claimed_at,delivery_claim_expires_at,delivery_attempt_count) VALUES ('50000000-0000-0000-0000-000000000001',gen_random_uuid(),'10000000-0000-0000-0000-000000000001','agent','malformed-lease','text','sending',gen_random_uuid(),statement_timestamp(),statement_timestamp()+interval '90 seconds',1); COMMIT;"
expect_failure 'message_delivery_internal_fields_forbidden' "$agent_one INSERT INTO public.messages(contact_id,client_message_id,agent_id,sender,content,message_type,status) VALUES ('50000000-0000-0000-0000-000000000001',gen_random_uuid(),'10000000-0000-0000-0000-000000000001','agent','forged','text','sending'); COMMIT;"
expect_failure 'closure_request_id_internal_field_forbidden' "$agent_one INSERT INTO public.conversation_closures(contact_id,closed_by,close_reason,client_request_id) VALUES ('50000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','resolved',gen_random_uuid()); COMMIT;"
expect_failure 'event_closure_id_internal_field_forbidden' "$agent_one INSERT INTO public.conversation_events(contact_id,event_type,performed_by,closure_id) VALUES ('50000000-0000-0000-0000-000000000001','close','10000000-0000-0000-0000-000000000001',gen_random_uuid()); COMMIT;"

enqueue_output="$(psql_test -At <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
CREATE TEMP TABLE first_enqueue AS SELECT (public.enqueue_outbound_message(
  '50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001',
  'hello','text',NULL,NULL,NULL
)).id AS id;
CREATE TEMP TABLE retry_enqueue AS SELECT (public.enqueue_outbound_message(
  '50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001',
  'hello','text',NULL,NULL,NULL
)).id AS id;
RESET ROLE;
SELECT CASE WHEN (SELECT id FROM first_enqueue)=(SELECT id FROM retry_enqueue)
  AND (SELECT count(*) FROM public.messages
    WHERE client_message_id='60000000-0000-0000-0000-000000000001')=1
  AND (SELECT agent_id='10000000-0000-0000-0000-000000000001'
    AND whatsapp_connection_id='40000000-0000-0000-0000-000000000001'
    AND status='sending' AND external_id IS NULL FROM public.messages
    WHERE client_message_id='60000000-0000-0000-0000-000000000001')
THEN 'enqueue=ok' ELSE 'enqueue=fail' END;
COMMIT;
SQL
)"
grep -Fx 'enqueue=ok' <<<"$enqueue_output" >/dev/null || fail 'enqueue/idempotencia/derivacao'

rich_enqueue_output="$(psql_test -At <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
CREATE TEMP TABLE first_rich_enqueue AS SELECT (public.enqueue_rich_outbound_message(
  '50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000010',
  '📊 *Enquete:* Preferência','poll',
  '{"name":"Preferência","values":["A","B"],"selectableCount":1}'::jsonb,NULL,NULL
)).id AS id;
CREATE TEMP TABLE retry_rich_enqueue AS SELECT (public.enqueue_rich_outbound_message(
  '50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000010',
  '📊 *Enquete:* Preferência','poll',
  '{"name":"Preferência","values":["A","B"],"selectableCount":1}'::jsonb,NULL,NULL
)).id AS id;
RESET ROLE;
SELECT CASE WHEN (SELECT id FROM first_rich_enqueue) = (SELECT id FROM retry_rich_enqueue)
  AND (SELECT count(*) FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-000000000010') = 1
  AND (SELECT message_type='poll'
    AND media_meta->'outbound_delivery_payload' = '{"name":"Preferência","values":["A","B"],"selectableCount":1}'::jsonb
    FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-000000000010')
THEN 'rich-enqueue=ok' ELSE 'rich-enqueue=fail' END;
COMMIT;
SQL
)"
grep -Fx 'rich-enqueue=ok' <<<"$rich_enqueue_output" >/dev/null || fail 'rich enqueue/idempotencia/payload imutavel'
expect_failure 'invalid_poll_payload' "$agent_one SELECT public.enqueue_rich_outbound_message('50000000-0000-0000-0000-000000000001',gen_random_uuid(),'bad','poll','{\"name\":\"x\",\"values\":[\"only-one\"],\"selectableCount\":1}'::jsonb,NULL,NULL); COMMIT;"
expect_failure 'message_contact_not_authorized' "$agent_one SELECT public.enqueue_rich_outbound_message('50000000-0000-0000-0000-000000000002',gen_random_uuid(),'idor','poll','{\"name\":\"x\",\"values\":[\"a\",\"b\"],\"selectableCount\":1}'::jsonb,NULL,NULL); COMMIT;"
expect_failure 'message_contact_not_authorized' "$agent_two SELECT public.enqueue_rich_outbound_message('50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000010','📊 *Enquete:* Preferência','poll','{\"name\":\"Preferência\",\"values\":[\"A\",\"B\"],\"selectableCount\":1}'::jsonb,NULL,NULL); COMMIT;"

formatted_phone_claim_output="$(psql_test -At <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
SELECT public.enqueue_outbound_message(
  '50000000-0000-0000-0000-000000000007','60000000-0000-0000-0000-000000000011',
  'telefone formatado','text',NULL,NULL,NULL
);
COMMIT;
BEGIN;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role','service_role',true);
SELECT CASE WHEN contact_phone='5511999990007' THEN 'formatted-phone=ok' ELSE 'formatted-phone=fail' END
FROM public.claim_outbound_message(
  (SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-000000000011'),
  '10000000-0000-0000-0000-000000000001','edge-phone-normalization',90
);
COMMIT;
SQL
)"
grep -Fx 'formatted-phone=ok' <<<"$formatted_phone_claim_output" >/dev/null || fail 'telefone formatado nao foi normalizado no claim'

expect_failure 'message_delivery_internal_fields_forbidden' "$agent_one UPDATE public.messages SET delivery_claim_token=gen_random_uuid() WHERE client_message_id='60000000-0000-0000-0000-000000000001'; COMMIT;"
expect_failure 'message_delivery_payload_immutable' "$agent_one UPDATE public.messages SET content='tampered-after-enqueue' WHERE client_message_id='60000000-0000-0000-0000-000000000001'; COMMIT;"
expect_failure 'message_delivery_payload_immutable' "$agent_one UPDATE public.messages SET media_meta=jsonb_build_object('outbound_delivery_payload', jsonb_build_object('name','tampered','values',jsonb_build_array('a','b'),'selectableCount',1)) WHERE client_message_id='60000000-0000-0000-0000-000000000010'; COMMIT;"

expect_failure 'message_contact_not_authorized' "$agent_one SELECT public.enqueue_outbound_message('50000000-0000-0000-0000-000000000002',gen_random_uuid(),'idor','text',NULL,NULL,NULL); COMMIT;"
expect_failure 'active_profile_not_found' "$inactive SELECT public.enqueue_outbound_message('50000000-0000-0000-0000-000000000004',gen_random_uuid(),'inactive','text',NULL,NULL,NULL); COMMIT;"
expect_failure 'client_message_id_reused_with_different_payload' "$agent_one SELECT public.enqueue_outbound_message('50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001','different','text',NULL,NULL,NULL); COMMIT;"
expect_failure 'invalid_outbound_message' "$agent_one SELECT public.enqueue_outbound_message('50000000-0000-0000-0000-000000000001',gen_random_uuid(),'bad','image','http://127.0.0.1/x',NULL,NULL); COMMIT;"
expect_failure 'selected_whatsapp_connection_unavailable' "$agent_one SELECT public.enqueue_outbound_message('50000000-0000-0000-0000-000000000001',gen_random_uuid(),'bad-route','text',NULL,NULL,'40000000-0000-0000-0000-000000000002'); COMMIT;"
disconnected_fallback_output="$(psql_test -At <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
UPDATE public.contacts
SET whatsapp_connection_id='40000000-0000-0000-0000-000000000002'
WHERE id='50000000-0000-0000-0000-000000000005';
SELECT public.enqueue_outbound_message(
  '50000000-0000-0000-0000-000000000005','60000000-0000-0000-0000-000000000012',
  'fallback from disconnected assignment','text',NULL,NULL,NULL
);
RESET ROLE;
SELECT CASE WHEN whatsapp_connection_id='40000000-0000-0000-0000-000000000001'
  THEN 'disconnected-fallback=ok' ELSE 'disconnected-fallback=fail' END
FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-000000000012';
COMMIT;
SQL
)"
grep -Fx 'disconnected-fallback=ok' <<<"$disconnected_fallback_output" >/dev/null || fail 'conexao desconectada nao usou fallback ativo'
expect_failure 'invalid_conversation_closure' "$agent_one SELECT * FROM public.close_conversation_atomic('50000000-0000-0000-0000-000000000001',gen_random_uuid(),NULL,NULL,NULL,NULL); COMMIT;"

claim_output="$(psql_test -At <<'SQL'
BEGIN;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role','service_role',true);
CREATE TEMP TABLE lease AS SELECT * FROM public.claim_outbound_message(
  (SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-000000000001'),
  '10000000-0000-0000-0000-000000000001','edge-a',90
);
SELECT CASE WHEN (SELECT count(*) FROM lease)=1
  AND (SELECT whatsapp_instance_name='canonical-one'
    AND contact_phone='5511999990001' AND delivery_attempt_count=1 FROM lease)
  AND (SELECT count(*) FROM public.claim_outbound_message(
    (SELECT message_id FROM lease),'10000000-0000-0000-0000-000000000001','edge-b',90))=0
THEN 'claim=ok' ELSE 'claim=fail' END;
DO $$ BEGIN
  BEGIN
    PERFORM public.complete_outbound_message(
      (SELECT message_id FROM lease),gen_random_uuid(),'provider-1','sent');
    RAISE EXCEPTION 'wrong token accepted';
  EXCEPTION WHEN SQLSTATE 'P0002' THEN NULL; END;
END $$;
CREATE TEMP TABLE completed AS SELECT (public.complete_outbound_message(
  (SELECT message_id FROM lease),(SELECT claim_token FROM lease),'provider-1','sent'
)).*;
CREATE TEMP TABLE retried AS SELECT (public.complete_outbound_message(
  (SELECT message_id FROM lease),(SELECT claim_token FROM lease),'provider-1','sent'
)).*;
SELECT CASE WHEN (SELECT status='sent' AND external_id='provider-1'
    AND delivery_claim_token IS NULL
    AND delivery_last_claim_token=(SELECT claim_token FROM lease) FROM completed)
  AND (SELECT status='sent' AND external_id='provider-1'
    AND updated_at=(SELECT updated_at FROM completed) FROM retried)
THEN 'complete=ok' ELSE 'complete=fail' END;
COMMIT;
SQL
)"
for proof in claim=ok complete=ok; do
  grep -Fx "$proof" <<<"$claim_output" >/dev/null || fail "$proof"
done
expect_failure 'permission denied' "$agent_one SELECT * FROM public.claim_outbound_message(gen_random_uuid(),'10000000-0000-0000-0000-000000000001','browser',90); COMMIT;"
expect_failure 'invalid_delivery_claim' "$service_role SELECT * FROM public.claim_outbound_message(gen_random_uuid(),'10000000-0000-0000-0000-000000000001','edge-null',NULL); COMMIT;"
expect_failure 'invalid_delivery_completion' "$service_role SELECT public.complete_outbound_message(gen_random_uuid(),gen_random_uuid(),'provider-null',NULL); COMMIT;"
expect_failure 'outbound_delivery_claim_conflict' "$service_role SELECT public.complete_outbound_message((SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-000000000001'),gen_random_uuid(),'provider-1','sent'); COMMIT;"

# Failure CAS is idempotent for the same lease and rejects a stale lease after
# the message has been reclaimed.
psql_test -At >/dev/null <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
SELECT public.enqueue_outbound_message(
  '50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000002',
  'retry-me','text',NULL,NULL,NULL
);
COMMIT;
SQL
failure_output="$(psql_test -At <<'SQL'
BEGIN;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role','service_role',true);
CREATE TEMP TABLE first_lease AS SELECT * FROM public.claim_outbound_message(
  (SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-000000000002'),
  '10000000-0000-0000-0000-000000000001','edge-retry-1',90
);
CREATE TEMP TABLE retryable_failure AS SELECT (public.fail_outbound_message(
  (SELECT message_id FROM first_lease),(SELECT claim_token FROM first_lease),true
)).*;
CREATE TEMP TABLE retryable_replay AS SELECT (public.fail_outbound_message(
  (SELECT message_id FROM first_lease),(SELECT claim_token FROM first_lease),true
)).*;
CREATE TEMP TABLE second_lease AS SELECT * FROM public.claim_outbound_message(
  (SELECT message_id FROM first_lease),
  '10000000-0000-0000-0000-000000000001','edge-retry-2',90
);
DO $$ BEGIN
  BEGIN
    PERFORM public.fail_outbound_message(
      (SELECT message_id FROM first_lease),(SELECT claim_token FROM first_lease),true);
    RAISE EXCEPTION 'stale failure token accepted';
  EXCEPTION WHEN SQLSTATE 'P0002' THEN NULL; END;
END $$;
CREATE TEMP TABLE terminal_failure AS SELECT (public.fail_outbound_message(
  (SELECT message_id FROM second_lease),(SELECT claim_token FROM second_lease),false
)).*;
CREATE TEMP TABLE terminal_replay AS SELECT (public.fail_outbound_message(
  (SELECT message_id FROM second_lease),(SELECT claim_token FROM second_lease),false
)).*;
SELECT CASE WHEN
  (SELECT status='sending' AND delivery_claim_token IS NULL
    AND delivery_last_claim_token=(SELECT claim_token FROM first_lease)
    FROM retryable_failure)
  AND (SELECT updated_at=(SELECT updated_at FROM retryable_failure)
    FROM retryable_replay)
  AND (SELECT delivery_attempt_count=2
    AND claim_token IS DISTINCT FROM (SELECT claim_token FROM first_lease)
    FROM second_lease)
  AND (SELECT status='failed' AND delivery_claim_token IS NULL
    AND delivery_last_claim_token=(SELECT claim_token FROM second_lease)
    FROM terminal_failure)
  AND (SELECT updated_at=(SELECT updated_at FROM terminal_failure)
    FROM terminal_replay)
THEN 'failure-cas=ok' ELSE 'failure-cas=fail' END;
COMMIT;
SQL
)"
grep -Fx 'failure-cas=ok' <<<"$failure_output" >/dev/null || fail 'failure CAS/idempotencia'

# An expired but structurally valid lease can be recovered by one new worker.
psql_test -At >/dev/null <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
SELECT public.enqueue_outbound_message(
  '50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000003',
  'recover-lease','text',NULL,NULL,NULL
);
COMMIT;
BEGIN;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role','service_role',true);
CREATE TEMP TABLE expired_first AS SELECT * FROM public.claim_outbound_message(
  (SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-000000000003'),
  '10000000-0000-0000-0000-000000000001','edge-expired-1',30
);
UPDATE public.messages
SET delivery_claimed_at=statement_timestamp()-interval '60 seconds',
    delivery_claim_expires_at=statement_timestamp()-interval '30 seconds'
WHERE id=(SELECT message_id FROM expired_first);
CREATE TEMP TABLE expired_second AS SELECT * FROM public.claim_outbound_message(
  (SELECT message_id FROM expired_first),
  '10000000-0000-0000-0000-000000000001','edge-expired-2',30
);
SELECT CASE WHEN (SELECT count(*) FROM expired_second)=1
  AND (SELECT delivery_attempt_count=2
    AND claim_token IS DISTINCT FROM (SELECT claim_token FROM expired_first)
    FROM expired_second)
THEN 'expired-lease=ok' ELSE 'expired-lease=fail' END;
COMMIT;
SQL
expired_proof="$(psql_test -Atqc "SELECT CASE WHEN delivery_attempt_count=2 AND delivery_claimed_by='edge-expired-2' THEN 'expired-lease=ok' ELSE 'expired-lease=fail' END FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-000000000003'")"
[[ "$expired_proof" = 'expired-lease=ok' ]] || fail 'recuperacao de lease expirado'

close_output="$(psql_test -At <<'SQL'
BEGIN;
SELECT pg_sleep(0.05);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
CREATE TEMP TABLE first_close AS SELECT * FROM public.close_conversation_atomic(
  '50000000-0000-0000-0000-000000000003','70000000-0000-0000-0000-000000000001',
  'resolved','sale','sales','done');
CREATE TEMP TABLE retry_close AS SELECT * FROM public.close_conversation_atomic(
  '50000000-0000-0000-0000-000000000003','70000000-0000-0000-0000-000000000001',
  'resolved','sale','sales','done');
RESET ROLE;
SELECT CASE WHEN (SELECT closure_id FROM first_close)=(SELECT closure_id FROM retry_close)
  AND (SELECT event_id FROM first_close)=(SELECT event_id FROM retry_close)
  AND (SELECT conversation_status_changed_at FROM first_close)=
      (SELECT conversation_status_changed_at FROM retry_close)
  AND (SELECT count(*) FROM public.conversation_closures
    WHERE contact_id='50000000-0000-0000-0000-000000000003')=1
  AND (SELECT count(*) FROM public.conversation_events
    WHERE contact_id='50000000-0000-0000-0000-000000000003' AND event_type='close')=1
  AND (SELECT conversation_status='resolved' FROM public.contacts
    WHERE id='50000000-0000-0000-0000-000000000003')
  AND (SELECT conversation_status_changed_at=(SELECT conversation_status_changed_at FROM first_close)
    FROM public.contacts WHERE id='50000000-0000-0000-0000-000000000003')
  AND (SELECT closed_by='10000000-0000-0000-0000-000000000001'
    FROM public.conversation_closures
    WHERE contact_id='50000000-0000-0000-0000-000000000003')
THEN 'close=ok' ELSE 'close=fail' END;
COMMIT;
SQL
)"
grep -Fx 'close=ok' <<<"$close_output" >/dev/null || fail 'close atomico/idempotente'
expect_failure 'contact_not_authorized' "$agent_one SELECT * FROM public.close_conversation_atomic('50000000-0000-0000-0000-000000000002',gen_random_uuid(),'resolved',NULL,NULL,NULL); COMMIT;"
expect_failure 'closure_request_id_reused_with_different_payload' "$agent_one SELECT * FROM public.close_conversation_atomic('50000000-0000-0000-0000-000000000003','70000000-0000-0000-0000-000000000001','other',NULL,NULL,NULL); COMMIT;"

# A failure in the event leg must roll back closure and status together.
psql_test >/dev/null <<'SQL'
CREATE FUNCTION public.reject_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.metadata->>'close_reason'='spam' THEN RAISE EXCEPTION 'forced event failure'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER reject_event BEFORE INSERT ON public.conversation_events
FOR EACH ROW EXECUTE FUNCTION public.reject_event();
SQL
expect_failure 'forced event failure' "$agent_two SELECT * FROM public.close_conversation_atomic('50000000-0000-0000-0000-000000000002',gen_random_uuid(),'spam',NULL,NULL,NULL); COMMIT;"
rollback_proof="$(psql_test -Atqc "SELECT CASE WHEN conversation_status='open' AND NOT EXISTS(SELECT 1 FROM public.conversation_closures cc WHERE cc.contact_id=contacts.id) THEN 'rollback=ok' ELSE 'rollback=fail' END FROM public.contacts WHERE id='50000000-0000-0000-0000-000000000002'")"
[[ "$rollback_proof" = 'rollback=ok' ]] || fail 'rollback do fechamento'

# Phase 1 compatibility invariant: legacy grants and direct writes still exist.
psql_test >/dev/null <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
INSERT INTO public.messages(contact_id,agent_id,sender,content,message_type,status)
VALUES (
  '50000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001',
  'agent','legacy-compatible','text','sending'
);
INSERT INTO public.conversation_closures(contact_id,closed_by,close_reason)
VALUES (
  '50000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001','resolved'
);
INSERT INTO public.conversation_events(contact_id,event_type,performed_by)
VALUES (
  '50000000-0000-0000-0000-000000000001','close',
  '10000000-0000-0000-0000-000000000001'
);
ROLLBACK;
SQL
compatibility="$(psql_test -At <<'SQL'
SELECT CASE WHEN has_table_privilege('authenticated','public.messages','INSERT')
  AND has_table_privilege('authenticated','public.conversation_closures','INSERT')
  AND has_table_privilege('authenticated','public.conversation_events','INSERT')
THEN 'compatibility=ok' ELSE 'compatibility=fail' END;
SQL
)"
grep -Fx 'compatibility=ok' <<<"$compatibility" >/dev/null || fail 'compatibilidade da fase 1'

# Real concurrency in independent sessions: enqueue converges to one row, only
# one worker gets the lease, and duplicate closes converge to one closure/event.
concurrency_dir="$(mktemp -d /tmp/zapp-message-phase1.XXXXXX)"

# Authorization is rechecked only after the contact lock is acquired. Both
# calls start with visibility, block behind a concurrent reassignment, then
# must observe the revoked assignment and leave no partial write.
revoker_sql="BEGIN; SET LOCAL application_name='zapp-auth-revoker'; UPDATE public.contacts SET assigned_to='10000000-0000-0000-0000-000000000002' WHERE id IN ('50000000-0000-0000-0000-000000000005','50000000-0000-0000-0000-000000000006'); SELECT pg_sleep(2); COMMIT;"
psql_test -qAtc "$revoker_sql" >"$concurrency_dir/revoker" 2>"$concurrency_dir/revoker.err" & revoker_pid=$!
revoker_ready=false
for _ in $(seq 1 100); do
  if [[ "$(psql_test -Atqc "SELECT count(*) FROM pg_stat_activity WHERE application_name='zapp-auth-revoker' AND wait_event='PgSleep'")" = 1 ]]; then
    revoker_ready=true
    break
  fi
  sleep 0.02
done
[[ "$revoker_ready" = true ]] || fail 'reassign concorrente nao adquiriu os locks'
set +e
psql_test -v VERBOSITY=verbose -c "$agent_one SELECT public.enqueue_outbound_message('50000000-0000-0000-0000-000000000005','60000000-0000-0000-0000-000000000098','revoked','text',NULL,NULL,NULL); COMMIT;" >"$concurrency_dir/revoked-enqueue" 2>"$concurrency_dir/revoked-enqueue.err" & revoked_enqueue_pid=$!
psql_test -v VERBOSITY=verbose -c "$agent_one SELECT * FROM public.close_conversation_atomic('50000000-0000-0000-0000-000000000006','70000000-0000-0000-0000-000000000098','resolved',NULL,NULL,NULL); COMMIT;" >"$concurrency_dir/revoked-close" 2>"$concurrency_dir/revoked-close.err" & revoked_close_pid=$!
wait "$revoker_pid"; revoker_status=$?
wait "$revoked_enqueue_pid"; revoked_enqueue_status=$?
wait "$revoked_close_pid"; revoked_close_status=$?
set -e
[[ "$revoker_status" -eq 0 ]] || fail 'reassign concorrente falhou'
[[ "$revoked_enqueue_status" -ne 0 ]] \
  && grep -q 'message_contact_not_authorized' "$concurrency_dir/revoked-enqueue.err" \
  || fail 'enqueue aceitou autorizacao revogada durante espera por lock'
[[ "$revoked_close_status" -ne 0 ]] \
  && grep -q 'contact_not_authorized' "$concurrency_dir/revoked-close.err" \
  || fail 'close aceitou autorizacao revogada durante espera por lock'
revocation_proof="$(psql_test -Atqc "SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-000000000098') AND NOT EXISTS(SELECT 1 FROM public.conversation_closures WHERE client_request_id='70000000-0000-0000-0000-000000000098') AND (SELECT conversation_status='open' FROM public.contacts WHERE id='50000000-0000-0000-0000-000000000006') THEN 'revocation-race=ok' ELSE 'revocation-race=fail' END")"
[[ "$revocation_proof" = 'revocation-race=ok' ]] \
  || fail 'reassign concorrente deixou escrita parcial'

enqueue_sql="BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true); SELECT (public.enqueue_outbound_message('50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000099','concurrent','text',NULL,NULL,NULL)).id; COMMIT;"
set +e
psql_test -qAtc "$enqueue_sql" >"$concurrency_dir/enqueue-1" 2>"$concurrency_dir/enqueue-1.err" & pid_1=$!
psql_test -qAtc "$enqueue_sql" >"$concurrency_dir/enqueue-2" 2>"$concurrency_dir/enqueue-2.err" & pid_2=$!
wait "$pid_1"; status_1=$?
wait "$pid_2"; status_2=$?
set -e
[[ "$status_1" -eq 0 ]] && [ "$status_2" -eq 0 ] || fail 'enqueue concorrente falhou'
message_1="$(grep -E '^[0-9a-f-]{36}$' "$concurrency_dir/enqueue-1" | tail -1)"
message_2="$(grep -E '^[0-9a-f-]{36}$' "$concurrency_dir/enqueue-2" | tail -1)"
[[ -n "$message_1" ]] && [ "$message_1" = "$message_2" ] \
  || fail 'enqueue concorrente nao convergiu'

claim_sql="SELECT set_config('request.jwt.claim.role','service_role',false); SELECT count(*) FROM public.claim_outbound_message('$message_1','10000000-0000-0000-0000-000000000001','edge-concurrent',90);"
set +e
psql_test -qAtc "$claim_sql" >"$concurrency_dir/claim-1" 2>"$concurrency_dir/claim-1.err" & pid_1=$!
psql_test -qAtc "$claim_sql" >"$concurrency_dir/claim-2" 2>"$concurrency_dir/claim-2.err" & pid_2=$!
wait "$pid_1"; status_1=$?
wait "$pid_2"; status_2=$?
set -e
[[ "$status_1" -eq 0 ]] && [ "$status_2" -eq 0 ] || fail 'claim concorrente falhou'
claim_1="$(tail -1 "$concurrency_dir/claim-1")"
claim_2="$(tail -1 "$concurrency_dir/claim-2")"
[[ $((claim_1 + claim_2)) -eq 1 ]] || fail 'claim concorrente entregou mais de um lease'

close_sql="BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',true); SELECT closure_id || ':' || event_id FROM public.close_conversation_atomic('50000000-0000-0000-0000-000000000004','70000000-0000-0000-0000-000000000099','resolved',NULL,NULL,'concurrent'); COMMIT;"
set +e
psql_test -qAtc "$close_sql" >"$concurrency_dir/close-1" 2>"$concurrency_dir/close-1.err" & pid_1=$!
psql_test -qAtc "$close_sql" >"$concurrency_dir/close-2" 2>"$concurrency_dir/close-2.err" & pid_2=$!
wait "$pid_1"; status_1=$?
wait "$pid_2"; status_2=$?
set -e
[[ "$status_1" -eq 0 ]] && [ "$status_2" -eq 0 ] || fail 'close concorrente falhou'
close_1="$(grep -E '^[0-9a-f-]{36}:[0-9a-f-]{36}$' "$concurrency_dir/close-1" | tail -1)"
close_2="$(grep -E '^[0-9a-f-]{36}:[0-9a-f-]{36}$' "$concurrency_dir/close-2" | tail -1)"
[[ -n "$close_1" ]] && [ "$close_1" = "$close_2" ] \
  || fail 'close concorrente nao convergiu'

# --- PD-79 (t_8c6419cf): carimbo do POST iniciado -> lease vencido nao reenvia ---
# (0) Pre-condicao fail-closed: sem a 20261011155946 (envio para grupo) a migration
# aborta ANTES de qualquer alteracao (senao o claim reescrito leria objetos que nao existem).
post_started_migration="$repo_root/supabase/migrations/20261111160000_outbound_post_started.sql"
claim_md5_before="$(psql_test -Atqc "SELECT md5(pg_get_functiondef(p.oid)) FROM pg_proc p WHERE p.proname='claim_outbound_message' AND p.pronamespace='public'::regnamespace;")"
if precond_out="$(psql_test < "$post_started_migration" 2>&1)"; then
  fail 'a migration PD-79 passou sem a 20261011155946 aplicada'
fi
grep -q 'outbound_post_started_requires_20261011155946' <<<"$precond_out" \
  || fail "a migration PD-79 falhou por outro motivo: $precond_out"
precond_after="$(psql_test -Atqc "SELECT (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='messages' AND column_name='delivery_post_started_at') || '|' || (SELECT count(*) FROM pg_proc WHERE proname='mark_outbound_post_started') || '|' || (SELECT md5(pg_get_functiondef(p.oid)) FROM pg_proc p WHERE p.proname='claim_outbound_message' AND p.pronamespace='public'::regnamespace);")"
[[ "$precond_after" = "0|0|$claim_md5_before" ]] \
  || fail "a migration PD-79 abortada deixou rastro: $precond_after"

# O harness monta um schema MINIMO. A migration abaixo reescreve claim_outbound_message
# sobre a versao vigente na main (20261011155946, envio para GRUPO), que le
# whatsapp_groups e messages.whatsapp_group_id; espelha-se aqui so o que o claim usa.
psql_test >/dev/null <<'SQL'
CREATE TABLE public.whatsapp_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id text NOT NULL,
  whatsapp_connection_id uuid REFERENCES public.whatsapp_connections(id)
);
ALTER TABLE public.messages ADD COLUMN whatsapp_group_id uuid
  REFERENCES public.whatsapp_groups(id) ON DELETE SET NULL;
GRANT ALL ON public.whatsapp_groups TO service_role;
INSERT INTO public.whatsapp_groups(id,group_id,whatsapp_connection_id) VALUES
 ('70000000-0000-0000-0000-000000000001','120363000000000000@g.us','40000000-0000-0000-0000-000000000001');
SQL
psql_test < "$post_started_migration" >/dev/null

anon_role="BEGIN; SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.role','anon',true);"
psql_sr() { psql_test -At -c "$service_role $1 COMMIT;" | grep -vx -e 'COMMIT' -e 'service_role' | tail -1; }
uuid_line() { grep -E '^[0-9a-f-]{36}\|' <<<"$1" | tail -1; }

# (1) coluna aditiva + ACL: so service_role marca; authenticated/anon negados.
mark_acl_proof="$(psql_test -Atqc "SELECT (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='messages' AND column_name='delivery_post_started_at' AND data_type='timestamp with time zone') || '|' || has_function_privilege('service_role','public.mark_outbound_post_started(uuid,uuid)','EXECUTE') || '|' || has_function_privilege('authenticated','public.mark_outbound_post_started(uuid,uuid)','EXECUTE') || '|' || has_function_privilege('anon','public.mark_outbound_post_started(uuid,uuid)','EXECUTE');")"
[[ "$mark_acl_proof" = '1|true|false|false' ]] || fail "coluna/ACL do mark inesperada: $mark_acl_proof"
expect_failure 'permission denied for function mark_outbound_post_started' "$agent_one SELECT public.mark_outbound_post_started('60000000-0000-0000-0000-0000000000d1',gen_random_uuid()); COMMIT;"
expect_failure 'permission denied for function mark_outbound_post_started' "$anon_role SELECT public.mark_outbound_post_started('60000000-0000-0000-0000-0000000000d1',gen_random_uuid()); COMMIT;"

# (2) lease vence ANTES do POST: marcar e recusado, o POST nao inicia, retomada permitida.
mark_a_setup="$(psql_test -At <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
SELECT public.enqueue_outbound_message('50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-0000000000d1','pd79-a','text',NULL,NULL,NULL);
COMMIT;
BEGIN;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role','service_role',true);
CREATE TEMP TABLE a_lease AS SELECT * FROM public.claim_outbound_message(
  (SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d1'),
  '10000000-0000-0000-0000-000000000001','edge-mark-a1',30
);
UPDATE public.messages
SET delivery_claimed_at=statement_timestamp()-interval '60 seconds',
    delivery_claim_expires_at=statement_timestamp()-interval '30 seconds'
WHERE id=(SELECT message_id FROM a_lease);
SELECT (SELECT message_id FROM a_lease) || '|' || (SELECT claim_token FROM a_lease);
COMMIT;
SQL
)"
mark_a="$(uuid_line "$mark_a_setup")"
[[ "$mark_a" =~ ^([0-9a-f-]{36})\|([0-9a-f-]{36})$ ]] || fail "setup mark-A inesperado: $mark_a"
mark_a_id="${BASH_REMATCH[1]}"; mark_a_token="${BASH_REMATCH[2]}"
expect_failure 'delivery_claim_expired' "$service_role SELECT public.mark_outbound_post_started('$mark_a_id','$mark_a_token'); COMMIT;"
mark_a_state="$(psql_sr "SELECT (SELECT count(*) FROM public.claim_outbound_message('$mark_a_id','10000000-0000-0000-0000-000000000001','edge-mark-a2',90)) || '|' || (SELECT delivery_post_started_at IS NULL FROM public.messages WHERE id='$mark_a_id');")"
[[ "$mark_a_state" = '1|true' ]] || fail "retomada de lease vencido sem POST iniciado: $mark_a_state"

# (3) lease vence DEPOIS do POST: o claim RECUSA reivindicar (resultado ambiguo).
mark_b_setup="$(psql_test -At <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
SELECT public.enqueue_outbound_message('50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-0000000000d2','pd79-b','text',NULL,NULL,NULL);
COMMIT;
BEGIN;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role','service_role',true);
CREATE TEMP TABLE b_lease AS SELECT * FROM public.claim_outbound_message(
  (SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d2'),
  '10000000-0000-0000-0000-000000000001','edge-mark-b1',90
);
CREATE TEMP TABLE b_mark AS SELECT * FROM public.mark_outbound_post_started(
  (SELECT message_id FROM b_lease),(SELECT claim_token FROM b_lease)
);
SELECT (SELECT message_id FROM b_lease) || '|' || (SELECT claim_token FROM b_lease) || '|' ||
  ((SELECT delivery_post_started_at FROM b_mark) IS NOT NULL)::text;
COMMIT;
SQL
)"
mark_b="$(uuid_line "$mark_b_setup")"
[[ "$mark_b" =~ ^([0-9a-f-]{36})\|([0-9a-f-]{36})\|true$ ]] || fail "mark-B nao carimbou o POST iniciado: $mark_b"
mark_b_state="$(psql_sr "UPDATE public.messages SET delivery_claimed_at=statement_timestamp()-interval '300 seconds', delivery_claim_expires_at=statement_timestamp()-interval '240 seconds' WHERE client_message_id='60000000-0000-0000-0000-0000000000d2'; SELECT (SELECT count(*) FROM public.claim_outbound_message((SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d2'),'10000000-0000-0000-0000-000000000001','edge-mark-b2',90)) || '|' || (SELECT delivery_post_started_at IS NOT NULL FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d2') || '|' || (SELECT delivery_claim_token IS NOT NULL FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d2');")"
[[ "$mark_b_state" = '0|true|true' ]] || fail "POST iniciado com lease vencido foi reivindicado de novo: $mark_b_state"
mark_b_resolve="$(psql_sr "SELECT (public.fail_outbound_message((SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d2'),(SELECT delivery_claim_token FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d2'),false)).status;")"
[[ "$mark_b_resolve" = 'failed' ]] || fail "resolucao do ambiguo nao virou failed: $mark_b_resolve"
mark_b_final="$(psql_sr "SELECT (SELECT status FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d2') || '|' || (SELECT count(*) FROM public.claim_outbound_message((SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d2'),'10000000-0000-0000-0000-000000000001','edge-mark-b3',90));")"
[[ "$mark_b_final" = 'failed|0' ]] || fail "ambiguo resolvido continua reivindicavel: $mark_b_final"

# (4) fencing: token errado/nulo e recusado; repetir com o mesmo token e idempotente.
mark_c_setup="$(psql_test -At <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
SELECT public.enqueue_outbound_message('50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-0000000000d3','pd79-c','text',NULL,NULL,NULL);
COMMIT;
BEGIN;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role','service_role',true);
CREATE TEMP TABLE c_lease AS SELECT * FROM public.claim_outbound_message(
  (SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d3'),
  '10000000-0000-0000-0000-000000000001','edge-mark-c1',90
);
SELECT (SELECT message_id FROM c_lease) || '|' || (SELECT claim_token FROM c_lease);
COMMIT;
SQL
)"
mark_c="$(uuid_line "$mark_c_setup")"
[[ "$mark_c" =~ ^([0-9a-f-]{36})\|([0-9a-f-]{36})$ ]] || fail "setup mark-C inesperado: $mark_c"
mark_c_id="${BASH_REMATCH[1]}"; mark_c_token="${BASH_REMATCH[2]}"
expect_failure 'outbound_delivery_claim_conflict' "$service_role SELECT public.mark_outbound_post_started('$mark_c_id',gen_random_uuid()); COMMIT;"
expect_failure 'invalid_delivery_post_mark' "$service_role SELECT public.mark_outbound_post_started('$mark_c_id',NULL); COMMIT;"
mark_c_idem="$(psql_sr "CREATE TEMP TABLE c_one AS SELECT * FROM public.mark_outbound_post_started('$mark_c_id','$mark_c_token'); CREATE TEMP TABLE c_two AS SELECT * FROM public.mark_outbound_post_started('$mark_c_id','$mark_c_token'); SELECT ((SELECT delivery_post_started_at FROM c_one) IS NOT NULL)::text || '|' || ((SELECT delivery_post_started_at FROM c_one)=(SELECT delivery_post_started_at FROM c_two))::text;")"
[[ "$mark_c_idem" = 'true|true' ]] || fail "mark idempotente com o mesmo token: $mark_c_idem"
expect_failure 'message_delivery_internal_fields_forbidden' "$agent_one UPDATE public.messages SET delivery_post_started_at=statement_timestamp() WHERE client_message_id='60000000-0000-0000-0000-0000000000d3'; COMMIT;"

# (5) sem efeito colateral: marcar o POST nao impede o complete normal.
mark_d_setup="$(psql_test -At <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
SELECT public.enqueue_outbound_message('50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-0000000000d4','pd79-d','text',NULL,NULL,NULL);
COMMIT;
BEGIN;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role','service_role',true);
CREATE TEMP TABLE d_lease AS SELECT * FROM public.claim_outbound_message(
  (SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d4'),
  '10000000-0000-0000-0000-000000000001','edge-mark-d1',90
);
SELECT (public.mark_outbound_post_started((SELECT message_id FROM d_lease),(SELECT claim_token FROM d_lease))).delivery_post_started_at IS NOT NULL;
CREATE TEMP TABLE d_done AS SELECT (public.complete_outbound_message((SELECT message_id FROM d_lease),(SELECT claim_token FROM d_lease),'pd79-ext-1','sent')).*;
SELECT (SELECT status FROM d_done) || '|' || (SELECT external_id FROM d_done);
COMMIT;
SQL
)"
[[ "$(grep -E '^sent\|' <<<"$mark_d_setup" | tail -1)" = 'sent|pd79-ext-1' ]] || fail "complete apos mark: $mark_d_setup"

# (6) envio para GRUPO (20261011155946) segue funcionando depois do CREATE OR REPLACE do
# claim: destino = JID do grupo; com POST iniciado + lease vencido tambem NAO reenvia;
# sem carimbo, lease vencido continua retomavel.
psql_test >/dev/null <<'SQL'
INSERT INTO public.messages(whatsapp_group_id,client_message_id,agent_id,sender,content,message_type,status) VALUES
 ('70000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-0000000000d5','10000000-0000-0000-0000-000000000001','agent','pd79-grupo-a','text','sending'),
 ('70000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-0000000000d6','10000000-0000-0000-0000-000000000001','agent','pd79-grupo-b','text','sending');
SQL
group_dest="$(psql_sr "SELECT contact_phone FROM public.claim_outbound_message((SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d5'),'10000000-0000-0000-0000-000000000001','edge-grp-a1',90);")"
[[ "$group_dest" = '120363000000000000@g.us' ]] || fail "claim de grupo perdeu o destino JID: $group_dest"
group_mark="$(psql_sr "SELECT (public.mark_outbound_post_started(id,delivery_claim_token)).delivery_post_started_at IS NOT NULL FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d5';")"
[[ "$group_mark" = 't' ]] || fail "mark de mensagem de grupo: $group_mark"
group_ambiguous="$(psql_sr "UPDATE public.messages SET delivery_claimed_at=statement_timestamp()-interval '300 seconds', delivery_claim_expires_at=statement_timestamp()-interval '240 seconds' WHERE client_message_id='60000000-0000-0000-0000-0000000000d5'; SELECT count(*) FROM public.claim_outbound_message((SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d5'),'10000000-0000-0000-0000-000000000001','edge-grp-a2',90);")"
[[ "$group_ambiguous" = '0' ]] || fail "grupo com POST iniciado e lease vencido foi reivindicado de novo: $group_ambiguous"
group_resume="$(psql_sr "SELECT count(*) FROM public.claim_outbound_message((SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d6'),'10000000-0000-0000-0000-000000000001','edge-grp-b1',90);")"
[[ "$group_resume" = '1' ]] || fail "primeiro claim de grupo sem carimbo: $group_resume"
group_resume2="$(psql_sr "UPDATE public.messages SET delivery_claimed_at=statement_timestamp()-interval '300 seconds', delivery_claim_expires_at=statement_timestamp()-interval '240 seconds' WHERE client_message_id='60000000-0000-0000-0000-0000000000d6'; SELECT count(*) FROM public.claim_outbound_message((SELECT id FROM public.messages WHERE client_message_id='60000000-0000-0000-0000-0000000000d6'),'10000000-0000-0000-0000-000000000001','edge-grp-b2',90);")"
[[ "$group_resume2" = '1' ]] || fail "grupo sem carimbo com lease vencido deixou de ser retomavel: $group_resume2"

runtime_proof="$(psql_test -At < "$repo_root/scripts/db-audit/message-delivery-phase1-runtime.sql")"
RUNTIME_PROOF="$runtime_proof" node --input-type=module <<'NODE'
const proof = JSON.parse(process.env.RUNTIME_PROOF);
const ok = proof.server_major === 17
  && proof.database === 'postgres'
  && proof.message_column_count === 8
  && proof.closure_column_count === 1
  && proof.event_column_count === 1
  && proof.column_contract_count === 10
  && proof.validated_constraint_count === 4
  && proof.index_count === 4
  && proof.function_count === 10
  && proof.safe_api_function_count === 7
  && proof.internal_guard_function_count === 3
  && proof.internal_guard_trigger_count === 3
  && proof.trusted_owner_function_count === 10
  && proof.function_name_collision_count === 0
  && proof.trigger_name_collision_count === 0
  && proof.constraint_name_collision_count === 0
  && proof.service_role_inherits_authenticated === false
  && proof.authenticated_enqueue_effective === true
  && proof.authenticated_enqueue_direct === true
  && proof.authenticated_rich_enqueue_effective === true
  && proof.authenticated_rich_enqueue_direct === true
  && proof.authenticated_close_effective === true
  && proof.authenticated_close_direct === true
  && proof.service_enqueue_effective === false
  && proof.service_enqueue_direct === false
  && proof.service_rich_enqueue_effective === false
  && proof.service_rich_enqueue_direct === false
  && proof.service_close_effective === true
  && proof.service_close_direct === true
  && proof.authenticated_privileged_delivery === false
  && proof.authenticated_internal_guard_execute === false
  && proof.anon_any_execute === false
  && proof.service_delivery_effective_count === 4
  && proof.service_delivery_direct_count === 4
  && proof.service_mark_effective === true
  && proof.service_mark_direct === true
  && proof.service_internal_guard_execute === false
  && proof.service_internal_guard_direct_count === 0
  && proof.custom_guc_reference_count === 0
  && proof.definition_sha256 === '1ecc1a846f5b76aac03ab22c8298ccb9206fbc20f48c4b006e737f6074425c6c'
  && proof.constraint_definition_sha256 === '3a7b8480becb1fc422677195037169803648f8041c0f64515d3b9e885b2dad55'
  && proof.index_definition_sha256 === '1df306fd2981d1ee83aab373764a87cefdcfd474ac0e3b2023bedd9be046e976'
  && proof.trigger_definition_sha256 === '66ea750c2101611aac2a3eaf9de8e08ef01df4fe9fc1975791f35dafe1c83498'
  && /^[a-f0-9]{64}$/.test(proof.runtime_sha256 ?? '');
if (!ok) {
  console.error(`runtime proof inesperado: ${JSON.stringify(proof)}`);
  process.exit(1);
}
console.log(`definition_sha256=${proof.definition_sha256}`);
NODE

printf '[OK] Message delivery phase 1: authz, structural contracts, token-bound replay, expired leases, concurrency, rollback and compatibility validated on PostgreSQL 17.\n'
