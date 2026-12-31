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
migration_app="$(mktemp)"
bash "$repo_root/scripts/db-audit/parte-da-migration.sh" "$repo_root/supabase/migrations/20261229110000_lote_oito_consertos.sql" PERFIL_E_CONVITE > "$migration_app"
postgres_image="${PROFILES_IS_ACTIVE_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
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
[[ -f "$migration_app" ]] || fail "migration nao encontrada: $migration_app"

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
trap 'rm -rf "$tmp_dir" "$migration_app"; cleanup' EXIT INT TERM

# ── Ambiente: roles reais, auth.uid(), predicados, profiles com as policies de producao e o gatilho ──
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
-- A policy RESTRICTIVE "Block sensitive field changes by non-admins" entra so no BLOCO C: no texto antigo
-- ela le a propria public.profiles e o PostgreSQL recusa todo UPDATE de pessoa logada (42P17). Nos blocos
-- A e B o sujeito e o GATILHO, que dispara em todo UPDATE, com ou sem RLS.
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

echo
echo '── BLOCO C: a alteracao de perfil pelo app ─────────────────────────────────────'
psql_file "$tmp_dir/seed.sql"
# Colunas que existem em producao e faltavam aqui, e a regra como esta no ar em 2026-12-29.
cat > "$tmp_dir/regra-no-ar.sql" <<'SQL'
GRANT USAGE ON SCHEMA auth TO authenticated;
ALTER TABLE public.profiles ADD COLUMN email text, ADD COLUMN avatar_url text, ADD COLUMN phone text,
  ADD COLUMN signature text, ADD COLUMN birthday date, ADD COLUMN job_title text, ADD COLUMN nickname text,
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(), ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE POLICY "Block sensitive field changes by non-admins" ON public.profiles
  AS RESTRICTIVE FOR UPDATE TO authenticated
  WITH CHECK (is_admin_or_supervisor((SELECT auth.uid())) OR (
    role = (SELECT p.role FROM profiles p WHERE p.user_id = (SELECT auth.uid()))
    AND access_level = (SELECT p.access_level FROM profiles p WHERE p.user_id = (SELECT auth.uid()))
    AND permissions = (SELECT p.permissions FROM profiles p WHERE p.user_id = (SELECT auth.uid()))
    AND is_active = (SELECT p.is_active FROM profiles p WHERE p.user_id = (SELECT auth.uid()))));
CREATE FUNCTION public.muda_nome_por_funcao(p text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public
  AS $$ UPDATE public.profiles SET name = p, nickname = p WHERE user_id = auth.uid() $$;
-- Como add_department_member e remove_department_member gravam: funcao do dono, chamada por pessoa logada.
CREATE FUNCTION public.departamento_por_funcao(p uuid) RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path = public
  AS $$ UPDATE public.profiles SET department_id = 'd0000000-0000-0000-0000-000000000001' WHERE id = p RETURNING department_id $$;
-- Convite de departamento: so o que a funcao le e grava.
CREATE TABLE public.department_invitations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), department_id uuid, code text,
  status text DEFAULT 'pending', expires_at timestamptz, max_uses int DEFAULT 1, use_count int DEFAULT 0, used_at timestamptz, used_by uuid);
CREATE TABLE public.department_audit_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), department_id uuid, action text, profile_id uuid, details jsonb);
CREATE FUNCTION public.current_profile_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT id FROM public.profiles WHERE user_id = auth.uid() $$;
SQL
psql_file "$tmp_dir/regra-no-ar.sql"
foto() { printf "UPDATE public.profiles SET avatar_url = 'foto.png' WHERE id = '%s';" "$1"; }
expect_erro 'C0 ANTES: a pessoa nao troca a propria foto (defeito)' "$(agente "$(foto "$P_AGENTE")")" 'infinite recursion detected in policy'
expect_erro 'C0 ANTES: nem o administrador edita uma conta (defeito)' "$(admin "$(foto "$P_AGENTE")")" 'infinite recursion detected in policy'

psql_file "$migration_app" 2>/dev/null
psql_file "$migration_app"
expect_value 'C1 a pessoa troca a propria foto' 'foto.png' \
  "$(agente "$(foto "$P_AGENTE") SELECT avatar_url FROM public.profiles WHERE id = '$P_AGENTE'")"
