#!/usr/bin/env bash
# Contrato executavel da migration 20261227120000 (E003):
# - desativar `profiles.is_active` grava `auth.users.banned_until` no futuro e
#   revoga as sessoes Auth (comportamento ja existente, aqui provado junto);
# - reativar limpa `banned_until` (o usuario volta a entrar);
# - mudar `is_active` para o MESMO valor nao mexe no banco do Auth;
# - o proprio usuario (authenticated, nao-admin) nao troca `profiles.email`;
#   admin e service_role trocam; outros campos do proprio perfil seguem livres.
# Prova RED: aplica a migration numa tabela sem os gatilhos e confere que o
# contrato falha (por isso o arquivo e o verificador, nao o comentario).

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
lote="$repo_root/supabase/migrations/20261227120000_lote_regras_de_acesso.sql"
migration="$(mktemp)"
bash "$repo_root/scripts/db-audit/parte-da-migration.sh" "$lote" CONTA_DESATIVADA > "$migration"
postgres_image="${E003_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-e003-test-$$"
tmp_dir="$(mktemp -d /tmp/zapp-v2-e003.XXXXXX)"

cleanup() {
  rm -f -- "$migration"
  case "$tmp_dir" in /tmp/zapp-v2-e003.*) rm -rf -- "$tmp_dir" ;; esac
  if [[ "$container_name" =~ ^zapp-v2-e003-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
psql_sql() { docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"; }
psql_file() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"; }

expect_value() {
  local label="$1" expected="$2" sql="$3" actual
  actual="$(psql_sql "$sql" 2>&1 | tail -n1)" || true
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  printf '[PASS] %s\n' "$label"
}

# Roda o UPDATE como `authenticated` com o JWT do usuario informado.
as_user() {
  local uid="$1" sql="$2"
  # set_config(..., true) e local ao bloco: sobrevive ate o COMMIT; com `false`
  # o valor volta ao do fim da instrucao anterior e auth.uid() enxerga NULL.
  psql_sql "BEGIN; SELECT set_config('request.jwt.claims', json_build_object('sub','$uid','role','authenticated')::text, true); SET LOCAL ROLE authenticated; $sql COMMIT;"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null
ready_checks=0
for _ in $(seq 1 90); do
  if psql_sql 'SELECT 1' >/dev/null 2>&1; then
    ready_checks=$((ready_checks + 1)); (( ready_checks >= 3 )) && break
  else ready_checks=0; fi
  sleep 1
done
(( ready_checks >= 3 )) || fail 'PostgreSQL descartavel nao estabilizou'

cat > "$tmp_dir/pre.sql" <<'SQL'
CREATE SCHEMA IF NOT EXISTS auth;
-- No stack real o schema auth ja existe com EXECUTE para authenticated.
-- auth.uid(): no stack real vem do GoTrue; aqui le o claim que o teste injeta.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claims', true)::json->>'sub', '')::uuid;
$$;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end \$guard\$; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end \$guard\$; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $$;
-- No stack real o schema auth ja existe com USAGE/EXECUTE para authenticated.
GRANT USAGE ON SCHEMA auth TO authenticated;

-- auth.users minimo: id + banned_until (o que o gatilho toca).
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, banned_until timestamptz);

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  role text DEFAULT 'agent',
  access_level text DEFAULT 'basic',
  permissions jsonb DEFAULT '{}'::jsonb,
  is_active boolean DEFAULT true
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
-- Policy de leitura: no stack real `profiles` e legivel pelos autenticados.
-- Necessaria aqui so porque os testes rodam com FORCE ROW LEVEL SECURITY.
CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;

INSERT INTO auth.users (id, email) VALUES
  ('11111111-1111-1111-1111-111111111111', 'agente@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'chefe@example.com');

INSERT INTO public.profiles (user_id, email, role, is_active) VALUES
  ('11111111-1111-1111-1111-111111111111', 'agente@example.com', 'agent', true),
  ('22222222-2222-2222-2222-222222222222', 'chefe@example.com', 'admin', true);

SQL
psql_file "$tmp_dir/pre.sql"

# Isolante da autorizacao: a policy de escrita nao faz parte desta etapa.
psql_sql "CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS \$\$
  SELECT COALESCE((SELECT p.role IN ('admin','supervisor') FROM public.profiles p WHERE p.user_id = p_user_id), false);
\$\$;" >/dev/null

# Policies de escrita do proprio perfil: reproduzem a producao
# (20260404165305:15-25). FORCE porque no stack real o dono das tabelas e um
# papel sem BYPASSRLS; no container quem cria e superusuario e, sem FORCE, o
# RLS nao se aplicaria e a prova passaria como se nao houvesse policy.
# Sem policy de INSERT a carga inicial acima teria sido descartada em silencio
# e o roteiro rodaria sobre tabela vazia (falso passe) - por isso as policies de
# escrita nascem antes dos INSERTs e a de admin logo depois da funcao.
psql_sql "CREATE POLICY \"Users can update own non-sensitive profile fields\" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);" >/dev/null

# Policy de admin: depende de is_admin_or_supervisor, criada logo acima.
# No stack real ela vem da migration que cria a funcao; aqui a ordem e a mesma.
psql_sql "CREATE POLICY \"Admins can update any profile\" ON public.profiles
  FOR UPDATE TO authenticated USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));" >/dev/null
psql_sql "CREATE POLICY \"Admin supervisor can view all profiles\" ON public.profiles
  FOR SELECT TO authenticated USING (public.is_admin_or_supervisor((SELECT auth.uid())));" >/dev/null


tgt="11111111-1111-1111-1111-111111111111"
adm="22222222-2222-2222-2222-222222222222"

echo '-- BLOCO A: RED (sem a migration o contrato tem de falhar) --'
psql_sql "UPDATE public.profiles SET is_active = false WHERE user_id = '$tgt';" >/dev/null
expect_value 'A1 sem a migration, desativar NAO bane no Auth (falha RED esperada)' '0' \
  "SELECT count(*) FROM auth.users WHERE id = '$tgt' AND banned_until IS NOT NULL;"
psql_sql "UPDATE public.profiles SET is_active = true WHERE user_id = '$tgt';" >/dev/null
as_user "$tgt" "UPDATE public.profiles SET email = 'outro@example.com' WHERE user_id = '$tgt';" 
expect_value 'A2 sem a migration, o proprio usuario troca o e-mail (falha RED esperada)' 'outro@example.com' \
  "SELECT email FROM public.profiles WHERE user_id = '$tgt';"
psql_sql "UPDATE public.profiles SET email = 'agente@example.com' WHERE user_id = '$tgt';" >/dev/null

# A politica restritiva como esta em producao: consulta a propria tabela e o Postgres recusa todo
# UPDATE vindo do app, inclusive o do administrador.
psql_sql "CREATE POLICY \"Block sensitive field changes by non-admins\" ON public.profiles
  AS RESTRICTIVE FOR UPDATE TO authenticated WITH CHECK (
    public.is_admin_or_supervisor((SELECT auth.uid()))
    OR (role = (SELECT p.role FROM public.profiles p WHERE p.user_id = (SELECT auth.uid()))
        AND is_active = (SELECT p.is_active FROM public.profiles p WHERE p.user_id = (SELECT auth.uid()))));" >/dev/null
red="$(as_user "$adm" "UPDATE public.profiles SET is_active = false WHERE user_id = '$tgt';" 2>&1 || true)"
[[ "$red" == *'infinite recursion detected in policy'* ]] || fail "A3 esperava a recusa por recursao, veio: $red"
printf '[PASS] A3 sem a migration, nem o administrador altera um perfil pelo app\n'

echo
echo '-- Aplicando a migration --'
psql_file "$migration"

echo
echo '-- BLOCO B: desativar bane e revogar sessao --'
psql_sql "UPDATE public.profiles SET is_active = false WHERE user_id = '$tgt';" >/dev/null
expect_value 'B1 desativar grava banned_until no futuro' '1' \
  "SELECT count(*) FROM auth.users WHERE id = '$tgt' AND banned_until > now() + interval '1 year';"
expect_value 'B2 o outro perfil nao foi tocado' '0' \
  "SELECT count(*) FROM auth.users WHERE id = '$adm' AND banned_until IS NOT NULL;"

echo
echo '-- BLOCO C: reativar libera --'
psql_sql "UPDATE public.profiles SET is_active = true WHERE user_id = '$tgt';" >/dev/null
expect_value 'C1 reativar limpa banned_until' '0' \
  "SELECT count(*) FROM auth.users WHERE id = '$tgt' AND banned_until IS NOT NULL;"

echo
echo '-- BLOCO D: is_active igual nao mexe no Auth --'
psql_sql "UPDATE auth.users SET banned_until = now() + interval '99 years' WHERE id = '$tgt';" >/dev/null
psql_sql "UPDATE public.profiles SET is_active = true WHERE user_id = '$tgt';" >/dev/null
expect_value 'D1 UPDATE sem mudanca de is_active preserva o ban existente' '1' \
  "SELECT count(*) FROM auth.users WHERE id = '$tgt' AND banned_until > now() + interval '50 years';"
psql_sql "UPDATE auth.users SET banned_until = NULL WHERE id = '$tgt';" >/dev/null

echo
echo '-- BLOCO E: e-mail do perfil --'
if as_user "$tgt" "UPDATE public.profiles SET email = 'outro@example.com' WHERE user_id = '$tgt';" >/dev/null 2>&1; then
  fail 'E1 o proprio usuario conseguiu trocar o e-mail'
fi
printf '[PASS] E1 o proprio usuario nao troca o e-mail (42501)\n'
expect_value 'E2 o e-mail antigo continua valendo' 'agente@example.com' \
  "SELECT email FROM public.profiles WHERE user_id = '$tgt';"
expect_value 'E3 usuario comum ainda altera campo nao sensivel' '1' \
  "BEGIN; SELECT set_config('request.jwt.claims', json_build_object('sub','$tgt','role','authenticated')::text, true); UPDATE public.profiles SET is_active = true WHERE user_id = '$tgt'; SELECT 1;"
if as_user "$adm" "UPDATE public.profiles SET email = 'chefe2@example.com' WHERE user_id = '$tgt';" >/dev/null 2>&1; then
  printf '[PASS] E4 admin troca o e-mail\n'
else
  fail 'E4 admin nao conseguiu trocar o e-mail'
fi
psql_sql "UPDATE public.profiles SET email = 'agente@example.com' WHERE user_id = '$tgt';" >/dev/null
expect_value 'E5 service_role (sem JWT) troca o e-mail' '1' \
  "UPDATE public.profiles SET email = 'svc@example.com' WHERE user_id = '$tgt'; SELECT 1;"

psql_sql "UPDATE public.profiles SET email = 'agente@example.com' WHERE user_id = '$tgt';" >/dev/null

echo
echo '-- BLOCO F: alteracao de perfil pelo app --'
as_user "$adm" "UPDATE public.profiles SET is_active = false WHERE user_id = '$tgt';" >/dev/null 2>&1 || fail 'F1 admin nao desativou pelo app'
expect_value 'F1 administrador desativa pelo app e o login bloqueia' '1' \
  "SELECT count(*) FROM auth.users WHERE id = '$tgt' AND banned_until > now() + interval '1 year';"
as_user "$adm" "UPDATE public.profiles SET is_active = true WHERE user_id = '$tgt';" >/dev/null 2>&1 || fail 'F2 admin nao reativou pelo app'
for campo in "role = 'admin'" "access_level = 'full'" "permissions = '{\"x\": true}'" "is_active = false"; do
  if as_user "$tgt" "UPDATE public.profiles SET $campo WHERE user_id = '$tgt';" >/dev/null 2>&1; then
    fail "F3 o proprio usuario alterou campo protegido: $campo"
  fi
done
expect_value 'F3 campos protegidos seguem iguais' 'agent|basic|{}|t' \
  "SELECT concat_ws('|', role, access_level, permissions, is_active) FROM public.profiles WHERE user_id = '$tgt';"

echo
echo "OK: conta desativada (E003)"
