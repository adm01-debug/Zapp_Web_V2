#!/usr/bin/env bash
set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
migration="$repo_root/supabase/migrations/20260911140000_harden_talkx_campaign_state_transitions.sql"
forward_hardening_migration="$repo_root/supabase/migrations/20260911160000_harden_talkx_campaign_insert_and_draft_delete.sql"
outcome_counter_migration="$repo_root/supabase/migrations/20260911190000_account_for_talkx_unknown_provider_outcomes.sql"
schedule_timezone_migration="$repo_root/supabase/migrations/20260911200000_persist_talkx_schedule_timezone.sql"
postgres_image="${TALKX_CAMPAIGN_STATE_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="talkx-campaign-state-test-$$"
test_password="talkx_campaign_state_test_only"

cleanup() { docker rm -f -v "$container_name" >/dev/null 2>&1 || true; }
trap cleanup EXIT
fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
psql_test() { docker exec -i "$container_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }

start_postgres() {
  # GitHub-hosted runners can occasionally report PostgreSQL ready one instant
  # before its container restarts. Require two successful probes and retry only
  # the disposable bootstrap; a SQL/assertion failure is never retried.
  for attempt in 1 2 3; do
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
    if ! docker run -d --name "$container_name" -e POSTGRES_PASSWORD="$test_password" "$postgres_image" >/dev/null; then
      printf 'WARN: PostgreSQL container failed to start (attempt %s/3)\n' "$attempt" >&2
      continue
    fi
    for _ in $(seq 1 15); do
      if docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
        sleep 1
        if docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
          return 0
        fi
      fi
      sleep 1
    done
    printf 'WARN: PostgreSQL bootstrap was not stable (attempt %s/3)\n' "$attempt" >&2
    docker ps -a --filter "name=^/${container_name}$" --format 'talkx-test-container {{.Status}}' >&2 || true
    docker logs "$container_name" >&2 || true
  done
  return 1
}

start_postgres || fail 'PostgreSQL de teste não iniciou'

psql_test >/dev/null <<'SQL'
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), current_user) $$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $guard$; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if; end $guard$; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end $guard$; end if; end $guard$;
GRANT USAGE ON SCHEMA auth TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.role() TO authenticated, service_role;

CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid NOT NULL UNIQUE, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role text NOT NULL,
  UNIQUE (user_id, role)
);
CREATE TABLE public.talkx_campaigns (
  id uuid PRIMARY KEY, created_by uuid, status text NOT NULL DEFAULT 'draft', scheduled_at timestamptz,
  total_recipients integer NOT NULL DEFAULT 0, sent_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0, delivered_count integer NOT NULL DEFAULT 0,
  outcome_unknown_count integer NOT NULL DEFAULT 0, replied_count integer NOT NULL DEFAULT 0,
  message_template text NOT NULL DEFAULT 'Olá', media_url text,
  send_window_start time, send_window_end time, business_hours_only boolean NOT NULL DEFAULT false,
  -- X014: colunas que o gatilho vigente (worker lease) referencia.
  worker_id text, worker_lease_expires_at timestamptz,
  started_at timestamptz, completed_at timestamptz, updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE TABLE public.contacts (id uuid PRIMARY KEY, visible boolean NOT NULL DEFAULT true);
CREATE TABLE public.talkx_recipients (campaign_id uuid NOT NULL REFERENCES public.talkx_campaigns(id) ON DELETE CASCADE, contact_id uuid NOT NULL REFERENCES public.contacts(id), status text NOT NULL DEFAULT 'pending', UNIQUE (campaign_id, contact_id));
-- X014: objetos que a migration de role gates cria/ajusta.
CREATE TABLE public.talkx_settings (key text PRIMARY KEY, value jsonb NOT NULL);
CREATE TABLE public.talkx_blacklist (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
CREATE TABLE public.talkx_links (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id uuid);
CREATE TABLE public.talkx_link_clicks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), link_id uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.talkx_campaigns, public.talkx_recipients TO authenticated, service_role;
-- X014: portao de papel (mesma forma da funcao real: SECURITY DEFINER sobre user_roles).
CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('admin', 'supervisor')
  )
