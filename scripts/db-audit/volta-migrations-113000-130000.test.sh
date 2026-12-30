#!/usr/bin/env bash
# Ida e volta das duas migrations com banco (20261229113000 e 20261229130000):
#   - a ida aplica as duas sobre a estrutura real (sem dado) e muda funcoes, acessos e coluna;
#   - cada desfazer de supabase/volta/ devolve o que a migration dele acrescentou;
#   - ao fim da volta, funcoes, acessos, coluna e tabela voltam a ser os do original.
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261229113000_acompanhamento_pesquisa_e_automacao_por_etiqueta.sql"
por_conversa="$repo_root/supabase/migrations/20261229130000_automacao_uma_vez_por_conversa.sql"
volta113000="$repo_root/supabase/volta/20261229113000_acompanhamento_pesquisa_e_automacao_por_etiqueta.volta.sql"
volta130000="$repo_root/supabase/volta/20261229130000_automacao_uma_vez_por_conversa.volta.sql"
postgres_image="${ENCERRAMENTO_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-volta-test-$$"
cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-volta-test-[0-9]+$ ]]; then docker rm -f -v "$container_name" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT INT TERM
fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
psql_in() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 --set=client_min_messages=error -U postgres -d postgres "$@"; }

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
for f in "$migration" "$por_conversa" "$volta113000" "$volta130000"; do [[ -f "$f" ]] || fail "nao encontrado: $f"; done
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null
ready=0
for _ in $(seq 1 90); do
  if docker exec "$container_name" pg_isready -q -h 127.0.0.1 -U postgres; then ready=1; break; fi
  sleep 1
done
(( ready == 1 )) || fail 'PostgreSQL nao ficou pronto'

psql_in <<'SQL'
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.role', true), '') $$;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
INSERT INTO auth.users VALUES ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');
CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid UNIQUE, name text);
CREATE TABLE public.queues (id uuid PRIMARY KEY, name text);
CREATE TABLE public.contacts (id uuid PRIMARY KEY, name text, phone text UNIQUE, assigned_to uuid, queue_id uuid, deleted_at timestamptz, tags text[], whatsapp_connection_id uuid, conversation_status text DEFAULT 'open', updated_at timestamptz);
CREATE TABLE public.user_roles (user_id uuid, role text);
CREATE TABLE public.conversation_closures (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid, closed_by uuid, close_reason text, created_at timestamptz DEFAULT now());
CREATE TABLE public.followup_sequences (id uuid PRIMARY KEY, name text, trigger_event text, is_active boolean);
CREATE TABLE public.followup_steps (sequence_id uuid, step_order int, delay_hours int, is_active boolean);
CREATE TABLE public.followup_executions (sequence_id uuid, contact_id uuid, current_step int, status text, started_at timestamptz, next_step_at timestamptz);
CREATE TABLE public.csat_auto_config (id uuid DEFAULT gen_random_uuid(), is_enabled boolean, delay_minutes int, message_template text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE public.csat_surveys (contact_id uuid, agent_id uuid, conversation_id uuid UNIQUE, conversation_resolved_at timestamptz, status text, send_at timestamptz, message_text text);
CREATE TABLE public.automations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, is_active boolean, trigger_type text, trigger_config jsonb, actions jsonb, last_triggered_at timestamptz, trigger_count int DEFAULT 0, created_at timestamptz DEFAULT now());
CREATE TABLE public.messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid, whatsapp_connection_id uuid, sender text, content text, message_type text, status text, client_message_id uuid);
CREATE TABLE public.automation_executions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), automation_id uuid, contact_id uuid, trigger_type text, event_key text, matched_keyword text, actions_planned jsonb, actions_applied jsonb, actions_skipped jsonb, created_at timestamptz DEFAULT now(), UNIQUE (automation_id, event_key));
CREATE TABLE public.notifications (user_id uuid, title text, message text, type text, metadata jsonb, dedupe_key text);
CREATE UNIQUE INDEX ux_notifications_user_dedupe_key ON public.notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE FUNCTION public.run_automation_time_inactive() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION public.run_automation_time_inactive_tick() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
REVOKE ALL ON FUNCTION public.run_automation_time_inactive_tick() FROM PUBLIC;
CREATE FUNCTION public.close_conversation_atomic(p_contact_id uuid, p_operation_id uuid, p_reason text, p_outcome text, p_class text, p_notes text)
RETURNS void LANGUAGE sql SECURITY DEFINER AS $$
  INSERT INTO public.conversation_closures (contact_id, closed_by, close_reason)
  VALUES (p_contact_id, (SELECT id FROM public.profiles WHERE user_id = auth.uid()), p_reason);
  UPDATE public.contacts SET conversation_status = 'resolved' WHERE id = p_contact_id $$;
