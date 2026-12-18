#!/usr/bin/env bash
#
# C12 (tabelas sem consumidor): prova, em PostgreSQL 17 descartável, o contrato das duas
# migrations que dão consumidor a tabelas órfãs:
#   - 20261209032210_entity_versions_playbooks.sql  (gatilho entity_versions_snapshot)
#   - 20261209032200_crisis_room_alerts_dedupe.sql  (1 alerta ATIVO por métrica)
#
# Cenários que o teste obriga a valer (papéis reais: authenticated + claim `sub`, nunca postgres):
#   1. INSERT/UPDATE/DELETE em playbooks geram versões 1..3 ('Criado', 'Editado: nome', 'Excluído');
#   2. changed_by = auth.uid() de quem mudou; data = linha completa (o DELETE guarda a linha antiga);
#   3. UPDATE que só mexe em updated_at (ou não muda nada) NÃO gera versão;
#   4. authenticated NÃO insere em entity_versions (RLS) nem executa a função do gatilho;
#   5. só admin/supervisor lê entity_versions (agente comum lê 0 linhas);
#   6. retenção: 50 versões por entidade (as mais antigas saem, a numeração continua);
#   7. restaurar excluído (recriar com o mesmo id) gera NOVA versão (nunca reescreve a antiga);
#   8. crisis_room_alerts: segundo alerta ATIVO da mesma métrica dá 23505; métrica diferente e
#      alerta inativo passam; depois de desativar o ativo, abre-se outro.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
mig_versions="$repo_root/supabase/migrations/20261209032210_entity_versions_playbooks.sql"
mig_crisis="$repo_root/supabase/migrations/20261209032200_crisis_room_alerts_dedupe.sql"
postgres_image="${C12_TEST_POSTGRES_IMAGE:-${POSTGRES_TEST_IMAGE:-postgres:17-alpine}}"
container_name="zapp-c12-entity-versions-test-$$"
passed=0

admin_user="11111111-1111-1111-1111-111111111111"
agent_user="22222222-2222-2222-2222-222222222222"
pb_id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"

cleanup() {
  if [[ "$container_name" =~ ^zapp-c12-entity-versions-test-[0-9]+$ ]]; then
    docker rm -f "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }

psql_script() { docker exec -i "$container_name" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres; }
psql_query() { docker exec "$container_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"; }

# Executa SQL como um ator autenticado (papel authenticated + claim `sub`) e devolve a saída.
as_user() {
  local sub="$1" sql="$2"
  docker exec -i "$container_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres <<SQL
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '$sub';
$sql
COMMIT;
SQL
}

# Igual a as_user, mas espera FALHA: devolve saída+status sem abortar o teste.
as_user_denied() {
  local sub="$1" sql="$2" out_var="$3" status_var="$4" output status
  set +e
  output="$(docker exec -i "$container_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres 2>&1 <<SQL
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '$sub';
$sql
COMMIT;
SQL
)"
  status=$?
  set -e
  printf -v "$out_var" '%s' "$output"
  printf -v "$status_var" '%s' "$status"
}

assert_eq() {
  local label="$1" expected="$2" actual="$3"
  if [[ "$actual" != "$expected" ]]; then
    fail "$label: esperado '$expected', obtido '$actual'"
  fi
  ((passed += 1))
  printf '[PASS] %s (= %s)\n' "$label" "$actual"
}

assert_denied() {
  local label="$1" output="$2" status="$3" needle="$4"
  if (( status == 0 )); then
    fail "$label: a operação deveria falhar, mas saiu 0"
  fi
  if [[ "$output" != *"$needle"* ]]; then
    printf '%s\n' "$output" >&2
    fail "$label: faltou '$needle' no erro"
  fi
  ((passed += 1))
  printf '[PASS] %s (negado: %s)\n' "$label" "$needle"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only \
  "$postgres_image" >/dev/null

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
[[ "$ready" == true ]] || fail 'PostgreSQL de teste não iniciou'

# --- Fixture: o mínimo real que as migrations tocam (mesmas RLS/grants vivas). -----------
psql_script >/dev/null <<'SQL'
CREATE SCHEMA IF NOT EXISTS auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

DO $zap$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $zap$;
DO $zap$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END $zap$;
DO $zap$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END $zap$;
ALTER ROLE service_role BYPASSRLS;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

CREATE TABLE public.user_roles (user_id uuid NOT NULL, role text NOT NULL);
CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin', 'supervisor'))
$$;
GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) TO authenticated, service_role;

CREATE TABLE public.profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL UNIQUE);

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