$$;
CREATE FUNCTION public.is_contact_visible_to_user(uuid, uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT visible FROM public.contacts WHERE id = $1 $$;

INSERT INTO public.profiles (id, user_id) VALUES ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001');
-- X014: o dono passa a ser admin (criar/agendar/alterar exige papel).
INSERT INTO public.user_roles (user_id, role) VALUES ('20000000-0000-0000-0000-000000000001', 'admin');
INSERT INTO public.contacts (id) VALUES ('30000000-0000-0000-0000-000000000001');
INSERT INTO public.talkx_campaigns (id, created_by, status) VALUES ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'draft');
SQL

psql_test < "$migration" >/dev/null
psql_test < "$forward_hardening_migration" >/dev/null
psql_test < "$outcome_counter_migration" >/dev/null
psql_test < "$schedule_timezone_migration" >/dev/null

# X014: o gatilho vigente (worker lease) passa a recusar `scheduled` sem papel e as
# RPCs de rascunho passam a exigir admin/supervisor.
role_gates_migration="$repo_root/supabase/migrations/20261002381230_talkx_role_gates.sql"
[[ -f "$role_gates_migration" ]] || fail 'migration da X014 não existe'
psql_test < "$role_gates_migration" >/dev/null

owner_session="SET ROLE authenticated; SET request.jwt.claim.role='authenticated'; SET request.jwt.claim.sub='20000000-0000-0000-0000-000000000001';"
service_session="SET ROLE service_role; SET request.jwt.claim.role='service_role';"
campaign_id="40000000-0000-0000-0000-000000000001"
contact_id="30000000-0000-0000-0000-000000000001"

direct_recipient="$(psql_test -v VERBOSITY=verbose -c "$owner_session INSERT INTO public.talkx_recipients(campaign_id, contact_id) VALUES ('$campaign_id', '$contact_id');" 2>&1 || true)"
[[ "$direct_recipient" == *talkx_recipient_snapshot_required* ]] || fail 'insert direto de destinatário foi aceito'

direct_count="$(psql_test -v VERBOSITY=verbose -c "$owner_session UPDATE public.talkx_campaigns SET total_recipients=99 WHERE id='$campaign_id';" 2>&1 || true)"
[[ "$direct_count" == *talkx_recipient_count_managed* ]] || fail 'contador de audiência foi alterado diretamente'

direct_unknown_count="$(psql_test -v VERBOSITY=verbose -c "$owner_session UPDATE public.talkx_campaigns SET outcome_unknown_count=99 WHERE id='$campaign_id';" 2>&1 || true)"
[[ "$direct_unknown_count" == *talkx_delivery_state_managed_by_worker* ]] || fail 'contador de resultado ambíguo foi alterado diretamente'

sending="$(psql_test -v VERBOSITY=verbose -c "$owner_session UPDATE public.talkx_campaigns SET status='sending' WHERE id='$campaign_id';" 2>&1 || true)"
[[ "$sending" == *talkx_campaign_transition_denied* ]] || fail 'navegador conseguiu iniciar campanha diretamente'

psql_test >/dev/null <<SQL
$owner_session
INSERT INTO public.talkx_campaigns (id, created_by, status)
VALUES ('40000000-0000-0000-0000-000000000098', '10000000-0000-0000-0000-000000000001', 'draft');
SQL
[[ "$(psql_test -Atqc "SELECT status || ':' || schedule_timezone FROM public.talkx_campaigns WHERE id='40000000-0000-0000-0000-000000000098'")" == 'draft:America/Sao_Paulo' ]] || fail 'insert autenticado de draft não preservou o estado permitido ou o fuso padrão'

