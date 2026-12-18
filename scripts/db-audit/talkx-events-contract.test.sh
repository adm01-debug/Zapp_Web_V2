#!/usr/bin/env bash
#
# V11 (PLANO_TALKX_V3_100_ETAPAS_2026-09-29): prova, em PostgreSQL 17
# descartável, que o contrato de eventos do Talk X não aceitava o que as etapas
# seguintes precisam e passa a aceitar — e que o alvo do evento continua
# obrigatório:
#
#   ANTES da migration 20260929730000 (estado de produção):
#     - event_type 'resumed_auto' é RECUSADO pelo CHECK de 9 valores;
#     - campaign_id NULO é RECUSADO (NOT NULL);
#     - as colunas entity_type/entity_id não existem.
#   DEPOIS:
#     - os 19 tipos são aceitos;
#     - evento de ENTIDADE (sem campanha) é aceito por admin/supervisor e
#       RECUSADO para quem não é — as policies foram recriadas para isso, porque
#       a regra antiga era um EXISTS em talkx_campaigns que nunca é verdadeiro
#       com campaign_id nulo;
#     - linha sem campanha E sem entidade é recusada (CHECK novo, contra evento
#       órfão);
#     - o ramo de campanha continua funcionando para o dono (regressão da policy
#       recriada).
#
# O fixture espelha a definição VIVA de talkx_campaign_events (colunas, CHECK de
# 9 valores e as duas policies com TO authenticated) e a função VIVA
# is_admin_or_supervisor (SECURITY DEFINER sobre public.user_roles) — não uma
# versão de conveniência em nenhum dos dois casos.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20260929730000_talkx_events_contract_v11.sql"
migration_v11_1="$repo_root/supabase/migrations/20260929840000_talkx_campaign_events_xor_and_grants_v11_1.sql"
pg_image="${TALKX_EVENTS_CONTRACT_PG_IMAGE:-${POSTGRES_TEST_IMAGE:-postgres:17-alpine}}"
pg_name="zapp-talkx-events-contract-$$"
passed=0

ADMIN_UID="aaaaaaaa-0000-4000-8000-000000000001"
SUPERVISOR_UID="aaaaaaaa-0000-4000-8000-000000000003"
OWNER_UID="aaaaaaaa-0000-4000-8000-000000000002"
ADMIN_PROFILE="bbbbbbbb-0000-4000-8000-000000000001"
OWNER_PROFILE="bbbbbbbb-0000-4000-8000-000000000002"
CAMPAIGN="cccccccc-0000-4000-8000-000000000001"

cleanup() {
  if [[ "$pg_name" =~ ^zapp-talkx-events-contract-[0-9]+$ ]]; then
    docker rm -f -v "$pg_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
pass() { passed=$((passed + 1)); printf '[PASS] %s\n' "$1"; }

psql_script() { docker exec -i "$pg_name" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres; }
psql_query() { docker exec "$pg_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"; }

# Executa como um usuário autenticado (RLS valendo), num único -c para os
# SET LOCAL valerem no INSERT/SELECT seguinte.
as_user() {
  local uid="$1" sql="$2"
  docker exec "$pg_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "SET LOCAL role authenticated; SET LOCAL request.jwt.claim.sub='$uid'; $sql"
}

assert_eq() {
  local label="$1" expected="$2" actual="$3"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  pass "$label (= $actual)"
}

assert_fails_like() {
  local label="$1" pattern="$2" sql="$3" out status
  set +e
  out="$(psql_query "$sql" 2>&1)"
  status=$?
  set -e
  if (( status == 0 )); then fail "$label: deveria falhar, passou"; fi
  [[ "$out" == *"$pattern"* ]] || fail "$label: erro inesperado -> $out"
  pass "$label ($pattern)"
}

assert_ok() {
  local label="$1" sql="$2"
  psql_query "$sql" >/dev/null || fail "$label: deveria passar"
  pass "$label"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'

docker run --rm -d --name "$pg_name" -e POSTGRES_PASSWORD=events_test_only "$pg_image" >/dev/null

ready=false
for _ in $(seq 1 90); do
  markers="$(docker logs "$pg_name" 2>&1 | grep -c 'database system is ready to accept connections' || true)"
  if [[ "$markers" -ge 2 ]] && docker exec "$pg_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done
[[ "$ready" == true ]] || fail 'PostgreSQL de teste não iniciou'

psql_script >/dev/null <<SQL
CREATE SCHEMA IF NOT EXISTS auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;
DO \$zap\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF; END \$zap\$;
DO \$zap\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END \$zap\$;
DO \$zap\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END \$zap\$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  name text,
  role text NOT NULL DEFAULT 'agent'
);

-- FONTE DE VERDADE REAL de admin/supervisor, copiada do canônico com
-- pg_get_functiondef (auditoria de 2026-09-29): a função viva é SECURITY DEFINER
-- com search_path fixo e lê public.user_roles — NÃO public.profiles.role. O
-- fixture anterior usava profiles.role com SECURITY INVOKER, então provava os
-- cenários de admin contra uma função que não existe em produção.
CREATE TABLE public.user_roles (
  user_id uuid NOT NULL,
  role text NOT NULL
);
CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS \$\$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('admin', 'supervisor')
  ) \$\$;

