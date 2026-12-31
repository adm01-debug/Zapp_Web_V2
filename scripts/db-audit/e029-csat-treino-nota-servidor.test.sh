#!/usr/bin/env bash
# E029 — pesquisa de satisfacao e nota de treinamento gravadas so pelo servidor.
#
# Causa raiz (duas, no mesmo fluxo de "nota"):
#  1. csat_surveys: a policy de INSERT so olhava `agent_id`. Qualquer atendente
#     gravava um convite ja 'scheduled', com message_text livre e send_at no
#     passado, para QUALQUER contato — e o cron mandava o texto ao cliente. O
#     claim nao deduplicava: dois convites devidos do mesmo contato saiam juntos.
#  2. training_sessions: a nota era calculada no navegador e gravada por UPDATE
#     direto; nada barrava concluir sessao ja concluida nem inventar a nota.
#
# BLOCO A (antes da migration): os dois defeitos aparecem.
# BLOCO B (depois): convite com texto livre / para contato alheio e negado;
#   convite pendente e aceito; dois devidos do mesmo contato geram UM envio; a
#   nota sai igual a da tela e so pela RPC; UPDATE direto de score/status e
#   recusado; dono, sessao ja concluida, ACL e service_role conferidos.
# BLOCO C: o rollback devolve o comportamento antigo.
#
# Postgres real descartavel, tudo sob SET ROLE com claims sinteticas.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261223170000_x362_csat_treino_nota_servidor.sql"
postgres_image="${E029_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-e029-test-$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-e029-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }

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
expect_ok() {
  local label="$1" sql="$2" output
  output="$(psql_sql "$sql" 2>&1)" || { printf '%s\n' "$output" >&2; fail "$label: deveria passar"; }
  printf '[PASS] %s\n' "$label"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"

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

CREATE TABLE public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, description text, category text
);
CREATE TABLE public.role_permissions (
  role text NOT NULL, permission_id uuid NOT NULL REFERENCES public.permissions(id),
  PRIMARY KEY (role, permission_id)
);
CREATE TABLE public.user_roles (user_id uuid NOT NULL, role text NOT NULL, PRIMARY KEY (user_id, role));
CREATE FUNCTION public.user_has_permission(_user_id uuid, _permission_name text)
  RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT EXISTS (
       SELECT 1 FROM public.user_roles ur
       JOIN public.role_permissions rp ON rp.role = ur.role
       JOIN public.permissions p ON p.id = rp.permission_id
       WHERE ur.user_id = _user_id AND p.name = _permission_name) $$;
CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid)
  RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin','supervisor')) $$;

CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid NOT NULL UNIQUE, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.contacts (
  id uuid PRIMARY KEY, phone text, deleted_at timestamptz, consent_status text DEFAULT 'granted'
);
CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid REFERENCES public.contacts(id), assigned_to uuid
);

CREATE TABLE public.csat_surveys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contacts(id),
  agent_id uuid,
  conversation_id uuid,
  rating integer,
  feedback text,
  status text NOT NULL DEFAULT 'scheduled',
  message_text text,
  send_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.csat_surveys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can insert CSAT surveys" ON public.csat_surveys
  FOR INSERT TO authenticated
  WITH CHECK (
    agent_id IS NULL
    OR agent_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    OR public.is_admin_or_supervisor(auth.uid())
  );
GRANT SELECT, INSERT, UPDATE ON public.csat_surveys TO authenticated;

CREATE TABLE public.training_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scenario_name text NOT NULL,
  scenario_type text DEFAULT 'general',
  messages jsonb DEFAULT '[]',
  score integer,
  feedback text,
  status text DEFAULT 'in_progress',
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.training_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own training" ON public.training_sessions
  FOR ALL USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.training_sessions TO authenticated;

-- Service-role: o que a migration nao toca segue funcionando.
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
-- Leitura que as policies pressupoem para authenticated.
GRANT SELECT ON public.profiles, public.conversations, public.contacts TO authenticated;

-- Dados: dois atendentes (ana e bia) e dois contatos, um de cada.
INSERT INTO public.profiles (id, user_id) VALUES
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000002');
INSERT INTO public.contacts (id, phone) VALUES
  ('c0000000-0000-0000-0000-000000000001', '5511900000001'),
  ('c0000000-0000-0000-0000-000000000002', '5511900000002');