expect_value 'C2 a pessoa tira a propria foto e muda nome, telefone, assinatura e aniversario' '1' \
  "$(agente "WITH u AS (UPDATE public.profiles SET avatar_url = NULL, name = 'N', phone = '1', signature = 's', birthday = '2000-01-01' WHERE id = '$P_AGENTE' RETURNING 1) SELECT count(*) FROM u")"
expect_value 'C3 a pessoa nao altera o perfil de outra' '0' \
  "$(agente "WITH u AS (UPDATE public.profiles SET avatar_url = 'x' WHERE id = '$P_SUPER' RETURNING 1) SELECT count(*) FROM u")"
antes="$(psql_sql "SELECT to_jsonb(p) - 'updated_at' FROM public.profiles p WHERE id = '$P_AGENTE'")"
while IFS='|' read -r campo valor; do
  if saida="$(docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres \
      -c "$(agente "UPDATE public.profiles SET $campo = $valor WHERE id = '$P_AGENTE';")" 2>&1)"; then
    fail "C4 a pessoa conseguiu mudar o proprio $campo"
  fi
  printf '[PASS] C4 a pessoa nao muda o proprio %s\n' "$campo"
done <<'CASOS'
role|'admin'
access_level|'full'
permissions|'{"x": true}'
is_active|false
can_download|true
max_chats|99
session_invalidated_at|now()
department|'Diretoria'
department_id|gen_random_uuid()
email|'outro@exemplo.com'
job_title|'Diretor'
nickname|'x'
created_at|'2000-01-01'
id|gen_random_uuid()
user_id|gen_random_uuid()
CASOS
expect_value 'C4 nada mudou no perfil' "$antes" "SELECT to_jsonb(p) - 'updated_at' FROM public.profiles p WHERE id = '$P_AGENTE'"
expect_erro 'C5 junto com um campo livre, o protegido continua recusado' \
  "$(agente "UPDATE public.profiles SET name = 'ok', role = 'admin' WHERE id = '$P_AGENTE';")" 'ERROR'
expect_erro 'C6 supervisor nao vira administrador' \
  "$(supervisor "UPDATE public.profiles SET role = 'admin' WHERE id = '$P_SUPER';")" 'Only administrators can modify role'
expect_erro 'C7 supervisor nao desativa conta' \
  "$(supervisor "UPDATE public.profiles SET is_active = false WHERE id = '$P_AGENTE';")" 'Only administrators can activate or deactivate'

# Vinculo entre perfil e login: ninguem logado muda pela tabela.
for quem in agente supervisor admin; do
  case "$quem" in agente) alvo="$P_AGENTE" ;; supervisor) alvo="$P_SUPER" ;; admin) alvo="$P_ADMIN" ;; esac
  for campo in id user_id; do
    expect_erro "C7b $quem nao muda $campo do proprio perfil" \
      "$($quem "UPDATE public.profiles SET $campo = gen_random_uuid() WHERE id = '$alvo';")" 'profile_link_forbidden'
  done
done
expect_erro 'C7b nem o administrador muda o login do perfil de outra pessoa' \
  "$(admin "UPDATE public.profiles SET user_id = gen_random_uuid() WHERE id = '$P_AGENTE';")" 'profile_link_forbidden'

# Supervisor: perfil de atendente sim; de administrador ou de outro supervisor, em campo nenhum.
psql_sql "INSERT INTO public.profiles (id, user_id, name, role, access_level, permissions) VALUES
    ('a0000000-0000-0000-0000-00000000000d', '44444444-4444-4444-4444-444444444444', 'SUPERVISOR 2', 'supervisor', 'full', '{}'),
    ('a0000000-0000-0000-0000-00000000000e', '55555555-5555-5555-5555-555555555555', 'ADMIN 2', 'agent', 'basic', '{}');
  INSERT INTO public.user_roles VALUES ('44444444-4444-4444-4444-444444444444', 'supervisor'), ('55555555-5555-5555-5555-555555555555', 'admin')" >/dev/null
psql_sql "ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY; GRANT SELECT ON public.user_roles TO authenticated;
  CREATE POLICY papeis ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR is_admin_or_supervisor(auth.uid()))" >/dev/null
for alvo in "administrador|$P_ADMIN" "outro supervisor|a0000000-0000-0000-0000-00000000000d" "administrador com papel antigo no perfil|a0000000-0000-0000-0000-00000000000e"; do
  for campo in "name = 'x'" "avatar_url = 'x'" "email = 'x@exemplo.com'" "job_title = 'x'" "can_download = true" "max_chats = 1" "department = 'x'"; do
    expect_erro "C7c supervisor nao altera ${alvo%%|*}: ${campo%% *}" \
      "$(supervisor "UPDATE public.profiles SET $campo WHERE id = '${alvo##*|}';")" 'Supervisor não altera perfil de administrador nem de outro supervisor'
  done