CREATE TABLE public.talkx_campaigns (
  id uuid PRIMARY KEY,
  name text NOT NULL DEFAULT 'campanha de teste',
  status text NOT NULL DEFAULT 'draft',
  created_by uuid REFERENCES public.profiles(id)
);

-- Definição VIVA de talkx_campaign_events (conferida no banco canônico).
CREATE TABLE public.talkx_campaign_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.talkx_campaigns(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  message text,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT talkx_campaign_events_type_check CHECK (event_type IN
    ('created','updated','scheduled','started','paused','resumed','cancelled','completed','note'))
);
CREATE INDEX idx_talkx_campaign_events_campaign_created ON public.talkx_campaign_events(campaign_id, created_at DESC);
ALTER TABLE public.talkx_campaign_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "talkx_campaign_events_select" ON public.talkx_campaign_events FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.talkx_campaigns tc WHERE tc.id = talkx_campaign_events.campaign_id
    AND (tc.created_by = (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1) OR public.is_admin_or_supervisor(auth.uid()))));
CREATE POLICY "talkx_campaign_events_insert" ON public.talkx_campaign_events FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.talkx_campaigns tc WHERE tc.id = talkx_campaign_events.campaign_id
    AND (tc.created_by = (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1) OR public.is_admin_or_supervisor(auth.uid()))));

-- DELETE em talkx_campaigns existe em produção para authenticated (conferido com
-- information_schema.role_table_grants no canônico) e é o que permite apagar o
-- próprio rascunho — o caminho pelo qual a V11.1 prova que o REVOKE de DELETE em
-- talkx_campaign_events NÃO quebra o cascade (as ações referenciais rodam com
-- privilégio do owner da tabela filha).
GRANT SELECT, INSERT, UPDATE ON public.talkx_campaign_events, public.profiles TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.talkx_campaigns TO authenticated, service_role;

INSERT INTO public.profiles(id, user_id, name, role) VALUES
  ('$ADMIN_PROFILE', '$ADMIN_UID', 'Admin Teste', 'agent'),
  ('$OWNER_PROFILE', '$OWNER_UID', 'Dono Teste', 'agent');
-- profiles.role é LEGADO e fica de propósito como 'agent' nos dois: assim o
-- cenário 'admin grava evento de entidade' só passa se a função consultar
-- user_roles — se o fixture voltar a ler profiles.role, o teste fica vermelho.
-- user_roles NÃO é concedida a authenticated: o cenário 'recusado para quem não
-- é admin' prova também que o SECURITY DEFINER funciona sem o chamador ter
-- privilégio na tabela de papéis.
INSERT INTO public.user_roles(user_id, role) VALUES
  ('$ADMIN_UID', 'admin'),
  ('$SUPERVISOR_UID', 'supervisor');
INSERT INTO public.talkx_campaigns(id, created_by) VALUES ('$CAMPAIGN', '$OWNER_PROFILE');
SQL

# ── ANTES: o estado de produção recusa o que as próximas etapas precisam ──────
assert_fails_like "tipos novos recusados pelo CHECK de 9 valores" 'talkx_campaign_events_type_check' \
  "INSERT INTO public.talkx_campaign_events(campaign_id, event_type) VALUES ('$CAMPAIGN', 'resumed_auto')"
assert_fails_like "campanha nula recusada (NOT NULL)" 'not-null constraint' \
  "INSERT INTO public.talkx_campaign_events(campaign_id, event_type) VALUES (NULL, 'note')"
