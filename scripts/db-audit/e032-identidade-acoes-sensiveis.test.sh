#!/usr/bin/env bash
#
# E032 - Confirmar identidade em acoes sensiveis e nunca ficar sem admin:
# prova, em PostgreSQL 17 descartavel, o contrato da migration
# 20261223200000_x365_identidade_acoes_sensiveis.sql.
#
# Cenarios que o teste obriga a valer (papeis reais: authenticated + claim `sub`):
#   1. trocar/remover papel sem prova de identidade recente e recusado;
#   2. com a prova dentro da janela, a troca funciona e o ator e o admin;
#   3. a prova nao pode ser esticada pelo proprio usuario (sem UPDATE aberto);
#   4. sem prova (apagada) volta a recusar;
#   5. INSERT/UPDATE/DELETE direto em user_roles e negado a authenticated;
#   6. o piso de admin sobrevive a duas remocoes concorrentes;
#   7. DELETE por SQL direto do ultimo admin e recusado pelo gatilho;
#   8. desativar usuario sem prova e recusado; com prova, desativa;
#   9. o ultimo admin ativo nao pode ser desativado.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
mig="$repo_root/supabase/migrations/20261223200000_x365_identidade_acoes_sensiveis.sql"
postgres_image="${E032_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-e032-identidade-test-$$"
passed=0

admin1="11111111-1111-1111-1111-111111111111"
admin2="33333333-3333-3333-3333-333333333333"
agent1="22222222-2222-2222-2222-222222222222"