-- playbooks: mesma definição/RLS de 20260409014536.
CREATE TABLE public.playbooks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'general',
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.playbooks ENABLE ROW LEVEL SECURITY;
CREATE POLICY pb_sel ON public.playbooks FOR SELECT TO authenticated USING (true);
CREATE POLICY pb_ins ON public.playbooks FOR INSERT TO authenticated WITH CHECK (public.is_admin_or_supervisor(auth.uid()));
CREATE POLICY pb_upd ON public.playbooks FOR UPDATE TO authenticated USING (public.is_admin_or_supervisor(auth.uid()));
CREATE POLICY pb_del ON public.playbooks FOR DELETE TO authenticated USING (public.is_admin_or_supervisor(auth.uid()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.playbooks TO authenticated, service_role;
CREATE TRIGGER update_playbooks_updated_at BEFORE UPDATE ON public.playbooks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- entity_versions: mesma definição/RLS de 20260315172343 + 20260404174629.
CREATE TABLE public.entity_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  version_number INTEGER NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  changed_by UUID,
  change_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (entity_type, entity_id, version_number)
);
ALTER TABLE public.entity_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY ev_sel ON public.entity_versions FOR SELECT TO authenticated USING (public.is_admin_or_supervisor(auth.uid()));
CREATE POLICY ev_ins ON public.entity_versions FOR INSERT TO authenticated WITH CHECK (false);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.entity_versions TO authenticated, service_role;

-- crisis_room_alerts: mesma definição/RLS de 20260409020732 + 20260409222809.
CREATE TABLE public.crisis_room_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  severity TEXT NOT NULL DEFAULT 'warning',
  metric_name TEXT NOT NULL,
  metric_value NUMERIC,
  threshold NUMERIC,
  message TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  acknowledged_by UUID REFERENCES public.profiles(id),
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.crisis_room_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY cr_sel ON public.crisis_room_alerts FOR SELECT TO authenticated USING (true);
CREATE POLICY cr_ins ON public.crisis_room_alerts FOR INSERT TO authenticated WITH CHECK (public.is_admin_or_supervisor(auth.uid()));
CREATE POLICY cr_upd ON public.crisis_room_alerts FOR UPDATE TO authenticated USING (public.is_admin_or_supervisor(auth.uid()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crisis_room_alerts TO authenticated, service_role;

INSERT INTO public.user_roles VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin'),
  ('22222222-2222-2222-2222-222222222222', 'agent');
SQL

# Migrations reais, na ordem do repositório (idempotentes: rodam duas vezes).
for _ in 1 2; do
  psql_script >/dev/null < "$mig_versions"
  psql_script >/dev/null < "$mig_crisis"
done

# --- 1-3. Ciclo de vida: criar, editar, não-editar, excluir ------------------------------
as_user "$admin_user" "INSERT INTO public.playbooks (id, name, steps) VALUES ('$pb_id', 'Boas-vindas', '[{\"order\":1,\"title\":\"Saudar\"}]');" >/dev/null
assert_eq 'INSERT gera a versão 1' 'Criado' \
  "$(psql_query "SELECT change_summary FROM entity_versions WHERE entity_id='$pb_id' AND version_number=1")"
assert_eq 'versão 1 guarda quem criou' "$admin_user" \
  "$(psql_query "SELECT changed_by FROM entity_versions WHERE entity_id='$pb_id' AND version_number=1")"
assert_eq 'versão 1 guarda o tipo' 'playbooks' \
  "$(psql_query "SELECT entity_type FROM entity_versions WHERE entity_id='$pb_id' AND version_number=1")"

as_user "$admin_user" "UPDATE public.playbooks SET name = 'Boas-vindas v2' WHERE id = '$pb_id';" >/dev/null
assert_eq 'UPDATE de nome gera a versão 2' 'Editado: nome' \
  "$(psql_query "SELECT change_summary FROM entity_versions WHERE entity_id='$pb_id' AND version_number=2")"
assert_eq 'versão 2 guarda a linha completa nova' 'Boas-vindas v2' \
  "$(psql_query "SELECT data->>'name' FROM entity_versions WHERE entity_id='$pb_id' AND version_number=2")"

as_user "$admin_user" "UPDATE public.playbooks SET updated_at = now() WHERE id = '$pb_id'; UPDATE public.playbooks SET name = name WHERE id = '$pb_id';" >/dev/null
assert_eq 'UPDATE só de updated_at / sem mudança não versiona' '2' \
  "$(psql_query "SELECT count(*) FROM entity_versions WHERE entity_id='$pb_id'")"

as_user "$admin_user" "UPDATE public.playbooks SET description = 'x', is_active = false WHERE id = '$pb_id';" >/dev/null
assert_eq 'resumo lista vários campos em PT-BR, em ordem' 'Editado: descrição, ativo' \
  "$(psql_query "SELECT change_summary FROM entity_versions WHERE entity_id='$pb_id' AND version_number=3")"

as_user "$admin_user" "DELETE FROM public.playbooks WHERE id = '$pb_id';" >/dev/null
assert_eq 'DELETE gera a versão 4 (Excluído)' 'Excluído' \
  "$(psql_query "SELECT change_summary FROM entity_versions WHERE entity_id='$pb_id' AND version_number=4")"
assert_eq 'versão de DELETE guarda a linha antiga' 'Boas-vindas v2' \
  "$(psql_query "SELECT data->>'name' FROM entity_versions WHERE entity_id='$pb_id' AND version_number=4")"
assert_eq 'numeração 1..4 sem buracos' '1,2,3,4' \
  "$(psql_query "SELECT string_agg(version_number::text, ',' ORDER BY version_number) FROM entity_versions WHERE entity_id='$pb_id'")"

# --- 7. Restaurar excluído = recriar com o mesmo id -> NOVA versão -----------------------
as_user "$admin_user" "INSERT INTO public.playbooks (id, name) SELECT id, name FROM (SELECT '$pb_id'::uuid AS id, 'Boas-vindas v2'::text AS name) s;" >/dev/null
assert_eq 'recriar gera a versão 5 e não toca nas antigas' '5|Criado|Excluído' \
  "$(psql_query "SELECT (SELECT max(version_number) FROM entity_versions WHERE entity_id='$pb_id') || '|' || (SELECT change_summary FROM entity_versions WHERE entity_id='$pb_id' AND version_number=5) || '|' || (SELECT change_summary FROM entity_versions WHERE entity_id='$pb_id' AND version_number=4)")"

# --- 4-5. Permissões ----------------------------------------------------------------------
as_user_denied "$admin_user" "INSERT INTO public.entity_versions (entity_type, entity_id, version_number) VALUES ('playbooks', gen_random_uuid(), 1);" out st
assert_denied 'authenticated (até admin) não insere em entity_versions' "$out" "$st" 'row-level security'

as_user_denied "$admin_user" "SELECT public.entity_versions_snapshot();" out st
assert_denied 'authenticated não executa a função do gatilho' "$out" "$st" 'permission denied'

assert_eq 'admin lê as versões' '5' \
  "$(as_user "$admin_user" "SELECT count(*) FROM public.entity_versions WHERE entity_id='$pb_id';")"
assert_eq 'agente comum lê 0 versões' '0' \
  "$(as_user "$agent_user" "SELECT count(*) FROM public.entity_versions WHERE entity_id='$pb_id';")"

as_user_denied "$agent_user" "UPDATE public.playbooks SET name = 'hack' WHERE id = '$pb_id';" out st
# RLS de UPDATE filtra a linha (0 linhas afetadas, sem erro): a prova é que nada versionou.
assert_eq 'agente comum não consegue editar playbook (nenhuma versão nova)' '5' \
  "$(psql_query "SELECT count(*) FROM entity_versions WHERE entity_id='$pb_id'")"

# --- 6. Retenção: 50 versões por entidade -------------------------------------------------
psql_script >/dev/null <<SQL
SET ROLE authenticated;
SET request.jwt.claim.sub = '$admin_user';
DO \$\$
BEGIN
  FOR i IN 1..55 LOOP
    UPDATE public.playbooks SET name = 'rev ' || i WHERE id = '$pb_id';
  END LOOP;
END \$\$;
SQL
assert_eq 'retenção mantém 50 versões' '50' \
  "$(psql_query "SELECT count(*) FROM entity_versions WHERE entity_id='$pb_id'")"
assert_eq 'retenção descarta as mais antigas e a numeração continua (11..60)' '11|60' \
  "$(psql_query "SELECT min(version_number) || '|' || max(version_number) FROM entity_versions WHERE entity_id='$pb_id'")"

# --- 8. crisis_room_alerts: 1 alerta ativo por métrica -------------------------------------
as_user "$admin_user" "INSERT INTO public.crisis_room_alerts (metric_name, message) VALUES ('sla_breached', 'SLA acima do limite');" >/dev/null
as_user_denied "$admin_user" "INSERT INTO public.crisis_room_alerts (metric_name, message) VALUES ('sla_breached', 'duplicado');" out st
assert_denied 'segundo alerta ATIVO da mesma métrica é recusado' "$out" "$st" 'ux_crisis_room_alerts_active_metric'
as_user "$admin_user" "INSERT INTO public.crisis_room_alerts (metric_name, message) VALUES ('queue_ratio', 'outra métrica');" >/dev/null
as_user "$admin_user" "INSERT INTO public.crisis_room_alerts (metric_name, message, is_active) VALUES ('sla_breached', 'histórico', false);" >/dev/null
as_user "$admin_user" "UPDATE public.crisis_room_alerts SET is_active = false WHERE metric_name='sla_breached' AND is_active;" >/dev/null
as_user "$admin_user" "INSERT INTO public.crisis_room_alerts (metric_name, message) VALUES ('sla_breached', 'novo ciclo');" >/dev/null
assert_eq 'métrica diferente, inativos e novo ciclo passam' '2' \
  "$(psql_query "SELECT count(*) FROM crisis_room_alerts WHERE is_active")"

printf '\n%s verificações passaram\n' "$passed"
