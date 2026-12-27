#!/usr/bin/env bash
# Harness descartavel (postgres:17-alpine): public.save_talkx_template_variants.
# Aplica a criacao da funcao (20261010151242), o gatilho real de soma de pesos, a trava real de
# UPDATE do template (guard_talkx_template_update, de 20261206090000) e a correcao
# (20261226141300), sobre o formato de talkx_recipients do banco oficial (sem template_id).
# RED: TALKX_VARIANTS_MIGRATION_FILE=supabase/migrations/20261010151242_save_talkx_template_variants.sql
# A chamada da RPC sai de `SET LOCAL ROLE authenticated` + claims (auth.uid() real).
# Casos: (a) EXECUTE p/ authenticated; (b) anon sem EXECUTE; (c) not_authorized;
# (d) template_not_found; (e) stale_template; (f) 0 variantes; (g) variante com
# destinatario nao removida; (h) pesos != 100; (i) variante sem texto; (j) invalid_label;
# (k) duplicate_label; (l) variant_not_found; (m) payload nao-array; (n) peso nulo/<=0;
# (o) id nao-uuid; (p) sucesso 2 variantes; (q) sucesso 3 variantes; (r) id preservado;
# (u) destinatario com variant_id NULL + []; (v) peso gigante/>100; (w) troca A<->B.
# (s) remocao sem destinatario; (t) id preservado com label trocado; (x) dois e tres textos;
# (y) remocao com destinatario na variante que sai x na que fica; (z) duas gravacoes juntas.
# (ab) encolher de 2 para 1 variante.
# Salvar variantes nao pode alterar talkx_templates.updated_at (a trava recusaria).
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
base_migration="$repo_root/supabase/migrations/20261010151242_save_talkx_template_variants.sql"
weights_migration="$repo_root/supabase/migrations/20261011000021_talkx_ab_weights_constraint.sql"
guard_migration="$repo_root/supabase/migrations/20261206090000_x096_interactive_no_template.sql"
migration="${TALKX_VARIANTS_MIGRATION_FILE:-$repo_root/supabase/migrations/20261226141300_talkx_variantes_ab_com_texto.sql}"
fail() { printf '[FALHA] %s\n' "$1" >&2; failures=$((failures + 1)); }
failures=0
psql_test() { docker exec -i "$container_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }

test_password='talkx_variants_test_only'
container_name="talkx-variants-$RANDOM$RANDOM"
cleanup() { if [[ "$container_name" =~ ^talkx-variants-[0-9]+$ ]]; then docker rm -f -v "$container_name" >/dev/null 2>&1 || true; fi; }
trap cleanup EXIT INT TERM

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao acessivel'
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD="$test_password" postgres:17-alpine >/dev/null

ready=false
for _ in $(seq 1 90); do
  markers="$(docker logs "$container_name" 2>&1 | grep -c 'database system is ready to accept connections' || true)"
  if [[ "$markers" -ge 2 ]] && docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
    ready=true; break
  fi
  sleep 1
done
[[ "$ready" == true ]] || fail 'PostgreSQL 17 descartavel nao ficou pronto'

# ---- identificadores do teste ----
profile_owner='40000000-0000-0000-0000-000000000001'
user_owner='50000000-0000-0000-0000-000000000001'
profile_admin='40000000-0000-0000-0000-000000000002'
user_admin='50000000-0000-0000-0000-000000000002'
profile_other='40000000-0000-0000-0000-000000000003'
user_other='50000000-0000-0000-0000-000000000003'
template_id='60000000-0000-0000-0000-000000000001'
variant_id='70000000-0000-0000-0000-000000000001'
recipient_id='80000000-0000-0000-0000-000000000001'
campaign_id='90000000-0000-0000-0000-000000000001'

# ---- fixtures minimos: auth, profiles, roles, tabelas talkx ----
psql_test >/dev/null <<'SQL'
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO PUBLIC;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.role', true), '')::text
$$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
CREATE ROLE service_role NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE anon NOLOGIN;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  role text NOT NULL DEFAULT 'agent'
);