fabricated_insert="$(psql_test -v VERBOSITY=verbose -c "$owner_session INSERT INTO public.talkx_campaigns (id, created_by, status, total_recipients, sent_count) VALUES ('40000000-0000-0000-0000-000000000099', '10000000-0000-0000-0000-000000000001', 'sending', 99, 99);" 2>&1 || true)"
[[ "$fabricated_insert" == *talkx_campaign_insert_must_be_draft* ]] || fail 'insert autenticado fabricou estado de entrega'

unscheduled="$(psql_test -v VERBOSITY=verbose -c "$owner_session UPDATE public.talkx_campaigns SET status='scheduled' WHERE id='$campaign_id';" 2>&1 || true)"
[[ "$unscheduled" == *talkx_schedule_requires_audience_and_timestamp* ]] || fail 'agendamento sem instante/audiência foi aceito'

invalid_timezone="$(psql_test -v VERBOSITY=verbose -c "$owner_session UPDATE public.talkx_campaigns SET schedule_timezone='Mars/Olympus' WHERE id='$campaign_id';" 2>&1 || true)"
[[ "$invalid_timezone" == *talkx_campaigns_schedule_timezone_valid* ]] || fail 'fuso IANA inválido foi aceito'

inverted_window="$(psql_test -v VERBOSITY=verbose -c "$owner_session UPDATE public.talkx_campaigns SET send_window_start='18:00', send_window_end='08:00' WHERE id='$campaign_id';" 2>&1 || true)"
[[ "$inverted_window" == *talkx_campaigns_send_window_valid* ]] || fail 'janela invertida foi aceita'

psql_test >/dev/null <<SQL
$owner_session
SELECT public.replace_talkx_draft_recipients('$campaign_id', ARRAY['$contact_id'::uuid]);
SELECT public.replace_talkx_draft_recipients('$campaign_id', ARRAY['$contact_id'::uuid]);
UPDATE public.talkx_campaigns SET status='scheduled', scheduled_at=statement_timestamp() + interval '1 day', schedule_timezone='America/New_York' WHERE id='$campaign_id';
SQL
[[ "$(psql_test -Atqc "SELECT c.status || ':' || c.total_recipients || ':' || count(r.contact_id) FROM public.talkx_campaigns c LEFT JOIN public.talkx_recipients r ON r.campaign_id=c.id WHERE c.id='$campaign_id' GROUP BY c.id")" == 'scheduled:1:1' ]] || fail 'RPC não atualizou snapshot agendado de forma atômica'

psql_test >/dev/null <<SQL
$owner_session
UPDATE public.talkx_campaigns SET status='draft' WHERE id='$campaign_id';
DELETE FROM public.talkx_campaigns WHERE id='$campaign_id';
SQL
[[ "$(psql_test -Atqc "SELECT count(*) FROM public.talkx_recipients WHERE campaign_id='$campaign_id'")" == '0' ]] || fail 'delete autorizado de draft não fez cascade de recipients'

psql_test >/dev/null <<'SQL'
INSERT INTO public.talkx_campaigns (id, created_by, status) VALUES
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'draft'),
  ('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'draft');
SQL

psql_test >/dev/null <<SQL
$service_session
UPDATE public.talkx_campaigns SET status='sending', started_at=statement_timestamp(), sent_count=1 WHERE id='40000000-0000-0000-0000-000000000002';
SQL
[[ "$(psql_test -Atqc "SELECT status || ':' || sent_count FROM public.talkx_campaigns WHERE id='40000000-0000-0000-0000-000000000002'")" == 'sending:1' ]] || fail 'worker service_role não conseguiu atualizar entrega'

psql_test >/dev/null <<SQL
$service_session
DELETE FROM public.talkx_campaigns WHERE id='40000000-0000-0000-0000-000000000003';
SQL
[[ "$(psql_test -Atqc "SELECT count(*) FROM public.talkx_campaigns WHERE id='40000000-0000-0000-0000-000000000003'")" == '0' ]] || fail 'delete service_role foi convertido em no-op pelo trigger'

printf 'PASS: Talk X blocks browser-managed delivery state, preserves permitted draft CRUD, and requires atomic recipient snapshots\n'