done
for alvo in "$P_ADMIN" a0000000-0000-0000-0000-00000000000d a0000000-0000-0000-0000-00000000000e; do
  expect_erro 'C7c nem por funcao de departamento' "$(supervisor "SELECT public.departamento_por_funcao('$alvo');")" \
    'Supervisor não altera perfil de administrador nem de outro supervisor'
done
expect_value 'C7d por funcao, supervisor move atendente' 'd0000000-0000-0000-0000-000000000001' \
  "$(supervisor "SELECT public.departamento_por_funcao('$P_AGENTE')")"
expect_value 'C7d por funcao, administrador move supervisor' 'd0000000-0000-0000-0000-000000000001' \
  "$(admin "SELECT public.departamento_por_funcao('$P_SUPER')")"
expect_value 'C7d supervisor segue editando atendente e o proprio perfil' '2' \
  "$(supervisor "WITH u AS (UPDATE public.profiles SET job_title = 'x' WHERE id IN ('$P_AGENTE', '$P_SUPER') RETURNING 1) SELECT count(*) FROM u")"
expect_value 'C8 administrador edita, desativa e reativa conta' '1|1' \
  "$(admin "UPDATE public.profiles SET name = 'Novo', email = 'a@exemplo.com', job_title = 'Vendas', nickname = 'n', is_active = false WHERE id = '$P_AGENTE'; UPDATE public.profiles SET is_active = true WHERE id = '$P_AGENTE'; SELECT count(*) FILTER (WHERE name = 'Novo') || '|' || count(*) FILTER (WHERE is_active) FROM public.profiles WHERE id = '$P_AGENTE'")"
expect_value 'C9 funcao do banco nao passa pelo gatilho novo' 'pela funcao' \
  "$(agente "SELECT public.muda_nome_por_funcao('pela funcao'); SELECT nickname FROM public.profiles WHERE id = '$P_AGENTE'")"
expect_value 'C10 servidor grava como antes' '1' \
  "SET ROLE service_role; WITH u AS (UPDATE public.profiles SET email = 'b@exemplo.com' WHERE id = '$P_AGENTE' RETURNING 1) SELECT count(*) FROM u"

echo '── BLOCO D: convite de departamento ────────────────────────────────────────────'
psql_sql "INSERT INTO public.department_invitations (department_id, code) VALUES ('d0000000-0000-0000-0000-00000000000d', 'CONVITE1')" >/dev/null
expect_value 'D1 atendente aceita o convite e entra no departamento' 'true|d0000000-0000-0000-0000-00000000000d' \
  "$(agente "CREATE TEMP TABLE r AS SELECT public.accept_department_invite('CONVITE1') AS j; SELECT (r.j->>'ok') || '|' || p.department_id FROM r, public.profiles p WHERE p.id = '$P_AGENTE'")"
expect_value 'D1 o convite conta um uso e fica registrado' '1|accepted|1' \
  "SELECT i.use_count || '|' || i.status || '|' || (SELECT count(*) FROM public.department_audit_logs WHERE action = 'invite_accepted') FROM public.department_invitations i"
expect_value 'D2 o mesmo convite nao serve de novo' 'invalid_or_expired_code' \
  "$(agente "SELECT public.accept_department_invite('CONVITE1')->>'error'")"
psql_sql "INSERT INTO public.department_invitations (department_id, code) VALUES ('d0000000-0000-0000-0000-00000000000e', 'CONVITE2')" >/dev/null
expect_erro 'D3 a marca interna nao sobra: na mesma transacao, trocar o departamento direto e recusado' \
  "$(agente "SELECT public.accept_department_invite('CONVITE2'); UPDATE public.profiles SET department_id = gen_random_uuid() WHERE id = '$P_AGENTE';")" 'ERROR'
expect_erro 'D3 nem o papel' \
  "$(agente "SELECT public.accept_department_invite('CONVITE2'); UPDATE public.profiles SET role = 'admin' WHERE id = '$P_AGENTE';")" 'Only administrators can modify role'

printf '\n[OK] contrato de ativar/desativar perfil (admin-only) e a trilha de privilegio verificados\n'