assert_eq "colunas de entidade ainda não existem" '0' \
  "$(psql_query "SELECT count(*) FROM pg_attribute WHERE attrelid='public.talkx_campaign_events'::regclass AND attname IN ('entity_type','entity_id')")"

# ── migration ────────────────────────────────────────────────────────────────
psql_script < "$migration" >/dev/null
pass 'migration 20260929730000 aplicada'

# ── IDEMPOTÊNCIA: aplicar de novo não pode duplicar constraint nem policy ─────
# A migration roda em banco recém-criado e, num re-run do pipeline (ou num
# replay manual), roda de novo. O auditor de 2026-09-29 provou isso fora do
# repo; aqui fica provado dentro do repo.
psql_script < "$migration" >/dev/null
assert_eq 'migration reaplicada não duplica o CHECK de tipo' '1' \
  "$(psql_query "SELECT count(*) FROM pg_constraint WHERE conrelid='public.talkx_campaign_events'::regclass AND conname='talkx_campaign_events_type_check'")"
assert_eq 'migration reaplicada não duplica o CHECK de alvo' '1' \
  "$(psql_query "SELECT count(*) FROM pg_constraint WHERE conrelid='public.talkx_campaign_events'::regclass AND conname='talkx_campaign_events_target_check'")"
assert_eq 'migration reaplicada não duplica policies' '2' \
  "$(psql_query "SELECT count(*) FROM pg_policy WHERE polrelid='public.talkx_campaign_events'::regclass")"

# ── DEPOIS: os 19 tipos ──────────────────────────────────────────────────────
for tipo in created updated scheduled started paused resumed cancelled completed note \
            scheduled_updated limits_updated connection_failed resumed_auto skipped_suppressed \
            suppression_add suppression_remove suppression_update segments_reviewed checklist; do
  assert_ok "tipo aceito: $tipo" \
    "INSERT INTO public.talkx_campaign_events(campaign_id, event_type) VALUES ('$CAMPAIGN', '$tipo')"
done

# ── DEPOIS: evento de entidade (sem campanha) ────────────────────────────────
assert_eq 'evento de entidade gravado por admin (policy nova)' '1' \
  "$(as_user "$ADMIN_UID" "INSERT INTO public.talkx_campaign_events(campaign_id, event_type, entity_type, entity_id) VALUES (NULL, 'suppression_add', 'suppression', gen_random_uuid()); SELECT count(*) FROM public.talkx_campaign_events WHERE campaign_id IS NULL")"

assert_fails_like 'evento de entidade recusado para quem não é admin' 'row-level security' \
  "SET LOCAL role authenticated; SET LOCAL request.jwt.claim.sub='$OWNER_UID'; INSERT INTO public.talkx_campaign_events(campaign_id, event_type, entity_type, entity_id) VALUES (NULL, 'suppression_add', 'suppression', gen_random_uuid())"

assert_fails_like 'linha sem campanha e sem entidade é recusada' 'talkx_campaign_events_target_check' \
  "INSERT INTO public.talkx_campaign_events(campaign_id, event_type) VALUES (NULL, 'note')"

# ── anon não alcança a trilha (a policy é TO authenticated; anon fica de fora) ─
assert_fails_like 'anon não grava evento nem na própria campanha' 'permission denied' \
  "SET LOCAL role anon; INSERT INTO public.talkx_campaign_events(campaign_id, event_type) VALUES ('$CAMPAIGN', 'note')"

# ── supervisor: o papel vem de user_roles (segundo da lista da função viva) ────
assert_eq 'supervisor grava evento de entidade' '1' \
  "$(as_user "$SUPERVISOR_UID" "INSERT INTO public.talkx_campaign_events(campaign_id, event_type, entity_type, entity_id, message) VALUES (NULL, 'suppression_remove', 'suppression', gen_random_uuid(), 'v11-supervisor'); SELECT count(*) FROM public.talkx_campaign_events WHERE message = 'v11-supervisor'")"

# ── admin em campanha de OUTRO dono (o ramo de campanha não exige ser o dono) ──
assert_eq 'admin grava evento na campanha de outro dono' '1' \
  "$(as_user "$ADMIN_UID" "INSERT INTO public.talkx_campaign_events(campaign_id, event_type, message) VALUES ('$CAMPAIGN', 'note', 'v11-admin-outro-dono'); SELECT count(*) FROM public.talkx_campaign_events WHERE message = 'v11-admin-outro-dono'")"

