#!/usr/bin/env bash
# Harness descartavel (Docker postgres:17-alpine) — prova que "authenticated" sem papel de app
# NAO le mais as 27 tabelas de configuracao/operacao (defeito da familia R3 do plano de banco).
#
#   RED (antes da migration): 27 politicas "FOR SELECT TO authenticated USING (true)".
#     - authenticated SEM papel em public.user_roles le as ${total} tabelas;
#     - authenticated COM papel tambem le (comportamento desejado, preservado).
#   GREEN (depois): aplica a parte LEITURA_COM_PAPEL da migration REAL do lote:
#     1. authenticated sem papel -> 0 linhas nas 27 tabelas;
#     2. authenticated com papel (agent) -> 27 linhas (mesmo acesso de antes);
#     3. admin e supervisor -> 27 linhas;
#     4. service_role -> 27 linhas; anon -> 0 (sem politica para anon, como ja era);
#     5. as ${total} politicas passaram a usar public.user_has_any_app_role();
#     6. ACL do helper: authenticated tem EXECUTE; anon e PUBLIC nao tem;
#     7. reaplicar a migration nao quebra (idempotencia);
#
# Fixture minimo: schema auth (auth.uid/auth.role), papeis anon/authenticated/service_role,
# public.user_roles e as 27 tabelas com a politica de SELECT NO ESTADO ATUAL (USING (true)),
# capturado de pg_policies do banco canonico em 12/10/2026 — e EXATAMENTE o texto que a migration
# substitui. O objeto sob teste (o gate + as politicas novas) e aplicado do ARQUIVO REAL de
# supabase/migrations, nunca recriado aqui. Nenhum anon le nenhuma delas antes do login.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

# A parte LEITURA_COM_PAPEL do lote traz os dois blocos: configuracao (27) e Copiloto (7).
lote="$repo_root/supabase/migrations/20261227120000_lote_regras_de_acesso.sql"
work_dir="$(mktemp -d)"
migration_gate="$work_dir/configuracao.sql"
migration_complemento="$work_dir/copiloto.sql"
bash "$repo_root/scripts/db-audit/parte-da-migration.sh" "$lote" LEITURA_COM_PAPEL \
  | awk -v a="$migration_gate" -v b="$migration_complemento" '
      /DROP POLICY IF EXISTS "copilot_outcomes_select"/ { copiloto = 1 }
      { print > (copiloto ? b : a) }'
[[ -s "$migration_gate" && -s "$migration_complemento" ]] || { printf '[FALHA] parte LEITURA_COM_PAPEL incompleta\n' >&2; exit 1; }

fail() { printf '[FALHA] %s\n' "$1" >&2; exit 1; }
pass() { printf '[PASS] %s\n' "$1"; }