INSERT INTO public.conversations (id, contact_id, assigned_to) VALUES
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111'),
  ('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222');
SQL

# claims + SET ROLE para a Ana (atendente) e para o service_role.
cat > "$tmp_dir/as_ana.sql" <<'SQL'
SELECT set_config('request.jwt.claims', '{"role":"authenticated","sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
SQL
cat > "$tmp_dir/as_bia.sql" <<'SQL'
SELECT set_config('request.jwt.claims', '{"role":"authenticated","sub":"aaaaaaaa-0000-0000-0000-000000000002"}', false);
SQL

run_as() { # usuario_sql ; sql
  local claims_file="$1" sql="$2" tmp
  tmp="$tmp_dir/exec.sql"
  { cat "$claims_file"; printf '%s\n' "$sql"; } > "$tmp"
  docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c 'SET ROLE authenticated' -f - < "$tmp"
}
expect_error_as() { # label needle as_file sql
  local label="$1" needle="$2" claims_file="$3" sql="$4" output status tmp
  tmp="$tmp_dir/exec_err.sql"
  { cat "$claims_file"; printf '%s\n' "$sql"; } > "$tmp"
  set +e
  output="$(docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c '\set VERBOSITY verbose' -c 'SET ROLE authenticated' -f - < "$tmp" 2>&1)"; status=$?
  set -e
  (( status == 0 )) && { printf '%s\n' "$output" >&2; fail "$label: deveria falhar, mas passou"; }
  [[ "$output" == *"$needle"* ]] || { printf '%s\n' "$output" >&2; fail "$label: esperava '$needle'; obtido: $output"; }
  printf '[PASS] %s\n' "$label"
}
expect_value_as() {
  local label="$1" expected="$2" claims_file="$3" sql="$4" actual output status
  set +e
  output="$(run_as "$claims_file" "$sql" 2>&1)"; status=$?
  set -e
  (( status == 0 )) || { printf '%s\n' "$output" >&2; fail "$label: erro na execucao"; }
  actual="$(printf '%s\n' "$output" | grep -v '^{' | tail -n1)"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  printf '[PASS] %s\n' "$label"
}

psql_file "$tmp_dir/pre.sql" >/dev/null

# ── BLOCO A: o defeito ──────────────────────────────────────────────────────
printf '\n== BLOCO A: defeito antes da migration ==\n'
expect_value_as 'A1 convite com texto livre gravado pelo atendente (defeito)' \
  '1' "$tmp_dir/as_ana.sql" \
  "INSERT INTO public.csat_surveys (contact_id, agent_id, conversation_id, status, message_text, send_at)
   VALUES ('c0000000-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111',
           'd0000000-0000-0000-0000-000000000001','scheduled','promo imperdivel, clique aqui','2000-01-01')
   RETURNING 1;"

# ── BLOCO B: a correcao ─────────────────────────────────────────────────────
printf '\n== BLOCO B: depois da migration ==\n'
psql_file "$migration" >/dev/null
printf '[INFO] migration aplicada\n'

psql_sql "DELETE FROM public.csat_surveys;" >/dev/null

expect_error_as 'B1 convite com texto livre e recusado' 'row-level security' "$tmp_dir/as_ana.sql" \
  "INSERT INTO public.csat_surveys (contact_id, agent_id, conversation_id, status, message_text)
   VALUES ('c0000000-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111',
           'd0000000-0000-0000-0000-000000000001','scheduled','promo imperdivel');"

expect_error_as 'B2 convite ja enviado e recusado' 'row-level security' "$tmp_dir/as_ana.sql" \
  "INSERT INTO public.csat_surveys (contact_id, agent_id, conversation_id, status)
   VALUES ('c0000000-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111',
           'd0000000-0000-0000-0000-000000000001','sent');"

expect_error_as 'B3 convite para contato alheio e recusado' 'row-level security' "$tmp_dir/as_ana.sql" \
  "INSERT INTO public.csat_surveys (contact_id, agent_id, conversation_id, status)
   VALUES ('c0000000-0000-0000-0000-000000000002','11111111-1111-1111-1111-111111111111',
           'd0000000-0000-0000-0000-000000000002','scheduled');"

expect_error_as 'B4 convite com send_at no passado e recusado' 'row-level security' "$tmp_dir/as_ana.sql" \
  "INSERT INTO public.csat_surveys (contact_id, agent_id, conversation_id, status, send_at)
   VALUES ('c0000000-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111',
           'd0000000-0000-0000-0000-000000000001','scheduled', now() - interval '2 days');"

printf '[PASS] B5 convite pendente do proprio contato e aceito\n'
run_as "$tmp_dir/as_ana.sql" \
  "INSERT INTO public.csat_surveys (id, contact_id, agent_id, conversation_id, status)
   VALUES ('e0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',
           '11111111-1111-1111-1111-111111111111','d0000000-0000-0000-0000-000000000001','scheduled');" >/dev/null
expect_value 'B5b convite gravado' '1' \
  "SELECT count(*) FROM public.csat_surveys WHERE id = 'e0000000-0000-0000-0000-000000000001';"

# Dois devidos do mesmo contato: so um sai.
psql_sql "INSERT INTO public.csat_surveys (id, contact_id, conversation_id, status, send_at)
          VALUES ('e0000000-0000-0000-0000-000000000002','c0000000-0000-0000-0000-000000000001',
                  'd0000000-0000-0000-0000-000000000001','scheduled', now() - interval '1 hour'),
                 ('e0000000-0000-0000-0000-000000000003','c0000000-0000-0000-0000-000000000001',
                  'd0000000-0000-0000-0000-000000000001','scheduled', now() - interval '30 minutes');" >/dev/null

expect_value 'B6 dois devidos do mesmo contato geram um envio' '1' \
  "SELECT count(*) FROM public.claim_due_csat_surveys(50);"
expect_value 'B6b o claim devolve o convite mais antigo do contato' 'e0000000-0000-0000-0000-000000000002' \
  "SELECT id FROM public.csat_surveys WHERE contact_id = 'c0000000-0000-0000-0000-000000000001' AND status = 'sent';"

# ── treinamento ─────────────────────────────────────────────────────────────
psql_sql "INSERT INTO public.training_sessions (id, profile_id, scenario_name, messages)
          VALUES ('f0000000-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','Reclamacao',
                  '[{\"role\":\"customer\",\"content\":\"nao chegou\"},
                    {\"role\":\"agent\",\"content\":\"Entendo a sua situacao, desculpe pela demora. Vou verificar agora o rastreio do pedido e retorno com o prazo.\"},
                    {\"role\":\"customer\",\"content\":\"ok\"},
                    {\"role\":\"agent\",\"content\":\"Entendo a sua situacao, desculpe pela demora. Vou verificar agora o rastreio do pedido e retorno com o prazo.\"},
                    {\"role\":\"agent\",\"content\":\"Entendo a sua situacao, desculpe pela demora. Vou verificar agora o rastreio do pedido e retorno com o prazo.\"}]'::jsonb);" >/dev/null

expect_error_as 'B7 nota nao pode ser gravada por UPDATE direto' 'training_session_completion_is_server_side' \
  "$tmp_dir/as_ana.sql" \
  "UPDATE public.training_sessions SET score = 100, status = 'completed' WHERE id = 'f0000000-0000-0000-0000-000000000001';"

expect_error_as 'B8 nao da para criar sessao ja concluida' 'training_session_completion_is_server_side' \
  "$tmp_dir/as_ana.sql" \
  "INSERT INTO public.training_sessions (profile_id, scenario_name, status, score)
   VALUES ('11111111-1111-1111-1111-111111111111','X','completed',100);"

expect_error_as 'B9 a RPC recusa sessao de outra pessoa' 'training_session_not_owner' \
  "$tmp_dir/as_bia.sql" \
  "SELECT * FROM public.complete_training_session('f0000000-0000-0000-0000-000000000001');"

expect_value_as 'B10 a RPC do dono conclui com a nota das respostas (100)' '100' "$tmp_dir/as_ana.sql" \
  "SELECT score FROM public.complete_training_session('f0000000-0000-0000-0000-000000000001');"

expect_value 'B10b a conclusao ficou gravada' 'completed|100|1' \
  "SELECT status || '|' || score || '|' || (completed_at IS NOT NULL)::int FROM public.training_sessions WHERE id = 'f0000000-0000-0000-0000-000000000001';"

expect_error_as 'B11 concluir duas vezes e recusado' 'training_session_already_completed' \
  "$tmp_dir/as_ana.sql" \
  "SELECT * FROM public.complete_training_session('f0000000-0000-0000-0000-000000000001');"

# Nota do servidor = nota da tela para os mesmos textos.
psql_sql "INSERT INTO public.training_sessions (id, profile_id, scenario_name, messages)
          VALUES ('f0000000-0000-0000-0000-000000000002','11111111-1111-1111-1111-111111111111','Vazio',
                  '[{\"role\":\"agent\",\"content\":\"ok\"},{\"role\":\"agent\",\"content\":\"ok\"},{\"role\":\"agent\",\"content\":\"ok\"}]'::jsonb),
                 ('f0000000-0000-0000-0000-000000000003','11111111-1111-1111-1111-111111111111','Detalhe',
                  '[{\"role\":\"agent\",\"content\":\"Certo, registrei aqui o seu caso sobre o pedido que ainda nao chegou e o prazo combinado.\"},
                    {\"role\":\"agent\",\"content\":\"Anotei o relato do senhor aqui no sistema e o historico do pedido ja esta aberto nesta tela.\"},
                    {\"role\":\"agent\",\"content\":\"Segue o resumo do atendimento com os dados do pedido que o senhor informou aqui.\"}]'::jsonb);" >/dev/null

expect_value_as 'B12 respostas vazias ficam na nota minima (40)' '40' "$tmp_dir/as_ana.sql" \
  "SELECT score FROM public.complete_training_session('f0000000-0000-0000-0000-000000000002');"
expect_value_as 'B13 respostas so detalhadas ficam em 60' '60' "$tmp_dir/as_ana.sql" \
  "SELECT score FROM public.complete_training_session('f0000000-0000-0000-0000-000000000003');"
expect_value 'B14 a mesma conversa da a mesma nota' '60' \
  "SELECT score FROM public.training_session_score(ARRAY[
     'Certo, registrei aqui o seu caso sobre o pedido que ainda nao chegou e o prazo combinado.',
     'Anotei o relato do senhor aqui no sistema e o historico do pedido ja esta aberto nesta tela.',
     'Segue o resumo do atendimento com os dados do pedido que o senhor informou aqui.']);"

expect_value 'B15 o cliente ainda pode editar o que e dele (mensagens)' '1' \
  "SELECT has_column_privilege('authenticated','public.training_sessions','messages','UPDATE')::int;"

expect_value 'B16 anon nao executa a RPC de conclusao' '0' \
  "SELECT has_function_privilege('anon','public.complete_training_session(uuid)','EXECUTE')::int;"

expect_value 'B17 service_role continua escrevendo csat_surveys' '1' \
  "INSERT INTO public.csat_surveys (contact_id, status, send_at)
   VALUES ('c0000000-0000-0000-0000-000000000002','sent', now()) RETURNING 1;"

# ── BLOCO C: rollback ───────────────────────────────────────────────────────
printf '\n== BLOCO C: rollback ==\n'
sed -n '/^-- ROLLBACK (SQL executavel:/,/^-- )$/p' "$migration" \
  | sed '1d;$d' | sed 's/^--   //' > "$tmp_dir/rollback.sql"
psql_file "$tmp_dir/rollback.sql" >/dev/null

expect_value 'C1 rollback remove o gatilho' '0' \
  "SELECT count(*) FROM pg_trigger WHERE tgname = 'trg_guard_training_session_client_write';"
expect_value 'C2 rollback devolve o UPDATE de score ao cliente' '1' \
  "UPDATE public.training_sessions SET score = 42 WHERE id = 'f0000000-0000-0000-0000-000000000001' RETURNING 1;"
expect_value 'C3 rollback devolve a policy antiga de convite' '1' \
  "SELECT (coalesce(pg_get_expr(polqual, 0), '') NOT LIKE '%conversation_id IS NOT NULL%')::int
     FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
    WHERE c.relname = 'csat_surveys' AND p.polname = 'Users can insert CSAT surveys';"

printf '\n[OK] csat e treino (nota so pelo servidor) verificados\n'