CREATE FUNCTION public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
  AS $$ SELECT EXISTS (SELECT 1 FROM public.contacts c JOIN public.profiles p ON p.id = c.assigned_to WHERE c.id = _contact_id AND p.user_id = _user_id) $$;
INSERT INTO public.profiles VALUES ('aa000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Atende'),
  ('bb000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Nao atende');
INSERT INTO public.followup_sequences VALUES ('5e000000-0000-0000-0000-000000000001', 'Pos-venda', 'ticket_resolved', true);
INSERT INTO public.followup_steps VALUES ('5e000000-0000-0000-0000-000000000001', 1, 24, true);
INSERT INTO public.csat_auto_config (is_enabled, delay_minutes) VALUES (true, 5);
INSERT INTO public.user_roles VALUES ('22222222-2222-2222-2222-222222222222', 'admin');
INSERT INTO public.automations (name, is_active, trigger_type, trigger_config, actions) VALUES
  ('encerra', true, 'tag_added', '{"tag_id":"Resolvido"}', '[{"type":"close_conversation","config":{"reason":"resolved"}}]'),
  ('mensagem', true, 'tag_added', '{"tag_id":"lead"}', '[{"type":"send_message","config":{"message":"Ola"}}]'),
  ('falha', true, 'tag_added', '{"tag_id":"falha"}', '[{"type":"nao_existe","config":{}}]'),
  ('para', true, 'tag_added', '{"tag_id":"para"}', '{"nao":"e lista"}'),
  ('desligada', false, 'tag_added', '{"tag_id":"desligada"}', '[]');
SQL

# O executor vigente antes da 20261229130000: a volta tem de trazer esta versao de volta.
executor="$repo_root/supabase/migrations/20261205170000_l05_l06_executores_automacao_followup.sql"
awk '/^CREATE OR REPLACE FUNCTION public[.]run_automations[(]/ { dentro = 1 } dentro { print } dentro && /^[$](function)?[$];/ { exit }' "$executor" | psql_in

foto() {
  psql_in <<'FOTO'
SELECT string_agg(assinatura, ' | ' ORDER BY assinatura) FROM (
  SELECT 'F:' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' || coalesce(':' || array_to_string(p.proacl, ','), '') AS assinatura
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'
  UNION ALL
  SELECT 'C:' || table_name || '.' || column_name FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'automation_executions'
  UNION ALL
  SELECT 'T:' || c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname = 'automation_tag_events') s;
FOTO
}

antes="$(foto)"
psql_in < "$migration" || fail '113000 nao aplicou'
psql_in < "$por_conversa" || fail '130000 nao aplicou'
depois_ida="$(foto)"
psql_in < "$volta130000" || fail 'a volta da 130000 nao aplicou'
psql_in < "$volta113000" || fail 'a volta da 113000 nao aplicou'
depois_volta="$(foto)"

if [[ "$antes" == "$depois_ida" ]]; then fail 'a ida nao mudou nada'; fi
if [[ "$antes" != "$depois_volta" ]]; then
  printf '[FAIL] a volta nao devolveu o original\n  antes:  %s\n  depois: %s\n' "$antes" "$depois_volta" >&2
  exit 1
fi
printf '[PASS] desfazer devolve a estrutura do original (funcoes, acessos, coluna e tabela)\n'
printf '[OK] ida e volta de 20261229113000 + 20261229130000 verificadas\n'