CREATE TABLE public.user_roles (
  user_id uuid NOT NULL,
  role text NOT NULL,
  PRIMARY KEY (user_id, role)
);

CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('admin', 'supervisor')
  )
$$;
GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) TO authenticated, anon, service_role;

CREATE TABLE public.talkx_templates (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'geral',
  content text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft',
  description text,
  media_url text,
  media_type text,
  tags text[],
  custom_variables text[],
  interactive jsonb,
  use_count integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- o que a trava de UPDATE consulta
CREATE TABLE public.talkx_template_versions (
  template_id uuid, created_at timestamptz, saved_by uuid, name text, description text,
  category text, content text, media_url text, media_type text, tags text[], status text,
  custom_variables text[]
);
CREATE FUNCTION public.get_profile_id_for_user(_user_id uuid) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.profiles WHERE user_id = _user_id
$$;

CREATE TABLE public.talkx_template_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.talkx_templates(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (label IN ('A', 'B', 'C')),
  content text NOT NULL,
  media_url text,
  media_type text,
  weight integer NOT NULL DEFAULT 50 CHECK (weight > 0 AND weight <= 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (template_id, label),
  CONSTRAINT talkx_template_variants_content_check CHECK (length(content) BETWEEN 1 AND 65536)
);

CREATE TABLE public.talkx_campaigns (
  id uuid PRIMARY KEY,
  template_id uuid REFERENCES public.talkx_templates(id) ON DELETE SET NULL
);

CREATE TABLE public.talkx_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.talkx_campaigns(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES public.talkx_template_variants(id) ON DELETE SET NULL,
  contact_id uuid,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- RLS ligado; a RPC e SECURITY DEFINER (roda como o dono), logo nao depende de policy no harness.
ALTER TABLE public.talkx_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.talkx_template_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.talkx_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.talkx_recipients ENABLE ROW LEVEL SECURITY;
SQL

# ---- criacao do owner, admin e outro usuario ----
psql_test >/dev/null <<SQL
INSERT INTO public.profiles (id, user_id, role) VALUES
  ('$profile_owner', '$user_owner', 'agent'),
  ('$profile_admin', '$user_admin', 'admin'),
  ('$profile_other', '$user_other', 'agent');
INSERT INTO public.user_roles (user_id, role) VALUES ('$user_admin', 'admin');
INSERT INTO public.talkx_templates (id, name, category, content, status, created_by)
VALUES ('$template_id', 'template teste', 'geral', 'conteudo original', 'approved', '$profile_owner');
INSERT INTO public.talkx_campaigns (id, template_id) VALUES ('$campaign_id', '$template_id');
SQL

# ---- aplicar a migration da funcao ----
[[ -f "$migration" ]] || fail "migration ausente: $migration"
psql_test < "$base_migration" >/dev/null
psql_test < "$weights_migration" >/dev/null
{
  awk '/^CREATE OR REPLACE FUNCTION public.guard_talkx_template_update\(\)/{f=1} f{print} f&&/^\$function\$;$/{exit}' "$guard_migration"
  echo 'CREATE TRIGGER trg_guard_talkx_template_update BEFORE UPDATE ON public.talkx_templates FOR EACH ROW EXECUTE FUNCTION public.guard_talkx_template_update();'
} | psql_test >/dev/null
psql_test < "$migration" >/dev/null || fail 'GREEN: a migration save_talkx_template_variants falhou ao aplicar'

# ---- helpers ----
call_rpc() { # $1=template $2=uid $3=expected_updated_at $4=variants json
  local sql
  sql="$(printf 'BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = %s; SET LOCAL request.jwt.claim.role = %s; SELECT public.save_talkx_template_variants(%s::uuid, %s, %s::jsonb); COMMIT;' \
    "'$2'" "'authenticated'" "'$1'" "$3" "'$4'")"
  psql_test -Atqc "$sql" || true
}
assert_ok()  { [[ "$1" == *'"ok": true'*  ]] || fail "$2: esperava ok=true (got: $1)"; }
assert_err() { [[ "$1" == *'"ok": false'* ]] || fail "$3: esperava ok=false (got: $1)"; [[ "$1" == *"$2"* ]] || fail "$3: esperava $2 (got: $1)"; }
variant_count() { psql_test -Atqc "SELECT COUNT(*) FROM public.talkx_template_variants WHERE template_id = '$template_id'"; }
expected_ts() { psql_test -Atqc "SELECT updated_at FROM public.talkx_templates WHERE id = '$template_id'"; }
expected_arg() { printf "'%s'::timestamptz" "$(expected_ts)"; }

# (a) authenticated tem EXECUTE
[[ "$(psql_test -Atqc "SELECT has_function_privilege('authenticated', 'public.save_talkx_template_variants(uuid, timestamptz, jsonb)', 'EXECUTE')")" == 't' ]] \
  || fail 'GREEN: authenticated deveria ter EXECUTE na RPC'

# (b) anon nao tem EXECUTE
[[ "$(psql_test -Atqc "SELECT has_function_privilege('anon', 'public.save_talkx_template_variants(uuid, timestamptz, jsonb)', 'EXECUTE')")" == 'f' ]] \
  || fail 'GREEN: anon nao deveria ter EXECUTE na RPC'

# (c) usuario sem permissao -> not_authorized
assert_err "$(call_rpc "$template_id" "$user_other" NULL '[{"label":"A","content":"conteudo","weight":100}]')" not_authorized 'usuario sem permissao'

# (d) template inexistente -> template_not_found
assert_err "$(call_rpc '00000000-0000-0000-0000-000000000099' "$user_owner" NULL '[{"label":"A","content":"conteudo","weight":100}]')" template_not_found 'template inexistente'

# (e) optimistic locking -> stale_template
psql_test -Atqc "SET session_replication_role = replica; UPDATE public.talkx_templates SET updated_at = '2020-01-01' WHERE id = '$template_id'" >/dev/null
assert_err "$(call_rpc "$template_id" "$user_owner" "'2019-01-01'::timestamptz" '[{"label":"A","content":"conteudo","weight":100}]')" stale_template 'updated_at divergido'
psql_test -Atqc "SET session_replication_role = replica; UPDATE public.talkx_templates SET updated_at = now() WHERE id = '$template_id'" >/dev/null

# (f) 0 variantes permitido
psql_test -Atqc "DELETE FROM public.talkx_template_variants WHERE template_id = '$template_id'" >/dev/null
r="$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[]')"
assert_ok "$r" '0 variantes'
[[ "$(variant_count)" == 0 ]] || fail '0 variantes: esperava 0 linhas'

# (g) variante com destinatario nao pode ser removida
psql_test >/dev/null <<SQL
INSERT INTO public.talkx_template_variants (id, template_id, label, content, weight)
VALUES ('$variant_id', '$template_id', 'A', 'conteudo variante', 100);
INSERT INTO public.talkx_recipients (id, campaign_id, variant_id) VALUES ('$recipient_id', '$campaign_id', '$variant_id');
SQL
assert_err "$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[]')" talkx_variant_in_use 'variante com destinatario'
psql_test >/dev/null <<SQL
DELETE FROM public.talkx_recipients WHERE id = '$recipient_id';
DELETE FROM public.talkx_template_variants WHERE id = '$variant_id';
SQL

# (h) pesos != 100
assert_err "$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"label":"A","content":"conteudo","weight":50},{"label":"B","content":"conteudo B","weight":40}]')" weights_must_sum_to_100 'peso != 100'

# (i) toda variante precisa de texto
assert_err "$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"label":"A","content":"","weight":50},{"label":"B","content":"","weight":50}]')" variant_content_required 'conteudo vazio'
assert_err "$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"label":"A","content":"conteudo A","weight":50},{"label":"B","content":"","weight":50}]')" variant_content_required 'uma variante vazia'
assert_err "$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"label":"A","content":"conteudo A","weight":50},{"label":"B","content":" \n\t ","weight":50}]')" variant_content_required 'so espacos e quebras'
assert_err "$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"label":"A","content":"conteudo A","weight":50},{"label":"B","weight":50}]')" variant_content_required 'conteudo ausente'

# (j) label invalido
assert_err "$(call_rpc "$template_id" "$user_owner" NULL '[{"label":"D","content":"conteudo","weight":50},{"label":"A","content":"conteudo","weight":50}]')" invalid_label 'label invalido'

# (k) label duplicado
assert_err "$(call_rpc "$template_id" "$user_owner" NULL '[{"label":"A","content":"conteudo A","weight":50},{"label":"A","content":"conteudo","weight":50}]')" duplicate_label 'label duplicado'

# (l) id inexistente -> variant_not_found
assert_err "$(call_rpc "$template_id" "$user_owner" NULL '[{"id":"00000000-0000-0000-0000-000000000099","label":"A","content":"conteudo","weight":50},{"label":"B","content":"conteudo B","weight":50}]')" variant_not_found 'id inexistente'

# (p) sucesso: 2 variantes, um controle, soma 100
psql_test -Atqc "DELETE FROM public.talkx_template_variants WHERE template_id = '$template_id'" >/dev/null
r="$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"label":"A","content":"conteudo A","weight":60},{"label":"B","content":"conteudo B","weight":40}]')"
assert_ok "$r" 'sucesso 2 variantes'
[[ "$r" == *'"saved_count": 2'* ]] || fail "2 variantes: esperava saved_count 2 (got: $r)"
[[ "$(variant_count)" == 2 ]] || fail '2 variantes: esperava 2 linhas'
id_a="$(psql_test -Atqc "SELECT id FROM public.talkx_template_variants WHERE template_id = '$template_id' AND label = 'A'")"

# (q) sucesso: 3 variantes (atualiza A por id, cria B e C)
r="$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"id":"'"$id_a"'","label":"A","content":"conteudo A v2","weight":40},{"label":"B","content":"conteudo B","weight":30},{"label":"C","content":"conteudo C","weight":30}]')"
assert_ok "$r" 'sucesso 3 variantes'
[[ "$r" == *'"saved_count": 3'* ]] || fail "3 variantes: esperava saved_count 3 (got: $r)"
[[ "$(variant_count)" == 3 ]] || fail '3 variantes: esperava 3 linhas'

# (r) id existente preservado com conteudo novo
r="$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"id":"'"$id_a"'","label":"A","content":"conteudo A v3","weight":40},{"label":"B","content":"conteudo B","weight":30},{"label":"C","content":"conteudo C","weight":30}]')"
assert_ok "$r" 'id preservado'
[[ "$(variant_count)" == 3 ]] || fail 'id preservado: contagem mudou'
[[ "$(psql_test -Atqc "SELECT content FROM public.talkx_template_variants WHERE id = '$id_a'")" == 'conteudo A v3' ]] || fail 'id preservado: conteudo nao atualizado'
[[ "$(psql_test -Atqc "SELECT COUNT(*) FROM public.talkx_template_variants WHERE id = '$id_a'")" == 1 ]] || fail 'id preservado: id sumiu'

# (s) variante sem destinatario e removida (B e C saem, voltam como novos)
r="$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"id":"'"$id_a"'","label":"A","content":"conteudo A v3","weight":60},{"label":"B","content":"conteudo B","weight":40}]')"
assert_ok "$r" 'remocao sem destinatario'
[[ "$(variant_count)" == 2 ]] || fail 'remocao: esperava 2 linhas'
[[ "$(psql_test -Atqc "SELECT COUNT(*) FROM public.talkx_template_variants WHERE template_id = '$template_id' AND label = 'C'")" == 0 ]] || fail 'remocao: label C deveria sumir'
id_b="$(psql_test -Atqc "SELECT id FROM public.talkx_template_variants WHERE template_id = '$template_id' AND label = 'B'")"

# (t) id existente preservado com label trocado (A -> C), sem colisao
r="$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"id":"'"$id_a"'","label":"C","content":"conteudo A v4","weight":60},{"id":"'"$id_b"'","label":"B","content":"conteudo B","weight":40}]')"
assert_ok "$r" 'id preservado com label trocado'
[[ "$(psql_test -Atqc "SELECT label FROM public.talkx_template_variants WHERE id = '$id_a'")" == 'C' ]] || fail 'label trocado: id_a deveria estar em C'
[[ "$(psql_test -Atqc "SELECT label FROM public.talkx_template_variants WHERE id = '$id_b'")" == 'B' ]] || fail 'label trocado: id_b deveria seguir em B'
[[ "$(variant_count)" == 2 ]] || fail 'label trocado: esperava 2 linhas'

# (m) payload nao-array -> invalid_variants_payload
assert_err "$(call_rpc "$template_id" "$user_owner" NULL '{"a":1}')" invalid_variants_payload 'payload nao-array'

# (n) peso nulo / <= 0 -> invalid_weight
assert_err "$(call_rpc "$template_id" "$user_owner" NULL '[{"label":"A","content":"conteudo","weight":null},{"label":"B","content":"conteudo B","weight":100}]')" invalid_weight 'peso nulo'
assert_err "$(call_rpc "$template_id" "$user_owner" NULL '[{"label":"A","content":"conteudo","weight":0},{"label":"B","content":"conteudo B","weight":100}]')" invalid_weight 'peso zero'

# (o) id nao-uuid -> invalid_variant_id
assert_err "$(call_rpc "$template_id" "$user_owner" NULL '[{"id":"nao-uuid","label":"A","content":"conteudo","weight":50},{"label":"B","content":"conteudo B","weight":50}]')" invalid_variant_id 'id nao-uuid'

# (v) peso gigante ou > 100 -> invalid_weight (sem excecao integer out of range)
assert_err "$(call_rpc "$template_id" "$user_owner" NULL '[{"label":"A","content":"conteudo","weight":99999999999},{"label":"B","content":"conteudo B","weight":1}]')" invalid_weight 'peso gigante'
assert_err "$(call_rpc "$template_id" "$user_owner" NULL '[{"label":"A","content":"conteudo","weight":101},{"label":"B","content":"conteudo B","weight":0}]')" invalid_weight 'peso > 100'

# (w) troca de label entre duas sobreviventes (A->B e B->A) -> label_conflict, sem unique_violation
psql_test -Atqc "DELETE FROM public.talkx_template_variants WHERE template_id = '$template_id'" >/dev/null
psql_test >/dev/null <<SQL
INSERT INTO public.talkx_template_variants (template_id, label, content, weight)
VALUES ('$template_id', 'A', 'conteudo A', 50),
       ('$template_id', 'B', 'conteudo B', 50);
SQL
swap_a="$(psql_test -Atqc "SELECT id FROM public.talkx_template_variants WHERE template_id = '$template_id' AND label = 'A'")"
swap_b="$(psql_test -Atqc "SELECT id FROM public.talkx_template_variants WHERE template_id = '$template_id' AND label = 'B'")"
assert_err "$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"id":"'"$swap_a"'","label":"B","content":"conteudo A","weight":50},{"id":"'"$swap_b"'","label":"A","content":"conteudo B","weight":50}]')" label_conflict 'troca A<->B'
[[ "$(variant_count)" == 2 ]] || fail 'troca A<->B: esperava 2 linhas intactas'
[[ "$(psql_test -Atqc "SELECT label FROM public.talkx_template_variants WHERE id = '$swap_a'")" == 'A' ]] || fail 'troca A<->B: id_a deveria seguir em A'
[[ "$(psql_test -Atqc "SELECT label FROM public.talkx_template_variants WHERE id = '$swap_b'")" == 'B' ]] || fail 'troca A<->B: id_b deveria seguir em B'

# (u) destinatario sem variante (variant_id NULL) nao bloqueia salvar []
psql_test >/dev/null <<SQL
INSERT INTO public.talkx_recipients (id, campaign_id, variant_id) VALUES ('80000000-0000-0000-0000-000000000002', '$campaign_id', NULL);
SQL
r="$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[]')"
assert_ok "$r" 'destinatario sem variante + []'
[[ "$(variant_count)" == 0 ]] || fail 'destinatario sem variante: esperava 0 linhas'
psql_test -Atqc "DELETE FROM public.talkx_recipients WHERE campaign_id = '$campaign_id'" >/dev/null

# (x) dois e tres textos diferentes (o que a tela envia) salvam e reabrem iguais
ts_before="$(expected_ts)"
psql_test -Atqc "DELETE FROM public.talkx_template_variants WHERE template_id = '$template_id'" >/dev/null
r="$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"label":"A","content":"texto um","weight":50},{"label":"B","content":"texto dois","weight":50}]')"
assert_ok "$r" 'dois textos'
rows() { psql_test -Atqc "SELECT string_agg(label || ':' || content || ':' || weight, ',' ORDER BY label) FROM public.talkx_template_variants WHERE template_id = '$template_id'"; }
[[ "$(rows)" == 'A:texto um:50,B:texto dois:50' ]] || fail "dois textos: estado inesperado ($(rows))"
x_a="$(psql_test -Atqc "SELECT id FROM public.talkx_template_variants WHERE template_id = '$template_id' AND label = 'A'")"
x_b="$(psql_test -Atqc "SELECT id FROM public.talkx_template_variants WHERE template_id = '$template_id' AND label = 'B'")"
r="$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"id":"'"$x_a"'","label":"A","content":"texto um","weight":34},{"id":"'"$x_b"'","label":"B","content":"texto dois","weight":33},{"label":"C","content":"texto tres","weight":33}]')"
assert_ok "$r" 'tres textos'
[[ "$(rows)" == 'A:texto um:34,B:texto dois:33,C:texto tres:33' ]] || fail "tres textos: estado inesperado ($(rows))"
x_c="$(psql_test -Atqc "SELECT id FROM public.talkx_template_variants WHERE template_id = '$template_id' AND label = 'C'")"
[[ "$(expected_ts)" == "$ts_before" ]] || fail 'salvar variantes alterou o updated_at do template'
# variante vazia e recusada sem tocar no que ja estava gravado
assert_err "$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"id":"'"$x_a"'","label":"A","content":"outro","weight":50},{"id":"'"$x_b"'","label":"B","content":"","weight":50}]')" variant_content_required 'vazia sobre existente'
[[ "$(rows)" == 'A:texto um:34,B:texto dois:33,C:texto tres:33' ]] || fail "vazia: apagou ou alterou o existente ($(rows))"

# (y) destinatario trava a remocao da variante dele, e so dela
psql_test -Atqc "INSERT INTO public.talkx_recipients (campaign_id, variant_id) VALUES ('$campaign_id', '$x_c')" >/dev/null
assert_err "$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"id":"'"$x_a"'","label":"A","content":"texto um","weight":50},{"id":"'"$x_b"'","label":"B","content":"texto dois","weight":50}]')" talkx_variant_in_use 'remover variante enviada'
[[ "$(variant_count)" == 3 ]] || fail 'remover variante enviada: esperava 3 linhas intactas'
r="$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"id":"'"$x_a"'","label":"A","content":"texto um","weight":50},{"id":"'"$x_c"'","label":"C","content":"texto tres","weight":50}]')"
assert_ok "$r" 'remover variante sem envio'
[[ "$(rows)" == 'A:texto um:50,C:texto tres:50' ]] || fail "remover sem envio: estado inesperado ($(rows))"
# destinatario de variante de OUTRO template nao trava este
other_template='60000000-0000-0000-0000-000000000002'
psql_test >/dev/null <<SQL
DELETE FROM public.talkx_recipients WHERE campaign_id = '$campaign_id';
INSERT INTO public.talkx_templates (id, name, created_by) VALUES ('$other_template', 'outro', '$profile_owner');
INSERT INTO public.talkx_template_variants (id, template_id, label, content, weight)
VALUES ('$variant_id', '$other_template', 'A', 'outro template', 100);
INSERT INTO public.talkx_recipients (campaign_id, variant_id) VALUES ('$campaign_id', '$variant_id');
SQL
assert_ok "$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[]')" 'destinatario de outro template'
[[ "$(variant_count)" == 0 ]] || fail 'destinatario de outro template: esperava 0 linhas'

# (ab) a tela encolhe o teste de 2 para 1: em chamadas separadas a soma de pesos recusa
# (nas duas ordens); o lote de 1 variante apaga a outra e leva a sobrevivente a 100.
psql_test -Atqc "DELETE FROM public.talkx_template_variants WHERE template_id = '$template_id'" >/dev/null
assert_ok "$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"label":"A","content":"texto um","weight":50},{"label":"B","content":"texto dois","weight":50}]')" 'dois para um: montar'
s_a="$(psql_test -Atqc "SELECT id FROM public.talkx_template_variants WHERE template_id = '$template_id' AND label = 'A'")"
only_a="$(psql_test -Atqc "UPDATE public.talkx_template_variants SET weight = 100 WHERE id = '$s_a'" 2>&1 || true)"
[[ "$only_a" == *'sum to 150'* ]] || fail "dois para um: gravar so a sobrevivente deveria somar 150 (got: $only_a)"
only_del="$(psql_test -Atqc "DELETE FROM public.talkx_template_variants WHERE template_id = '$template_id' AND id <> '$s_a'" 2>&1 || true)"
[[ "$only_del" == *'sum to 50'* ]] || fail "dois para um: apagar so a outra deveria somar 50 (got: $only_del)"
assert_err "$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"id":"'"$s_a"'","label":"A","content":"texto um","weight":50}]')" weights_must_sum_to_100 'uma variante com peso 50'
r="$(call_rpc "$template_id" "$user_owner" "$(expected_arg)" '[{"id":"'"$s_a"'","label":"A","content":"texto um","weight":100}]')"
assert_ok "$r" 'dois para um'
[[ "$r" == *'"removed_count": 1'* ]] || fail "dois para um: esperava removed_count 1 (got: $r)"
[[ "$(rows)" == 'A:texto um:100' ]] || fail "dois para um: estado inesperado ($(rows))"
[[ "$(psql_test -Atqc "SELECT id FROM public.talkx_template_variants WHERE template_id = '$template_id'")" == "$s_a" ]] || fail 'dois para um: id da sobrevivente mudou'
assert_err "$(call_rpc "$template_id" "$user_owner" NULL '[{"label":"A","content":"a","weight":25},{"label":"B","content":"b","weight":25},{"label":"C","content":"c","weight":25},{"label":"C","content":"d","weight":25}]')" invalid_variant_count 'quatro variantes'

# (z) duas gravacoes ao mesmo tempo: a segunda espera a primeira (sem unique_violation)
concurrent_save() { # $1=rotulo do texto $2=expected_updated_at $3=segundos segurando a transacao
  psql_test -Atq 2>&1 <<SQL || true
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '$user_owner';
SELECT public.save_talkx_template_variants('$template_id'::uuid, $2, '[{"label":"A","content":"$1 A","weight":50},{"label":"B","content":"$1 B","weight":50}]'::jsonb);
SELECT pg_sleep($3);
COMMIT;
SQL
}
out_dir="$(mktemp -d)"
concurrent_save primeira NULL 3 >"$out_dir/primeira" &
sleep 1
second="$(concurrent_save segunda NULL 0)"
wait
assert_ok "$(cat "$out_dir/primeira")" 'concorrencia: primeira'
assert_ok "$second" 'concorrencia: segunda'
[[ "$(rows)" == 'A:segunda A:50,B:segunda B:50' ]] || fail "concorrencia: estado inesperado ($(rows))"
rm -rf "$out_dir"

if [[ "$failures" -eq 0 ]]; then
  printf '[OK] save_talkx_template_variants: todas as provas GREEN passaram\n'
else
  printf '[FALHA] save_talkx_template_variants: %s prova(s) falharam\n' "$failures" >&2
  exit 1
fi
