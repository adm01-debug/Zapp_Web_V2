#!/usr/bin/env bash
# Contrato de autorizacao do ATIVAR/DESATIVAR perfil (profiles.is_active).
#
# Causa raiz (A-039): a policy permissiva de UPDATE "Admins can update any profile" usa
# is_admin_or_supervisor (o nome diz admin, a condicao nao), a policy RESTRICTIVE
# "Block sensitive field changes by non-admins" ISENTA admin-ou-supervisor no primeiro ramo do
# WITH CHECK, e o gatilho prevent_profile_privilege_escalation nao vigiava is_active. Com as tres
# barreiras passando, um SUPERVISOR desativava a conta de um ADMIN; o auth-login recusa perfil
# inativo e o admin nao se reverte sozinho.
#
# BLOCO A (antes): supervisor desativa o admin (o defeito).
# BLOCO B (depois): supervisor nao desativa ninguem; admin desativa; o proprio usuario nao se
#   desativa; service_role segue podendo (edges create-user/invite-user); supervisor segue podendo
#   mudar can_download e department (a migration mexe SO em is_active); e a mudanca de privilegio
#   deixa trilha em audit_logs.
#
# A migration e aplicada a partir do proprio arquivo versionado, sobre um PostgreSQL descartavel,
# com as roles reais (authenticated/anon/service_role) e auth.uid() lendo o claim 'sub'.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261130160000_profiles_is_active_so_admin.sql"
pre_state="$repo_root/supabase/migrations/20261015232546_profiles_self_update_sensitive_columns.sql"
postgres_image="${PROFILES_IS_ACTIVE_TEST_POSTGRES_IMAGE:-${POSTGRES_TEST_IMAGE:-postgres:17-alpine}}"
container_name="zapp-v2-profiles-is-active-test-$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-profiles-is-active-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() {
  printf '[FAIL] %s\n' "$1" >&2
  exit 1
}

psql_sql() {
  docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"
}

psql_file() {
  docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"
}

expect_value() {
  local label="$1" expected="$2" sql="$3" actual
  actual="$(psql_sql "$sql" | tail -n1)"
  if [[ "$actual" != "$expected" ]]; then
    fail "$label: esperado '$expected', obtido '$actual'"
  fi
  printf '[PASS] %s\n' "$label"
}

expect_ok() {
  local label="$1" sql="$2"
  psql_sql "$sql" >/dev/null || fail "$label: deveria ter sucesso"
  printf '[PASS] %s\n' "$label"
}

expect_erro() {
  local label="$1" sql="$2" trecho="$3" saida
  if saida="$(docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$sql" 2>&1)"; then
    fail "$label: deveria ter falhado, mas passou"
  fi
  if ! grep -qF "$trecho" <<<"$saida"; then
    fail "$label: erro nao cita '$trecho'; saida: $(tr '\n' ' ' <<<"$saida" | cut -c1-240)"
  fi
  printf '[PASS] %s\n' "$label"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"
[[ -f "$pre_state" ]] || fail "migration de estado anterior nao encontrada: $pre_state"

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null

ready_checks=0
for _ in $(seq 1 90); do
  if psql_sql 'SELECT 1' >/dev/null 2>&1; then
    ready_checks=$((ready_checks + 1))
    if (( ready_checks >= 2 )); then break; fi
  else
    ready_checks=0
  fi
  sleep 1
done
(( ready_checks >= 2 )) || fail 'PostgreSQL descartavel nao ficou pronto de forma estavel'

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"; cleanup' EXIT INT TERM

# ── Ambiente: roles reais, auth.uid(), predicados, profiles com as policies de producao e o gatilho ──
cat > "$tmp_dir/pre.sql" <<'SQL'
DO $zap$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $zap$;
DO $zap$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END $zap$;
DO $zap$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END $zap$;
ALTER ROLE service_role BYPASSRLS;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(coalesce(
       nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub',
       nullif(current_setting('request.jwt.claim.sub', true), '')
     ), '')::uuid $$;

CREATE TYPE public.app_role AS ENUM ('admin', 'supervisor', 'agent');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  name text,
  role text,
  access_level text,
  permissions jsonb,
  is_active boolean NOT NULL DEFAULT true,
  can_download boolean NOT NULL DEFAULT false,
  max_chats integer,
  session_invalidated_at timestamptz,
  department text,
  department_id uuid
);
CREATE TABLE public.user_roles (
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  PRIMARY KEY (user_id, role)
);
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  details jsonb,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Predicados: MESMO corpo das migrations reais (20251215025014 e 20260830080000).
CREATE FUNCTION public.is_admin_or_supervisor(_user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('admin', 'supervisor')
  )
$$;
CREATE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = 'admin'::public.app_role
  )
$$;