cid="auth-no-role-gate-$RANDOM$RANDOM"
cleanup() {
  rm -rf -- "$work_dir"
  if [[ "$cid" =~ ^auth-no-role-gate-[0-9]+$ ]]; then
    docker rm -f -v "$cid" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

psql_exec() { docker exec -i "$cid" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
psql_val()  { docker exec "$cid" psql -X -Atq -v ON_ERROR_STOP=0 -U postgres -d postgres -c "$1" 2>&1 || true; }

assert_eq() {
  local label="$1" expected="$2" actual="$3"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  pass "$label (= $actual)"
}
assert_has() {
  local label="$1" pattern="$2" actual="$3"
  [[ "$actual" == *"$pattern"* ]] || fail "$label: esperado conter '$pattern', obtido -> $actual"
  pass "$label ($pattern)"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao acessivel'
pg_image="${AUTH_NO_ROLE_GATE_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
docker run --rm -d --name "$cid" -e POSTGRES_PASSWORD=role_gate_test_only "$pg_image" >/dev/null

ready=false
for _ in $(seq 1 90); do
  markers="$(docker logs "$cid" 2>&1 | grep -c 'database system is ready to accept connections' || true)"
  if [[ "$markers" -ge 2 ]] && docker exec "$cid" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
    ready=true; break
  fi
  sleep 1
done
[[ "$ready" == true ]] || fail 'PostgreSQL 17 descartavel nao ficou pronto'

# ── tabela|politica (SELECT USING(true) TO authenticated), conferido em pg_policies em 12/10/2026 ──
PARES=(
  'audio_memes|Authenticated users can read audio memes'
  'auto_close_config|Authenticated users can view auto-close config'
  'away_messages|Authenticated users can view away messages'
  'business_hours|Authenticated users can view business hours'
  'channel_routing_rules|Authenticated can view routing rules'
  'chatbot_flows|Authenticated can view chatbot flows'
  'csat_auto_config|Authenticated can view csat config'
  'custom_emojis|Authenticated users can view custom emojis'
  'products|Authenticated users can view products'
  'queue_goals|Authenticated users can view queue goals'
  'queue_skill_requirements|Authenticated can view queue skills'
  'queues|Authenticated users can view queues'
  'sales_pipeline_stages|Authenticated can view pipeline stages'
  'sla_configurations|Authenticated users can view SLA configurations'
  'stickers|Authenticated users can view stickers'
  'whatsapp_connection_queues|Authenticated can view connection queues'
  'whatsapp_flows|Authenticated can view whatsapp flows'
  'whatsapp_groups|Authenticated users can view whatsapp groups'
  'whatsapp_templates|Authenticated users can view templates'
  'agent_presence|Authenticated can read all presence'
  'ai_model_prices|authenticated_read_ai_model_prices'
  'departments|departments_select'
  'department_invites|dept_invites_select_authenticated'
  # feature_flags saiu da lista: 20261011150527 derrubou a leitura aberta (o app consome a RPC
  # evaluate_feature_flags e a leitura direta e admin/supervisor). Nada a fechar ali.
  'number_reputation|Authenticated can view reputation'
  'playbooks|Authenticated can view playbooks'
  'talkx_settings|authenticated_read_talkx_settings'
)
total="${#PARES[@]}"

# Complemento: 7 tabelas public.copilot_* (x359) e as 5 que a conferencia do lote achou abertas.
PARES_COPILOT=(
  'copilot_outcomes|copilot_outcomes_select'
  'copilot_objection_catalog|copilot_objection_catalog_select'
  'copilot_usage|copilot_usage_select'
  'copilot_seller_settings|copilot_seller_settings_select'
  'copilot_help_requests|copilot_help_requests_select'
  'copilot_learning_moments|copilot_learning_moments_select'
  'copilot_conversation_scores|copilot_conversation_scores_select'
  # Modelos do Talk X, teste A/B e alertas de crise (conferencia do lote, 27/12/2026).
  'talkx_templates|talkx_templates_select'
  'talkx_template_versions|talkx_template_versions_select'
  'talkx_template_variants|talkx_template_variants_select'
  'campaign_ab_variants|Authenticated can view AB variants'
  'crisis_room_alerts|Authenticated can view crisis alerts'
)
total_copilot="${#PARES_COPILOT[@]}"

# ── identificadores ───────────────────────────────────────────────────────────
user_roleless='a0000000-0000-0000-0000-00000000000a'
user_agent='a0000000-0000-0000-0000-00000000000b'
user_admin='a0000000-0000-0000-0000-00000000000c'
user_super='a0000000-0000-0000-0000-00000000000d'
user_desligado='a0000000-0000-0000-0000-00000000000e'
linha_id='22222222-2222-2222-2222-222222222222'

# ── fixture ───────────────────────────────────────────────────────────────────
psql_exec >/dev/null <<'SQL'
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO PUBLIC;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), current_user) $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;

CREATE TABLE public.user_roles (
  user_id uuid NOT NULL,
  role text NOT NULL,
  PRIMARY KEY (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY,
  is_active boolean
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
SQL

# 27 tabelas: 1 linha cada, RLS ligada, SELECT USING(true) para authenticated (estado atual).
for par in "${PARES[@]}"; do
  t="${par%%|*}"; p="${par##*|}"
  psql_val "CREATE TABLE public.$t (id uuid PRIMARY KEY); ALTER TABLE public.$t ENABLE ROW LEVEL SECURITY; CREATE POLICY \"$p\" ON public.$t FOR SELECT TO authenticated USING (true); GRANT SELECT ON public.$t TO anon, authenticated, service_role; INSERT INTO public.$t (id) VALUES ('$linha_id');" >/dev/null
done

for par in "${PARES_COPILOT[@]}"; do
  t="${par%%|*}"; p="${par##*|}"
  psql_val "CREATE TABLE public.$t (id uuid PRIMARY KEY); ALTER TABLE public.$t ENABLE ROW LEVEL SECURITY; CREATE POLICY \"$p\" ON public.$t FOR SELECT TO authenticated USING (true); GRANT SELECT ON public.$t TO anon, authenticated, service_role; INSERT INTO public.$t (id) VALUES ('$linha_id');" >/dev/null
done

psql_exec >/dev/null <<SQL
ALTER TABLE public.talkx_template_versions ADD COLUMN template_id uuid NOT NULL DEFAULT '$linha_id';
INSERT INTO public.profiles (user_id, is_active) VALUES
  ('$user_roleless', true), ('$user_agent', true), ('$user_admin', true), ('$user_super', true),
  ('$user_desligado', false);
INSERT INTO public.user_roles (user_id, role) VALUES
  ('$user_desligado', 'agent'),
  ('$user_agent', 'agent'),
  ('$user_admin', 'admin'),
  ('$user_super', 'supervisor');
SQL

# Soma as tabelas na sessao do papel informado (lista de pares opcional).
conta_total() {
  local sessao="$1" sql="" par t
  local -a lista=("${PARES[@]}")
  if [[ "${2:-}" == "copilot" ]]; then lista=("${PARES_COPILOT[@]}"); fi
  for par in "${lista[@]}"; do
    t="${par%%|*}"
    sql="${sql}SELECT count(*) FROM public.$t;"
  done
  psql_val "$sessao $sql" | awk '{s+=$1} END {print s+0}'
}

roleless_session="SET ROLE authenticated; SET request.jwt.claim.role = 'authenticated'; SET request.jwt.claim.sub = '$user_roleless';"
agent_session="SET ROLE authenticated; SET request.jwt.claim.role = 'authenticated'; SET request.jwt.claim.sub = '$user_agent';"
admin_session="SET ROLE authenticated; SET request.jwt.claim.role = 'authenticated'; SET request.jwt.claim.sub = '$user_admin';"
desligado_session="SET ROLE authenticated; SET request.jwt.claim.role = 'authenticated'; SET request.jwt.claim.sub = '$user_desligado';"
super_session="SET ROLE authenticated; SET request.jwt.claim.role = 'authenticated'; SET request.jwt.claim.sub = '$user_super';"
svc_session="SET ROLE service_role; SET request.jwt.claim.role = 'service_role'; SET request.jwt.claim.sub = '$user_agent';"
anon_session="SET ROLE anon; SET request.jwt.claim.role = 'anon';"

# ═════════════════════════════════════════════════════════════════════════════
# RED — antes do gate: authenticated sem papel le as ${total} tabelas
# ═════════════════════════════════════════════════════════════════════════════
red_roleless="$(conta_total "$roleless_session")"
assert_eq 'RED: authenticated sem papel le as ${total} tabelas (defeito vivo)' "$total" "$red_roleless"
red_agent="$(conta_total "$agent_session")"
assert_eq 'RED: authenticated com papel tambem le (acesso legitimo)' "$total" "$red_agent"

# ═════════════════════════════════════════════════════════════════════════════
# GREEN — aplica o gate (migration real)
# ═════════════════════════════════════════════════════════════════════════════
psql_exec < "$migration_gate" >/dev/null || fail 'migration do gate nao aplicou (GREEN)'
pass "migration do gate aplicada ($(basename "$migration_gate"))"

# ── 1) authenticated sem papel -> 0 ──────────────────────────────────────────
green_roleless="$(conta_total "$roleless_session")"
assert_eq '1. authenticated sem papel le 0 nas ${total} tabelas' '0' "$green_roleless"
roleless_one="$(psql_val "$roleless_session SELECT count(*) FROM public.departments")"
assert_eq '1. amostra: sem papel nao le departments' '0' "$roleless_one"

assert_eq '1. conta desativada, mesmo com papel, le 0 nas ${total} tabelas' '0' "$(conta_total "$desligado_session")"

# ── 2) authenticated com papel -> acesso de antes ────────────────────────────
green_agent="$(conta_total "$agent_session")"
assert_eq '2. agente com papel continua lendo as ${total} tabelas' "$total" "$green_agent"

# ── 3) admin e supervisor ────────────────────────────────────────────────────
green_admin="$(conta_total "$admin_session")"
assert_eq '3. admin le as ${total} tabelas' "$total" "$green_admin"
green_super="$(conta_total "$super_session")"
assert_eq '3. supervisor le as ${total} tabelas' "$total" "$green_super"

# ── 4) service_role le; anon nao le (sem politica para anon) ─────────────────
green_svc="$(conta_total "$svc_session")"
assert_eq '4. service_role le as ${total} tabelas' "$total" "$green_svc"
green_anon="$(conta_total "$anon_session")"
assert_eq '4. anon segue sem ler (0 nas ${total} tabelas)' '0' "$green_anon"

# ── 5) as ${total} politicas passaram a usar o helper ──────────────────────────────
com_gate="$(psql_val "SELECT count(*) FROM pg_policies WHERE schemaname='public' AND cmd='SELECT' AND qual LIKE '%user_has_any_app_role%'")"
assert_eq '5. politicas de SELECT usando o helper' "$total" "$com_gate"
sem_gate="$(psql_val "SELECT count(*) FROM pg_policies WHERE schemaname='public' AND cmd='SELECT' AND qual = 'true' AND tablename NOT LIKE 'copilot%' AND tablename NOT IN ('talkx_templates','talkx_template_versions','talkx_template_variants','campaign_ab_variants','crisis_room_alerts')")"
assert_eq '5. nenhuma politica de SELECT com qual = true sobrou no escopo do gate' '0' "$sem_gate"
helper_ok="$(psql_val "SELECT has_function_privilege('authenticated', 'public.user_has_any_app_role()', 'EXECUTE')::text")"
assert_eq '6. authenticated tem EXECUTE no helper' 'true' "$helper_ok"
helper_anon="$(psql_val "SELECT has_function_privilege('anon', 'public.user_has_any_app_role()', 'EXECUTE')::text")"
assert_eq '6. anon nao tem EXECUTE no helper' 'false' "$helper_anon"
helper_pub="$(psql_val "SELECT EXISTS (SELECT 1 FROM aclexplode(coalesce((SELECT proacl FROM pg_proc WHERE oid='public.user_has_any_app_role()'::regprocedure), acldefault('f',(SELECT proowner FROM pg_proc WHERE oid='public.user_has_any_app_role()'::regprocedure)))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE')::text")"
assert_eq '6. PUBLIC sem EXECUTE no helper' 'false' "$helper_pub"

# ── 7) idempotencia ──────────────────────────────────────────────────────────
# ── 9) complemento: Copiloto, modelos do Talk X, teste A/B e crise tambem fecham ─
red_copilot="$(conta_total "$roleless_session" copilot)"
assert_eq 'RED: sem papel le as tabelas do complemento (defeito vivo)' "$total_copilot" "$red_copilot"
[[ -n "$migration_complemento" && -f "$migration_complemento" ]] || fail 'migration complemento nao encontrada'
psql_exec < "$migration_complemento" >/dev/null || fail 'migration complemento nao aplicou'
pass "migration complemento aplicada ($(basename "$migration_complemento"))"
assert_eq '9. sem papel le 0 nas tabelas do complemento' '0' "$(conta_total "$roleless_session" copilot)"
assert_eq '9. agente continua lendo as tabelas do complemento' "$total_copilot" "$(conta_total "$agent_session" copilot)"
assert_eq '9. admin continua lendo as tabelas do complemento' "$total_copilot" "$(conta_total "$admin_session" copilot)"
assert_eq '9. conta desativada le 0 nas tabelas do complemento' '0' "$(conta_total "$desligado_session" copilot)"
assert_eq '9. anon segue sem ler as tabelas do complemento' '0' "$(conta_total "$anon_session" copilot)"
copilot_gate="$(psql_val "SELECT count(*) FROM pg_policies WHERE schemaname='public' AND cmd='SELECT' AND qual='true'")"
assert_eq '9. nenhuma politica SELECT true sobrou em tabela nenhuma da fixture' '0' "$copilot_gate"
psql_exec < "$migration_complemento" >/dev/null || fail 'migration complemento nao reaplicou (idempotencia)'
pass '9. migration complemento reaplicada sem erro (idempotencia)'

psql_exec < "$migration_gate" >/dev/null || fail 'migration do gate nao reaplicou (idempotencia)'
pass 'migration do gate reaplicada sem erro (idempotencia)'
again="$(conta_total "$roleless_session")"
assert_eq '7. sem papel segue lendo 0 apos reaplicar' '0' "$again"

echo "[OK] R3 (authenticated sem papel): as ${total} politicas de SELECT exigem papel de app; agente/admin/supervisor e service_role mantem o acesso; anon nao le; helper so executavel por authenticated."