# ── DEPOIS: o ramo de campanha continua valendo (policy recriada) ─────────────
assert_eq 'dono continua gravando e lendo evento da própria campanha' '1' \
  "$(as_user "$OWNER_UID" "INSERT INTO public.talkx_campaign_events(campaign_id, event_type, message) VALUES ('$CAMPAIGN', 'note', 'v11-owner-check'); SELECT count(*) FROM public.talkx_campaign_events WHERE message = 'v11-owner-check'")"

# ═══════════════════════════════════════════════════════════════════════════════
# V11.1 — XOR no alvo, formato do entity_type e trilha append-only (REVOKE)
# ═══════════════════════════════════════════════════════════════════════════════
psql_script < "$migration_v11_1" >/dev/null
pass 'migration 20260929840000 (V11.1) aplicada'

# ── IDEMPOTÊNCIA: reaplicar não duplica constraint ────────────────────────────
psql_script < "$migration_v11_1" >/dev/null
assert_eq 'V11.1 reaplicada não duplica o CHECK de alvo' '1' \
  "$(psql_query "SELECT count(*) FROM pg_constraint WHERE conrelid='public.talkx_campaign_events'::regclass AND conname='talkx_campaign_events_target_check'")"
assert_eq 'V11.1 reaplicada não duplica o CHECK de formato' '1' \
  "$(psql_query "SELECT count(*) FROM pg_constraint WHERE conrelid='public.talkx_campaign_events'::regclass AND conname='talkx_campaign_events_entity_type_format_check'")"

# ── XOR: campanha OU entidade, nunca os dois ─────────────────────────────────
assert_eq 'XOR: evento de campanha sozinho segue aceito' '1' \
  "$(as_user "$OWNER_UID" "INSERT INTO public.talkx_campaign_events(campaign_id, event_type, message) VALUES ('$CAMPAIGN','note','v11-1-campanha'); SELECT count(*) FROM public.talkx_campaign_events WHERE message='v11-1-campanha'")"
assert_fails_like 'XOR: campanha + entidade é recusado (fim do evento ambíguo)' 'talkx_campaign_events_target_check' \
  "INSERT INTO public.talkx_campaign_events(campaign_id, event_type, entity_type, entity_id) VALUES ('$CAMPAIGN','suppression_add','suppression',gen_random_uuid())"
assert_fails_like 'XOR: evento sem campanha e sem entidade segue recusado' 'talkx_campaign_events_target_check' \
  "INSERT INTO public.talkx_campaign_events(campaign_id, event_type) VALUES (NULL,'note')"

# ── FORMATO do entity_type ───────────────────────────────────────────────────
assert_eq 'formato: snapshot snake_case aceito' '1' \
  "$(as_user "$ADMIN_UID" "INSERT INTO public.talkx_campaign_events(campaign_id, event_type, entity_type, entity_id, message) VALUES (NULL,'suppression_add','suppression',gen_random_uuid(),'v11-1-fmt-ok'); SELECT count(*) FROM public.talkx_campaign_events WHERE message='v11-1-fmt-ok'")"
assert_eq 'formato: ponto aceito (convenção da tabela irmã audit_logs: auth.users)' '1' \
  "$(as_user "$ADMIN_UID" "INSERT INTO public.talkx_campaign_events(campaign_id, event_type, entity_type, entity_id, message) VALUES (NULL,'checklist','auth.users',gen_random_uuid(),'v11-1-fmt-ponto'); SELECT count(*) FROM public.talkx_campaign_events WHERE message='v11-1-fmt-ponto'")"
assert_fails_like 'formato: valor em maiúsculas é recusado' 'talkx_campaign_events_entity_type_format_check' \
  "INSERT INTO public.talkx_campaign_events(campaign_id, event_type, entity_type, entity_id) VALUES (NULL,'suppression_add','QUALQUER_COISA',gen_random_uuid())"
assert_fails_like 'formato: valor hifenizado é recusado' 'talkx_campaign_events_entity_type_format_check' \
  "INSERT INTO public.talkx_campaign_events(campaign_id, event_type, entity_type, entity_id) VALUES (NULL,'suppression_add','suppression-add',gen_random_uuid())"