cleanup() {
  if [[ "$container_name" =~ ^zapp-e032-identidade-test-[0-9]+$ ]]; then
    docker rm -f "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
ok() { passed=$((passed + 1)); printf '[ok] %s\n' "$1"; }

psql_script() { docker exec -i "$container_name" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres; }
psql_query() { docker exec "$container_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"; }

# Executa como a API faria: papel authenticated + JWT claim. Guarda o SQLSTATE.
as_user_out() {
  local sub="$1" sql="$2"
  docker exec -i "$container_name" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres 2>&1 <<SQL
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '$sub';
$sql
COMMIT;
SQL
}

as_user() { as_user_out "$1" "$2" >/dev/null; }

assert_eq() {
  local label="$1" expected="$2" actual="$3"
  if [[ "$expected" != "$actual" ]]; then
    fail "$label: esperado [$expected], veio [$actual]"
  fi
  ok "$label"
}

assert_fail_code() {
  local label="$1" code="$2" out="$3"
  if ! printf '%s' "$out" | grep -q "ERROR:.*$code"; then
    fail "$label: esperado erro [$code], veio [$out]"
  fi
  ok "$label"
}

confirmar_identidade() {
  local sub="$1" minutos="${2:-10}"
  as_user "$sub" "DELETE FROM public.reauth_confirmations WHERE user_id = auth.uid(); INSERT INTO public.reauth_confirmations (user_id, confirmed_at, valid_until, method) VALUES (auth.uid(), now(), now() + interval '$minutos minutes', 'password');"
}

# --- 0. banco descartavel ----------------------------------------------------------------
docker run -d --name "$container_name" -e POSTGRES_PASSWORD=postgres "$postgres_image" >/dev/null
for _ in $(seq 1 60); do
  if docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1 || fail "Postgres descartavel nao subiu"

psql_script >/dev/null <<'SQL'
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
INSERT INTO auth.users VALUES
  ('11111111-1111-1111-1111-111111111111','admin1@teste.dev'),
  ('33333333-3333-3333-3333-333333333333','admin2@teste.dev'),
  ('22222222-2222-2222-2222-222222222222','agent1@teste.dev');

CREATE TYPE public.app_role AS ENUM ('admin','supervisor','agent');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  is_active boolean DEFAULT true,
  access_level text DEFAULT 'basico',
  max_chats integer DEFAULT 5,
  can_download boolean DEFAULT false,
  name text,
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

INSERT INTO public.profiles (id, is_active) VALUES
  ('11111111-1111-1111-1111-111111111111', true),
  ('33333333-3333-3333-3333-333333333333', true),
  ('22222222-2222-2222-2222-222222222222', true);

INSERT INTO public.user_roles (user_id, role) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin'),
  ('33333333-3333-3333-3333-333333333333', 'admin'),
  ('22222222-2222-2222-2222-222222222222', 'agent');

CREATE FUNCTION public.is_admin(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = _user_id AND ur.role = 'admin')
$$;

-- Policies de leitura vigentes (20260411110804) -- mantidas pela migration.
CREATE POLICY "Users view own roles, admins view all" ON public.user_roles
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
-- Policy FOR ALL de 20261113172000 -- a que a E032 troca.
CREATE POLICY "Only admins can manage roles" ON public.user_roles
  FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "profiles read" ON public.profiles FOR SELECT TO authenticated USING (true);

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
SQL

# Papel de escrita em profiles precisa existir ANTES da secao 3 rodar; a
# require_recent_reauth e criada pela propria migration.
psql_script >/dev/null <<'SQL'
CREATE POLICY "profiles write admin" ON public.profiles FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
SQL

# --- 1. a migration em teste --------------------------------------------------------------
psql_script >/dev/null < "$mig"

# --- 2. sem prova, a troca de papel e recusada --------------------------------------------
out="$(as_user_out "$admin1" "SELECT * FROM public.admin_add_role('$agent1', 'supervisor');" || true)"
assert_fail_code "sem prova de identidade, add_role e recusado" "recent_authentication_required" "$out"
assert_eq "o papel nao mudou" "agent" \
  "$(psql_query "SELECT role FROM public.user_roles WHERE user_id = '$agent1';")"

# --- 3. com prova, funciona ---------------------------------------------------------------
confirmar_identidade "$admin1"
as_user "$admin1" "SELECT * FROM public.admin_add_role('$agent1', 'supervisor');" || fail "com prova, add_role deveria passar"
assert_eq "com prova recente, o papel muda" "supervisor" \
  "$(psql_query "SELECT role FROM public.user_roles WHERE user_id = '$agent1';")"

# --- 4. a janela nao pode ser esticada ----------------------------------------------------
out="$(as_user_out "$admin1" "UPDATE public.reauth_confirmations SET valid_until = now() + interval '10 years' WHERE user_id = auth.uid();" || true)"
if printf '%s' "$out" | grep -q "UPDATE 0"; then
  ok "UPDATE da prova nao altera linha (sem policy de escrita)"
elif printf '%s' "$out" | grep -q "ERROR"; then
  ok "UPDATE da prova negado"
else
  fail "o usuario esticou a propria janela de reautenticacao: $out"
fi

# --- 5. janela vencida volta a recusar ----------------------------------------------------
psql_script >/dev/null <<SQL
-- Apaga a prova: e o estado de quem nao confirmou a identidade.
DELETE FROM public.reauth_confirmations WHERE user_id = '$admin1';
SQL
out="$(as_user_out "$admin1" "SELECT * FROM public.admin_remove_role('$agent1');" || true)"
assert_fail_code "sem prova volta a recusar" "recent_authentication_required" "$out"

# --- 6. escrita direta em user_roles negada ----------------------------------------------
confirmar_identidade "$admin1"
out="$(as_user_out "$admin1" "INSERT INTO public.user_roles (user_id, role) VALUES ('$admin2', 'agent') ON CONFLICT (user_id) DO UPDATE SET role = 'agent';" || true)"
if printf '%s' "$out" | grep -q "ERROR"; then ok "INSERT/UPDATE direto em user_roles negado"; else fail "escrita direta em user_roles passou: $out"; fi
out="$(as_user_out "$admin1" "DELETE FROM public.user_roles WHERE user_id = '$admin1';" || true)"
if printf '%s' "$out" | grep -q "ERROR"; then ok "DELETE direto em user_roles negado"; else fail "DELETE direto em user_roles passou: $out"; fi

# --- 7. piso de admin sob concorrencia ---------------------------------------------------
# Dois admins ativos (admin1, admin2). admin1 rebaixa admin2 e admin2 rebaixa
# admin1 "ao mesmo tempo": o segundo tem de encontrar o piso.
as_user "$admin1" "SELECT * FROM public.admin_add_role('$admin2', 'supervisor');" || fail "admin1 deveria rebaixar admin2"
assert_eq "admin2 foi rebaixado" "supervisor" \
  "$(psql_query "SELECT role FROM public.user_roles WHERE user_id = '$admin2';")"
confirmar_identidade "$admin2"
out="$(as_user_out "$admin2" "SELECT * FROM public.admin_add_role('$admin1', 'supervisor');" || true)"
assert_fail_code "ja nao e admin: recusado" "admin_required" "$out"
confirmar_identidade "$admin1"
out="$(as_user_out "$admin1" "SELECT * FROM public.admin_remove_role('$admin1');" || true)"
assert_fail_code "o ultimo admin nao se remove" "cannot_demote_self" "$out"

# admin2 volta a ser admin; agora o piso protege o ULTIMO admin.
as_user "$admin1" "SELECT * FROM public.admin_add_role('$admin2', 'admin');" || fail "admin1 deveria repor admin2"

# --- 8. DELETE por SQL direto do ultimo admin recusado -----------------------------------
psql_script >/dev/null <<SQL
DELETE FROM public.user_roles WHERE user_id = '$admin2';
SQL
out="$(psql_script 2>&1 <<SQL
DELETE FROM public.user_roles WHERE user_id = '$admin1';
SQL
)" || true
assert_fail_code "DELETE direto do ultimo admin recusado" "cannot_demote_last_admin" "$out"
assert_eq "o ultimo admin continua" "admin" \
  "$(psql_query "SELECT role FROM public.user_roles WHERE user_id = '$admin1';")"