-- log_audit_event: MESMO corpo de producao (no-op quando auth.uid() e NULL).
CREATE FUNCTION public.log_audit_event(p_action text, p_entity_type text DEFAULT NULL, p_entity_id text DEFAULT NULL, p_details jsonb DEFAULT NULL, p_user_agent text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
AS $$
DECLARE v_user_id uuid; v_entity_id_uuid uuid;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN RETURN; END IF;
  IF p_entity_id IS NOT NULL AND p_entity_id <> '' THEN
    BEGIN v_entity_id_uuid := p_entity_id::uuid;
    EXCEPTION WHEN invalid_text_representation THEN v_entity_id_uuid := NULL; END;
  END IF;
  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details, user_agent)
  VALUES (v_user_id, p_action, p_entity_type, v_entity_id_uuid, p_details, p_user_agent);
END;
$$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO service_role;

-- Policies de producao (pg_policies em 2026-12-01), inclusive a RESTRICTIVE que isenta supervisor.
CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Admin supervisor can view all profiles" ON public.profiles
  FOR SELECT TO authenticated USING (is_admin_or_supervisor((SELECT auth.uid())));
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Admins can update any profile" ON public.profiles
  FOR UPDATE TO authenticated USING (is_admin_or_supervisor((SELECT auth.uid()))) WITH CHECK (is_admin_or_supervisor((SELECT auth.uid())));
-- A policy RESTRICTIVE "Block sensitive field changes by non-admins" de producao NAO entra neste
-- fixture de proposito. Os subselects do WITH CHECK dela leem a propria public.profiles, e num fixture
-- nu o planejador do PostgreSQL recusa com "infinite recursion detected in policy for relation
-- profiles" antes de qualquer execucao. Em producao esse caminho nao e exercitado porque a tela do
-- proprio usuario grava pela RPC update_own_profile (SECURITY DEFINER, fora da RLS) e, para
-- admin/supervisor, o primeiro ramo do OR e verdadeiro. Isso esta registrado como observacao na
-- auditoria; aqui nao muda nada, porque:
--   * o sujeito deste teste e o GATILHO, que dispara em todo UPDATE, com ou sem RLS; e
--   * a evidencia de que as policies NAO barram o supervisor esta no cabecalho da migration, medida
--     em pg_policies de producao.
-- As duas policies permissivas de UPDATE abaixo ficam porque sao elas que dao ao supervisor o alcance
-- da linha do admin -- ou seja, elas provam que a RLS deixa ele chegar la.

-- O gatilho tem de existir: o pre_state e a migration nova trazem guarda que exige isso.
CREATE FUNCTION public.prevent_profile_privilege_escalation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$ BEGIN RETURN NEW; END; $$;
CREATE TRIGGER prevent_privilege_escalation
  BEFORE UPDATE ON public.profiles FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_privilege_escalation();
SQL

cat > "$tmp_dir/seed.sql" <<'SQL'
DELETE FROM public.audit_logs;
DELETE FROM public.profiles;
INSERT INTO public.profiles (id, user_id, name, role, access_level, permissions, is_active) VALUES
  ('a0000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111', 'ADMIN',      'admin',      'full',  '{}'::jsonb, true),
  ('a0000000-0000-0000-0000-00000000000b', '22222222-2222-2222-2222-222222222222', 'SUPERVISOR', 'supervisor', 'full',  '{}'::jsonb, true),
  ('a0000000-0000-0000-0000-00000000000c', '33333333-3333-3333-3333-333333333333', 'AGENTE',     'agent',      'basic', '{}'::jsonb, true);
DELETE FROM public.user_roles;
INSERT INTO public.user_roles (user_id, role) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin'),
  ('22222222-2222-2222-2222-222222222222', 'supervisor'),
  ('33333333-3333-3333-3333-333333333333', 'agent');
SQL

psql_file "$tmp_dir/pre.sql"
psql_file "$pre_state"     # estado de HEAD: gatilho vigia role/permissions/access_level e as 5 operacionais
psql_file "$tmp_dir/seed.sql"

ADMIN_CLAIMS='{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}'
SUPERVISOR_CLAIMS='{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}'
AGENT_CLAIMS='{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}'

admin()      { printf "SET ROLE authenticated; SELECT set_config('request.jwt.claims', '%s', false); %s" "$ADMIN_CLAIMS" "$1"; }
supervisor() { printf "SET ROLE authenticated; SELECT set_config('request.jwt.claims', '%s', false); %s" "$SUPERVISOR_CLAIMS" "$1"; }
agente()     { printf "SET ROLE authenticated; SELECT set_config('request.jwt.claims', '%s', false); %s" "$AGENT_CLAIMS" "$1"; }

P_ADMIN='a0000000-0000-0000-0000-00000000000a'
P_SUPER='a0000000-0000-0000-0000-00000000000b'
P_AGENTE='a0000000-0000-0000-0000-00000000000c'

