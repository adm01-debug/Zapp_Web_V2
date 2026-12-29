#!/usr/bin/env bash
# Contrato do que acontece depois do encerramento (20261229113000):
#   - a sequencia de acompanhamento comeca quando encerra quem atende, uma rotina ou uma automacao;
#   - spam, duplicada, transferida, sem resposta e inatividade nao comecam sequencia nem pesquisa;
#   - a pesquisa de satisfacao so sai quando uma pessoa resolveu;
#   - falha na sequencia nao impede o encerramento e avisa quem encerrou.
# Tabelas e papeis abaixo sao o minimo que as tres funcoes leem e gravam; as funcoes vem da migration.
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261229113000_acompanhamento_e_pesquisa_no_encerramento.sql"
postgres_image="${ENCERRAMENTO_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-encerramento-test-$$"
cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-encerramento-test-[0-9]+$ ]]; then docker rm -f -v "$container_name" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT INT TERM
fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
psql_in() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"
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
CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid UNIQUE, name text);
CREATE TABLE public.queues (id uuid PRIMARY KEY, name text);
CREATE TABLE public.contacts (id uuid PRIMARY KEY, name text, assigned_to uuid, queue_id uuid, deleted_at timestamptz);
CREATE TABLE public.conversation_closures (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid, closed_by uuid, close_reason text, created_at timestamptz DEFAULT now());
CREATE TABLE public.followup_sequences (id uuid PRIMARY KEY, name text, trigger_event text, is_active boolean);
CREATE TABLE public.followup_steps (sequence_id uuid, step_order int, delay_hours int, is_active boolean);
CREATE TABLE public.followup_executions (sequence_id uuid, contact_id uuid, current_step int, status text, started_at timestamptz, next_step_at timestamptz);
CREATE TABLE public.csat_auto_config (id uuid DEFAULT gen_random_uuid(), is_enabled boolean, delay_minutes int, message_template text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE public.csat_surveys (contact_id uuid, agent_id uuid, conversation_id uuid UNIQUE, conversation_resolved_at timestamptz, status text, send_at timestamptz, message_text text);
CREATE TABLE public.notifications (user_id uuid, title text, message text, type text, metadata jsonb, dedupe_key text);
CREATE FUNCTION public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
  AS $$ SELECT EXISTS (SELECT 1 FROM public.contacts c JOIN public.profiles p ON p.id = c.assigned_to WHERE c.id = _contact_id AND p.user_id = _user_id) $$;
INSERT INTO public.profiles VALUES ('aa000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Atende'),
  ('bb000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Nao atende');
INSERT INTO public.followup_sequences VALUES ('5e000000-0000-0000-0000-000000000001', 'Pos-venda', 'ticket_resolved', true);
INSERT INTO public.followup_steps VALUES ('5e000000-0000-0000-0000-000000000001', 1, 24, true);
INSERT INTO public.csat_auto_config (is_enabled, delay_minutes) VALUES (true, 5);
SQL
psql_in < "$migration"
psql_in < "$migration" # reaplicavel
psql_in <<'SQL'
CREATE TRIGGER trg_enroll_followup_on_close AFTER INSERT ON public.conversation_closures FOR EACH ROW EXECUTE FUNCTION public.trg_enroll_followup_on_close();
CREATE TRIGGER trg_enqueue_csat_on_closure AFTER INSERT ON public.conversation_closures FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_csat_on_closure();
-- Encerra como close_conversation_atomic grava: autor so quando ha pessoa logada.
CREATE FUNCTION public.encerra(p_uid text, p_role text, p_motivo text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v_c uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.contacts VALUES (v_c, 'Cliente', 'aa000000-0000-0000-0000-000000000001');
  PERFORM set_config('request.jwt.claim.sub', p_uid, true), set_config('request.jwt.claim.role', p_role, true);
  INSERT INTO public.conversation_closures (contact_id, closed_by, close_reason)
  VALUES (v_c, (SELECT id FROM public.profiles WHERE user_id = auth.uid()), p_motivo);
  RETURN format('sequencia=%s pesquisa=%s aviso=%s fechada=%s', (SELECT count(*) FROM public.followup_executions WHERE contact_id = v_c),
    (SELECT count(*) FROM public.csat_surveys WHERE contact_id = v_c), (SELECT count(*) FROM public.notifications WHERE metadata->>'contact_id' = v_c::text),
    (SELECT count(*) FROM public.conversation_closures WHERE contact_id = v_c));
END $$;
SQL

caso() { # $1=rotulo $2=pessoa $3=papel $4=motivo $5=esperado
  local obtido; obtido="$(psql_in -c "SELECT public.encerra('$2', '$3', '$4')" 2>/dev/null)"
  [[ "$obtido" == "$5" ]] || fail "$1: esperado '$5', obtido '$obtido'"
  printf '[PASS] %s\n' "$1"
}
atende=11111111-1111-1111-1111-111111111111; outra=22222222-2222-2222-2222-222222222222
caso 'quem atende resolve: sequencia e pesquisa' "$atende" authenticated resolved 'sequencia=1 pesquisa=1 aviso=0 fechada=1'
caso 'cliente resolveu sozinho: sequencia e pesquisa' "$atende" authenticated self_resolved 'sequencia=1 pesquisa=1 aviso=0 fechada=1'
caso 'automacao ou servidor resolve: sequencia, sem pesquisa' '' service_role resolved 'sequencia=1 pesquisa=0 aviso=0 fechada=1'
caso 'rotina do banco resolve: sequencia, sem pesquisa' '' '' resolved 'sequencia=1 pesquisa=0 aviso=0 fechada=1'
for motivo in spam duplicate transferred no_response inactivity; do
  caso "$motivo: nem sequencia nem pesquisa" "$atende" authenticated "$motivo" 'sequencia=0 pesquisa=0 aviso=0 fechada=1'
done
caso 'quem nao atende nao comeca a sequencia, e fica sabendo' "$outra" authenticated resolved 'sequencia=0 pesquisa=1 aviso=1 fechada=1'
psql_in -c 'ALTER TABLE public.followup_executions ADD CONSTRAINT quebra CHECK (false) NOT VALID'
caso 'a sequencia quebra: a conversa fecha e quem encerrou e avisado' "$atende" authenticated resolved 'sequencia=0 pesquisa=1 aviso=1 fechada=1'

printf '\n[OK] contrato de acompanhamento e pesquisa no encerramento verificado\n'