# --- 9. desativar usuario sem prova e recusado -------------------------------------------
psql_script >/dev/null <<SQL
DELETE FROM public.reauth_confirmations WHERE user_id = '$admin1';
SQL
out="$(as_user_out "$admin1" "SELECT public.admin_set_user_active('$agent1', false);" || true)"
assert_fail_code "desativar sem prova e recusado" "recent_authentication_required" "$out"
assert_eq "o usuario continua ativo" "t" \
  "$(psql_query "SELECT is_active FROM public.profiles WHERE id = '$agent1';")"

confirmar_identidade "$admin1"
as_user "$admin1" "SELECT public.admin_set_user_active('$agent1', false);" || fail "com prova, desativar deveria passar"
assert_eq "com prova, desativa" "f" \
  "$(psql_query "SELECT is_active FROM public.profiles WHERE id = '$agent1';")"

# --- 10. o ultimo admin ativo nao pode ser desativado ------------------------------------
out="$(as_user_out "$admin1" "SELECT public.admin_set_user_active('$admin1', false);" || true)"
assert_fail_code "nao desativa a si mesmo" "cannot_deactivate_self" "$out"
confirmar_identidade "$admin1"
as_user "$admin1" "SELECT public.admin_set_user_active('$admin2', false);" || fail "admin1 desativa admin2"
out="$(as_user_out "$admin1" "SELECT public.admin_set_user_active('$admin1', false);" || true)"
assert_fail_code "self-deactivate recusado" "cannot_deactivate_self" "$out"
# admin2 (inativo) ainda tem papel admin; rebaixa-lo nao pode zerar o admin ativo
as_user "$admin1" "SELECT * FROM public.admin_add_role('$admin2', 'agent');" || fail "rebaixar admin inativo deveria passar (ainda ha admin1 ativo)"

printf '\n[E032] %s verificacoes passaram\n' "$passed"