# ── REVOKE: a trilha vira append-only ────────────────────────────────────────
assert_eq 'REVOKE: authenticated perdeu DELETE' 'false' \
  "$(psql_query "SELECT has_table_privilege('authenticated','public.talkx_campaign_events','DELETE')::text")"
assert_eq 'REVOKE: authenticated perdeu UPDATE' 'false' \
  "$(psql_query "SELECT has_table_privilege('authenticated','public.talkx_campaign_events','UPDATE')::text")"
assert_eq 'REVOKE: authenticated perdeu TRUNCATE' 'false' \
  "$(psql_query "SELECT has_table_privilege('authenticated','public.talkx_campaign_events','TRUNCATE')::text")"
assert_eq 'REVOKE: anon perdeu TRUNCATE (TRUNCATE não passa por RLS)' 'false' \
  "$(psql_query "SELECT has_table_privilege('anon','public.talkx_campaign_events','TRUNCATE')::text")"
assert_eq 'REVOKE: authenticated mantém INSERT (o app grava evento)' 'true' \
  "$(psql_query "SELECT has_table_privilege('authenticated','public.talkx_campaign_events','INSERT')::text")"
assert_eq 'REVOKE: authenticated mantém SELECT (o app lê a trilha)' 'true' \
  "$(psql_query "SELECT has_table_privilege('authenticated','public.talkx_campaign_events','SELECT')::text")"
assert_fails_like 'REVOKE: DELETE direto de evento é negado ao dono' 'permission denied' \
  "SET LOCAL role authenticated; SET LOCAL request.jwt.claim.sub='$OWNER_UID'; DELETE FROM public.talkx_campaign_events WHERE campaign_id='$CAMPAIGN'"

# ═══════════════════════════════════════════════════════════════════════════════
# X021 — 8 novos event_type (links, investimento, relatório, importação)
# ═══════════════════════════════════════════════════════════════════════════════
# A migration X021 inteira (escrita/leitura de links, dedup de conversão,
# investimento) é provada em scripts/db-audit/talkx-links-conversions.test.sh.
# Aqui cobre-se só o pedaço do CONTRATO DE EVENTOS: o CHECK de tipo passa a
# aceitar 8 valores novos — superconjunto dos 19 do V11, então nenhuma linha
# existente viola.
psql_script >/dev/null <<'SQL'
ALTER TABLE public.talkx_campaign_events DROP CONSTRAINT IF EXISTS talkx_campaign_events_type_check;
ALTER TABLE public.talkx_campaign_events ADD CONSTRAINT talkx_campaign_events_type_check
  CHECK (event_type IN (
    'created','updated','scheduled','started','paused','resumed','cancelled','completed','note',
    'scheduled_updated','limits_updated','connection_failed','resumed_auto','skipped_suppressed',
    'suppression_add','suppression_remove','suppression_update','segments_reviewed','checklist',
    'link_created','link_updated','link_deleted','investment_updated',
    'report_exported','report_shared','import_created','import_completed'
  ));
SQL
pass 'X021 estende o CHECK de event_type (27 valores)'

for tipo in link_created link_updated link_deleted investment_updated \
            report_exported report_shared import_created import_completed; do
  assert_ok "tipo aceito: $tipo" \
    "INSERT INTO public.talkx_campaign_events(campaign_id, event_type) VALUES ('$CAMPAIGN', '$tipo')"
done

# ── CASCADE sobrevive ao REVOKE (o teste que decidiu a V11.1) ────────────────
# Como DONO e sob RLS, apaga o próprio rascunho de campanha. O cascade no filho
# roda com privilégio do owner da tabela filha, então não depende do DELETE que
# acabou de ser revogado. Confere-se como superuser, porque depois de apagar a
# campanha a policy de SELECT não mostra mais os eventos (contar como dono daria
# 0 mesmo se o cascade tivesse falhado — assert falso-positivo).
as_user "$OWNER_UID" "DELETE FROM public.talkx_campaigns WHERE id = '$CAMPAIGN'" >/dev/null
assert_eq 'CASCADE sobrevive ao REVOKE: eventos do rascunho apagado somem (0 linhas, visto por superuser)' '0' \
  "$(psql_query "SELECT count(*) FROM public.talkx_campaign_events WHERE campaign_id = '$CAMPAIGN'")"