echo '── BLOCO A: ANTES da migration (o defeito) ─────────────────────────────────────'

expect_ok 'A1 supervisor desativa o perfil do ADMIN (defeito)' \
  "$(supervisor "UPDATE public.profiles SET is_active = false WHERE id='$P_ADMIN';")"
expect_value 'A1 admin ficou inativo por acao do supervisor' 'f' \
  "SELECT is_active FROM public.profiles WHERE id='$P_ADMIN'"

psql_file "$tmp_dir/seed.sql"

echo
echo '── Aplicando a migration ───────────────────────────────────────────────────────'
psql_file "$migration"
psql_file "$tmp_dir/seed.sql"

echo
echo '── BLOCO B: DEPOIS da migration ────────────────────────────────────────────────'

expect_erro 'B1 supervisor NAO desativa o admin' \
  "$(supervisor "UPDATE public.profiles SET is_active = false WHERE id='$P_ADMIN';")" \
  'Only administrators can activate or deactivate a profile'
expect_value 'B1 admin segue ativo' 't' \
  "SELECT is_active FROM public.profiles WHERE id='$P_ADMIN'"

expect_erro 'B2 supervisor NAO desativa um agente' \
  "$(supervisor "UPDATE public.profiles SET is_active = false WHERE id='$P_AGENTE';")" \
  'Only administrators can activate or deactivate a profile'

expect_erro 'B3 o proprio usuario NAO se desativa (gatilho, nao RLS)' \
  "$(agente "UPDATE public.profiles SET is_active = false WHERE id='$P_AGENTE';")" \
  'Only administrators can activate or deactivate a profile'

expect_ok 'B4 admin desativa um agente (caso legitimo preservado)' \
  "$(admin "UPDATE public.profiles SET is_active = false WHERE id='$P_AGENTE';")"
expect_value 'B4 agente ficou inativo por acao do admin' 'f' \
  "SELECT is_active FROM public.profiles WHERE id='$P_AGENTE'"

expect_ok 'B5 service_role segue podendo (edges create-user/invite-user, auth.uid() NULL)' \
  "SET ROLE service_role; UPDATE public.profiles SET is_active = false WHERE id='$P_SUPER';"
expect_value 'B5 supervisor ficou inativo por service_role' 'f' \
  "SELECT is_active FROM public.profiles WHERE id='$P_SUPER'"

psql_file "$tmp_dir/seed.sql"

# Nao quebrar o existente: a migration mexe SO em is_active.
expect_ok 'B6 supervisor segue podendo mudar can_download' \
  "$(supervisor "UPDATE public.profiles SET can_download = true WHERE id='$P_AGENTE';")"
expect_value 'B6 can_download gravado pelo supervisor' 't' \
  "SELECT can_download FROM public.profiles WHERE id='$P_AGENTE'"

expect_ok 'B7 supervisor segue podendo mudar department' \
  "$(supervisor "UPDATE public.profiles SET department = 'Vendas' WHERE id='$P_AGENTE';")"
expect_value 'B7 department gravado pelo supervisor' 'Vendas' \
  "SELECT department FROM public.profiles WHERE id='$P_AGENTE'"

expect_erro 'B8 supervisor segue NAO podendo reescrever papel (F02, inalterado)' \
  "$(supervisor "UPDATE public.profiles SET role = 'admin' WHERE id='$P_AGENTE';")" \
  'Only administrators can modify role, permissions, or access_level'

# Trilha da mudanca de privilegio.
psql_file "$tmp_dir/seed.sql"
expect_ok 'B9 admin desativa o agente (para medir a trilha)' \
  "$(admin "UPDATE public.profiles SET is_active = false WHERE id='$P_AGENTE';")"
expect_value 'B9 trilha gravada com acao, ator e alvo' '1' \
  "SELECT count(*) FROM public.audit_logs WHERE action='profile_privilege_change' AND user_id='11111111-1111-1111-1111-111111111111' AND entity_id='$P_AGENTE'"
expect_value 'B9 trilha registra o campo e os valores antes/depois' 'is_active|true|false' \
  "SELECT (details->'campos'->>0) || '|' || (details->>'is_active_antes') || '|' || (details->>'is_active_depois') FROM public.audit_logs WHERE action='profile_privilege_change' AND entity_id='$P_AGENTE'"
expect_value 'B9 trilha nao carrega nome do perfil' '0' \
  "SELECT count(*) FROM public.audit_logs WHERE action='profile_privilege_change' AND details::text LIKE '%AGENTE%'"

expect_value 'Z1 nenhuma mudanca de is_active por service_role gera trilha (sem ator)' '0' \
  "SELECT count(*) FROM public.audit_logs WHERE user_id IS NULL"

printf '\n[OK] contrato de ativar/desativar perfil (admin-only) e a trilha de privilegio verificados\n'