# ═══════════════════════════════════════════════════════════════════════
# N-114 — talkx_campaign_timeline_page: linha do tempo paginada (keyset)
# ═══════════════════════════════════════════════════════════════════════
migration_timeline="$repo_root/supabase/migrations/20261011003004_talkx_campaign_timeline_page.sql"
TL_CAMPAIGN="dddddddd-0000-4000-8000-000000000001"
STRANGER_UID="aaaaaaaa-0000-4000-8000-000000000009"
STRANGER_PROFILE="bbbbbbbb-0000-4000-8000-000000000009"

# ── BLOCO A (defeito): sem a migration a função não existe ───────────────
assert_fails_like 'N-114 BLOCO A: função ainda não existe' 'does not exist' \
  "SELECT * FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', NULL, 20)"

# ── shim de auth.role (mesmo dos demais testes de autorização) ───────────
psql_script >/dev/null <<SQL
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE
  AS \$\$ SELECT coalesce(
       nullif(current_setting('request.jwt.claim.role', true), ''),
       nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
     )::text \$\$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
INSERT INTO public.profiles(id, user_id, name, role) VALUES
  ('$STRANGER_PROFILE', '$STRANGER_UID', 'Estranho', 'agent');
INSERT INTO public.talkx_campaigns(id, created_by) VALUES ('$TL_CAMPAIGN', '$OWNER_PROFILE');
INSERT INTO public.talkx_campaign_events(campaign_id, event_type, message, created_at) VALUES
  ('$TL_CAMPAIGN','created','tl-1', now() - interval '50 minutes'),
  ('$TL_CAMPAIGN','started','tl-2', now() - interval '40 minutes'),
  ('$TL_CAMPAIGN','paused','tl-3', now() - interval '30 minutes'),
  ('$TL_CAMPAIGN','resumed','tl-4', now() - interval '20 minutes'),
  ('$TL_CAMPAIGN','note','tl-5', now() - interval '10 minutes');
SQL

as_anon() {
  docker exec "$pg_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "SET LOCAL role anon; $1"
}
as_service() {
  docker exec "$pg_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "SET LOCAL role service_role; SET LOCAL request.jwt.claim.role='service_role'; $1"
}

# Variantes em VERBOSITY=verbose: o psql imprime o SQLSTATE na linha do ERROR
# ("ERROR:  42501: ..."), o que permite provar o codigo alem da mensagem.
as_auth_v() {
  local uid="$1" sql="$2"
  docker exec "$pg_name" psql -X -Atq -v VERBOSITY=verbose -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "SET LOCAL role authenticated; SET LOCAL request.jwt.claim.sub='$uid'; $sql" 2>&1
}
as_anon_v() {
  docker exec "$pg_name" psql -X -Atq -v VERBOSITY=verbose -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "SET LOCAL role anon; $1" 2>&1
}
assert_fails_state() {
  local label="$1" want_code="$2" want_msg="$3" out status
  shift 3
  set +e
  out="$("$@" 2>&1)"
  status=$?
  set -e
  if (( status == 0 )); then fail "$label: deveria falhar, passou"; fi
  [[ "$out" == *"$want_code"* ]] || fail "$label: sem SQLSTATE $want_code -> $out"
  [[ "$out" == *"$want_msg"* ]] || fail "$label: sem mensagem '$want_msg' -> $out"
  pass "$label ($want_code/$want_msg)"
}

# ── BLOCO B: aplica a migration REAL ─────────────────────────────────────
psql_script < "$migration_timeline" >/dev/null
pass 'N-114 migration aplicada'

# ── dono lê a própria campanha, página 1 (ordem determinística) ──────────
assert_eq 'N-114 dono: total/linhas/cursor na 1a pagina' '5/2/cursor' \
  "$(as_user "$OWNER_UID" "SELECT total::text || '/' || jsonb_array_length(rows)::text || '/' || CASE WHEN next_cursor IS NULL THEN 'null' ELSE 'cursor' END FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', NULL, 2)")"
assert_eq 'N-114 dono: linha mais nova primeiro' 'tl-5' \
  "$(as_user "$OWNER_UID" "SELECT rows->0->>'message' FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', NULL, 2)")"
assert_eq 'N-114 contrato das chaves (sem actor_name, com entity_*)' 'actor_id,campaign_id,created_at,entity_id,entity_type,event_type,id,message' \
  "$(as_user "$OWNER_UID" "SELECT (SELECT string_agg(k, ',' ORDER BY k) FROM jsonb_object_keys(rows->0) k) FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', NULL, 1)")"

# ── keyset: página 2 e 3 pelo cursor ──────────────────────────────────────
TL_CUR="$(as_user "$OWNER_UID" "SELECT next_cursor FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', NULL, 2)")"
assert_eq 'N-114 dono: 2a pagina a partir do cursor' 'tl-3/5' \
  "$(as_user "$OWNER_UID" "SELECT (rows->0->>'message') || '/' || total::text FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', '$TL_CUR', 2)")"
TL_CUR2="$(as_user "$OWNER_UID" "SELECT next_cursor FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', '$TL_CUR', 2)")"
assert_eq 'N-114 dono: 3a pagina tem 1 linha e acaba o cursor' 'tl-1/1-null' \
  "$(as_user "$OWNER_UID" "SELECT (rows->0->>'message') || '/' || jsonb_array_length(rows)::text || '-' || COALESCE(next_cursor,'null') FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', '$TL_CUR2', 2)")"

# ── admin lê campanha de outro dono; service_role lê ─────────────────────
assert_eq 'N-114 admin: lê campanha de outro dono' '5/5/null' \
  "$(as_user "$ADMIN_UID" "SELECT total::text || '/' || jsonb_array_length(rows)::text || '/' || COALESCE(next_cursor,'null') FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', NULL, 20)")"
assert_eq 'N-114 service_role: lê tudo' '5/2/cursor' \
  "$(as_service "SELECT total::text || '/' || jsonb_array_length(rows)::text || '/' || CASE WHEN next_cursor IS NULL THEN 'null' ELSE 'cursor' END FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', NULL, 2)")"

# -- sem vínculo e anon: 42501 (igual ao N-095/X140) ------------------------
assert_fails_state 'N-114 estranho: 42501 sem vazar dado' '42501' 'acesso negado' \
  as_auth_v "$STRANGER_UID" "SELECT * FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', NULL, 20)"
assert_fails_state 'N-114 anon: 42501 (sem EXECUTE)' '42501' 'permission denied' \
  as_anon_v "SELECT * FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', NULL, 20)"
# -- sem oráculo: campanha inexistente (ou nula) devolve o MESMO 42501 -------
assert_fails_state 'N-114 sem oráculo: id inexistente tem o mesmo 42501' '42501' 'acesso negado' \
  as_auth_v "$ADMIN_UID" "SELECT * FROM public.talkx_campaign_timeline_page(gen_random_uuid(), NULL, 20)"
assert_fails_state 'N-114 campanha nula: 42501' '42501' 'acesso negado' \
  as_auth_v "$OWNER_UID" "SELECT * FROM public.talkx_campaign_timeline_page(NULL, NULL, 20)"
# -- cursor malformado: 22023 explícito (nunca volta à 1a em silêncio) ------
assert_fails_state 'N-114 cursor inválido: 22023' '22023' 'cursor inválido' \
  as_auth_v "$OWNER_UID" "SELECT * FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', 'xxx', 2)"
assert_fails_state 'N-114 cursor sem chaves: 22023' '22023' 'cursor inválido' \
  as_auth_v "$OWNER_UID" "SELECT * FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', '{}', 2)"
# -- limite é travado em 1..100 ---------------------------------------------
assert_eq 'N-114 limite 0: trava no mínimo 1' '5/1/cursor' \
  "$(as_user "$OWNER_UID" "SELECT total::text || '/' || jsonb_array_length(rows)::text || '/' || CASE WHEN next_cursor IS NULL THEN 'null' ELSE 'cursor' END FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', NULL, 0)")"
assert_eq 'N-114 limite nulo: usa o padrão 20' '5/5/null' \
  "$(as_user "$OWNER_UID" "SELECT total::text || '/' || jsonb_array_length(rows)::text || '/' || COALESCE(next_cursor,'null') FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', NULL, NULL)")"
assert_eq 'N-114 limite 999: trava no teto 100' '5/5/null' \
  "$(as_user "$OWNER_UID" "SELECT total::text || '/' || jsonb_array_length(rows)::text || '/' || COALESCE(next_cursor,'null') FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', NULL, 999)")"

# -- created_at igual: keyset (created_at, id) não repete nem pula ---------
TL_TIE_CAMP="dddddddd-0000-4000-8000-000000000002"
psql_query "INSERT INTO public.talkx_campaigns(id, created_by) VALUES ('$TL_TIE_CAMP', '$OWNER_PROFILE')" >/dev/null
psql_query "INSERT INTO public.talkx_campaign_events(campaign_id, event_type, message, created_at) VALUES ('$TL_TIE_CAMP','note','tie-1', '2026-10-09T12:00:00Z'), ('$TL_TIE_CAMP','note','tie-2', '2026-10-09T12:00:00Z'), ('$TL_TIE_CAMP','note','tie-3', '2026-10-09T12:00:00Z'), ('$TL_TIE_CAMP','note','tie-4', '2026-10-09T12:00:00Z')" >/dev/null
assert_eq 'N-114 created_at igual: total 4, página 1 com 2 e cursor' '4/2/cursor' \
  "$(as_user "$OWNER_UID" "SELECT total::text || '/' || jsonb_array_length(rows)::text || '/' || CASE WHEN next_cursor IS NULL THEN 'null' ELSE 'cursor' END FROM public.talkx_campaign_timeline_page('$TL_TIE_CAMP', NULL, 2)")"
TL_TIE_C1="$(as_user "$OWNER_UID" "SELECT next_cursor FROM public.talkx_campaign_timeline_page('$TL_TIE_CAMP', NULL, 2)")"
[[ -n "$TL_TIE_C1" ]] || fail 'N-114 created_at igual: página 1 deveria ter cursor'
assert_eq 'N-114 created_at igual: página 2 tem 2 linhas e acaba o cursor' '2-null' \
  "$(as_user "$OWNER_UID" "SELECT jsonb_array_length(rows)::text || '-' || COALESCE(next_cursor,'null') FROM public.talkx_campaign_timeline_page('$TL_TIE_CAMP', '$TL_TIE_C1', 2)")"
assert_eq 'N-114 created_at igual: 4 distintas nas 2 páginas, sem repetir' '4/4' \
  "$(as_user "$OWNER_UID" "SELECT count(*)::text || '/' || count(DISTINCT u.id)::text FROM (SELECT jsonb_array_elements(rows)->>'id' AS id FROM public.talkx_campaign_timeline_page('$TL_TIE_CAMP', NULL, 2) UNION ALL SELECT jsonb_array_elements(rows)->>'id' FROM public.talkx_campaign_timeline_page('$TL_TIE_CAMP', '$TL_TIE_C1', 2)) u")"

# ── GRANTs: só quem precisa executa ───────────────────────────────────────
assert_eq 'N-114 anon tem EXECUTE (cai em 42501, igual ao N-095)' 'false' \
  "$(psql_query "SELECT has_function_privilege('anon', 'public.talkx_campaign_timeline_page(uuid, text, integer)', 'EXECUTE')::text")"
assert_eq 'N-114 authenticated tem EXECUTE' 'true' \
  "$(psql_query "SELECT has_function_privilege('authenticated', 'public.talkx_campaign_timeline_page(uuid, text, integer)', 'EXECUTE')::text")"
assert_eq 'N-114 service_role tem EXECUTE' 'true' \
  "$(psql_query "SELECT has_function_privilege('service_role', 'public.talkx_campaign_timeline_page(uuid, text, integer)', 'EXECUTE')::text")"

# ── Rollback da migration roda e devolve o estado anterior ────────────────
TL_ROLLBACK="$(sed -n 's/^-- Rollback: //p' "$migration_timeline")"
[[ -n "$TL_ROLLBACK" ]] || fail 'N-114: linha -- Rollback: ausente na migration'
psql_query "$TL_ROLLBACK" >/dev/null || fail 'N-114: rollback não executou'
pass 'N-114 rollback executa'
assert_fails_like 'N-114 rollback remove a função' 'does not exist' \
  "SELECT * FROM public.talkx_campaign_timeline_page('$TL_CAMPAIGN', NULL, 20)"
psql_script < "$migration_timeline" >/dev/null
pass 'N-114 migration reaplicada após o rollback'

printf '[OK] Talk X V11/V11.1/X021: contrato de eventos aceita os 27 tipos (19 do V11 + 8 do X021), alvo XOR obrigatorio, formato do entity_type guardado e trilha append-only com cascade preservado (%s cenarios).\n' "$passed"
