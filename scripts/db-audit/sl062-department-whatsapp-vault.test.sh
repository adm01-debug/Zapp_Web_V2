#!/usr/bin/env bash
# SL-062 ? departments.whatsapp_api_key ? Vault
# (docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md ? 3.6).
#
# DEFEITO (estado anterior): a chave da instancia WhatsApp do departamento ficava em TEXTO PURO em
# public.departments.whatsapp_api_key. F10 fechou a LEITURA de tela e a ACL fechou a escrita direta,
# mas o valor seguia em coluna de tabela (exposto a backup/pg_dump/snapshot privilegiado).
#
# ESTE CONTRATO roda em PostgreSQL descartavel (docker), monta um VAULT FALSO com o contrato real da
# extensao supabase_vault (vault.secrets, vault.decrypted_secrets, vault.create_secret(text,text,text)
# RETURNS uuid, vault.update_secret(uuid,text)) e aplica o ARQUIVO REAL da migration
#   supabase/migrations/20261205210000_sl062_departments_segredo_vault.sql
# sobre um estado FIEL ao canonico depois de F10 (coluna em texto puro ainda presente).
#
# BLOCO A ? estado ANTERIOR: a coluna tem o segredo e a leitura de servidor devolve o texto puro.
# BLOCO B ? migration aplicada:
#           B.1 a chave existente foi para o Vault e a coluna de texto puro NAO existe mais;
#           B.2 o contrato de LEITURA de tela (get_department_whatsapp_config) nao mudou nem vaza a chave;
#           B.3 service_role continua LENDO a chave, agora decifrada do Vault (mesmo json de antes);
#           B.4 authenticated/anon NAO executam os leitores de servidor;
#           B.5 a ESCRITA grava no Vault (create na 1a vez, update na 2a), mantem a chave com
#               p_api_key NULL, audita sem segredo e nao regrava em coluna de tabela;
#           B.6 DROP COLUMN nao perdeu dado (a chave antiga e a nova estao no Vault);
#           B.7 a migration e RE-EXECUTAVEL (idempotente) sem duplicar segredo.
#
# Uso: bash scripts/db-audit/sl062-department-whatsapp-vault.test.sh
#      SL062_VAULT_TEST_POSTGRES_IMAGE=postgres:17-alpine   (default)

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261205210000_sl062_departments_segredo_vault.sql"
postgres_image="${SL062_VAULT_TEST_POSTGRES_IMAGE:-${POSTGRES_TEST_IMAGE:-postgres:17-alpine}}"
container_name="zapp-v2-sl062-vault-test-$$"
tmp_base="${TMPDIR:-$repo_root/.tmp}"
tmp_dir="$tmp_base/zapp-v2-sl062-vault-test.$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-sl062-vault-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
  case "$tmp_dir" in */zapp-v2-sl062-vault-test.*) rm -rf -- "$tmp_dir" ;; esac
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
pass() { printf '[PASS] %s\n' "$1"; }

psql_db()  { docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d "$1" -c "$2"; }
psql_file_db() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d "$1" < "$2"; }
as_user() {
  local jwt="$1" role="$2" sql="$3"
  docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "SET ROLE $role; SELECT set_config('request.jwt.claims', '$jwt', false); $sql"
}
expect_value() { # label expected sql
  local l="$1" e="$2" s="$3" a; a="$(psql_db postgres "$s" | tail -n1)"
  [[ "$a" == "$e" ]] || fail "$l: esperado '$e', obtido '$a'"; pass "$l"
}
expect_value_as() { # label expected jwt role sql
  local l="$1" e="$2" j="$3" r="$4" s="$5" a; a="$(as_user "$j" "$r" "$s" | tail -n1)"
  [[ "$a" == "$e" ]] || fail "$l: esperado '$e', obtido '$a'"; pass "$l"
}
expect_error_as() { # label needle jwt role sql
  local l="$1" needle="$2" j="$3" r="$4" s="$5" out st
  set +e; out="$(as_user "$j" "$r" "$s" 2>&1)"; st=$?; set -e
  (( st == 0 )) && { printf '%s\n' "$out" >&2; fail "$l: deveria falhar, mas passou"; }
  [[ "$out" == *"$needle"* ]] || { printf '%s\n' "$out" >&2; fail "$l: esperava '$needle' no erro"; }
  pass "$l"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"

mkdir -p "$tmp_dir"
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=sl062_test_only "$postgres_image" >/dev/null

ready=0
for _ in $(seq 1 90); do
  if psql_db postgres 'SELECT 1' >/dev/null 2>&1; then ready=$((ready + 1)); (( ready >= 2 )) && break; else ready=0; fi
  sleep 1
done
(( ready >= 2 )) || fail "PostgreSQL descartavel ($postgres_image) nao ficou pronto"

psql_db postgres 'DO $zap$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $n$anon$n$) THEN CREATE ROLE anon NOLOGIN; END IF; END $zap$; DO $zap$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $n$authenticated$n$) THEN CREATE ROLE authenticated NOLOGIN; END IF; END $zap$; DO $zap$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $n$service_role$n$) THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END $zap$; ALTER ROLE service_role BYPASSRLS;' >/dev/null

# ?? estado ANTERIOR (depois de F10) + Vault FALSO ????????????????????????????????????????????
cat > "$tmp_dir/pre.sql" <<'SQL'
CREATE SCHEMA IF NOT EXISTS auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT coalesce(
       nullif(current_setting('request.jwt.claim.sub', true), ''),
       nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
     )::uuid $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;

-- Vault falso: mesmo contrato da extensao supabase_vault (schema vault + 3 funcoes + 2 views).
CREATE SCHEMA vault;
CREATE TABLE vault._secrets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE,
  description text,
  secret text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE VIEW vault.secrets AS SELECT id, name, description, created_at, updated_at FROM vault._secrets;
CREATE VIEW vault.decrypted_secrets AS
  SELECT id, name, description, secret AS decrypted_secret, created_at, updated_at FROM vault._secrets;
CREATE FUNCTION vault.create_secret(p_secret text, p_name text DEFAULT NULL, p_description text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql VOLATILE AS $f$
DECLARE v_id uuid;
BEGIN
  IF p_secret IS NULL OR p_secret = '' THEN RAISE EXCEPTION 'vault: segredo vazio'; END IF;
  INSERT INTO vault._secrets(name, description, secret)
  VALUES (p_name, p_description, p_secret)
  RETURNING id INTO v_id;
  RETURN v_id;
END; $f$;
CREATE FUNCTION vault.update_secret(p_id uuid, p_secret text)
RETURNS void LANGUAGE plpgsql VOLATILE AS $f$
BEGIN
  UPDATE vault._secrets SET secret = p_secret, updated_at = now() WHERE id = p_id;
END; $f$;
GRANT USAGE ON SCHEMA vault TO service_role;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  name text,
  role text DEFAULT 'agent',
  department_id uuid,
  is_active boolean DEFAULT true
);
CREATE TABLE public.user_roles (
  user_id uuid NOT NULL,
  role text NOT NULL,
  PRIMARY KEY (user_id, role)
);
CREATE TABLE public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  whatsapp_mode text,
  whatsapp_api_key text,
  whatsapp_instance_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.department_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  action text NOT NULL,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  profile_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.department_audit_logs ADD CONSTRAINT department_audit_logs_action_check CHECK (action IN (
  'accept_invite','create_invite','join_department','leave_department','remove_member','update_settings',
  'delete_department','create_department','update_role','kick_member','create_group','delete_group',
  'whatsapp_updated'));
CREATE INDEX departments_whatsapp_api_key_vault_idx_none ON public.departments(name);

CREATE OR REPLACE FUNCTION public.current_profile_id() RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
  AS $function$ SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1; $function$;
GRANT EXECUTE ON FUNCTION public.current_profile_id() TO authenticated;
CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
  AS $function$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin','supervisor')); $function$;
GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) TO authenticated, service_role;

-- F10 ja aplicado: leitura de tela sem a chave, escrita auditada e leitores de servidor em texto puro.
CREATE OR REPLACE FUNCTION public.get_department_whatsapp_config(p_department_id uuid)
RETURNS TABLE (mode text, instance_id text, has_api_key boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
BEGIN
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT d.whatsapp_mode, d.whatsapp_instance_id, (NULLIF(d.whatsapp_api_key, '') IS NOT NULL)
    FROM public.departments d WHERE d.id = p_department_id;
END; $f$;
REVOKE EXECUTE ON FUNCTION public.get_department_whatsapp_config(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_department_whatsapp_config(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_department_whatsapp_config(
  p_department_id uuid, p_whatsapp_mode text, p_api_key text DEFAULT NULL::text, p_instance_id text DEFAULT NULL::text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE v_profile_id uuid := public.current_profile_id(); v_has_api_key boolean;
BEGIN
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authorized');
  END IF;
  IF p_whatsapp_mode NOT IN ('none','evolution','official') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_mode');
  END IF;
  UPDATE public.departments
  SET whatsapp_mode = p_whatsapp_mode,
      whatsapp_api_key = COALESCE(p_api_key, whatsapp_api_key),
      whatsapp_instance_id = COALESCE(p_instance_id, whatsapp_instance_id),
      updated_at = now()
  WHERE id = p_department_id
  RETURNING (NULLIF(whatsapp_api_key, '') IS NOT NULL) INTO v_has_api_key;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'department_not_found'); END IF;
  INSERT INTO public.department_audit_logs(department_id, action, profile_id, details)
  VALUES (p_department_id, 'whatsapp_updated', v_profile_id,
          jsonb_build_object('mode', p_whatsapp_mode, 'has_api_key', COALESCE(v_has_api_key, false)));
  RETURN jsonb_build_object('ok', true);
END; $f$;
REVOKE EXECUTE ON FUNCTION public.set_department_whatsapp_config(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_department_whatsapp_config(uuid, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_department_whatsapp_credentials(p_department_id uuid) RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE v_row public.departments%ROWTYPE;
BEGIN
  IF current_setting('request.jwt.claims', true)::jsonb ->> 'role' <> 'service_role' THEN
    RAISE EXCEPTION 'access_denied';
  END IF;
  SELECT * INTO v_row FROM public.departments WHERE id = p_department_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('whatsapp_mode', v_row.whatsapp_mode, 'whatsapp_api_key', v_row.whatsapp_api_key,
                            'whatsapp_instance_id', v_row.whatsapp_instance_id);
END; $f$;
REVOKE EXECUTE ON FUNCTION public.get_department_whatsapp_credentials(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_department_whatsapp_credentials(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.get_department_whatsapp_api_key(p_department_id uuid) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE v_key text;
BEGIN
  IF current_setting('request.jwt.claims', true)::jsonb ->> 'role' <> 'service_role' THEN
    RAISE EXCEPTION 'access_denied';
  END IF;
  SELECT whatsapp_api_key INTO v_key FROM public.departments WHERE id = p_department_id;
  RETURN v_key;
END; $f$;
REVOKE EXECUTE ON FUNCTION public.get_department_whatsapp_api_key(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_department_whatsapp_api_key(uuid) TO service_role;

GRANT SELECT ON public.departments, public.profiles TO authenticated;
SQL

cat > "$tmp_dir/seed.sql" <<'SQL'
DELETE FROM public.department_audit_logs;
DELETE FROM public.user_roles;
DELETE FROM public.departments;
DELETE FROM public.profiles;

INSERT INTO public.profiles (id, user_id, name, role, department_id, is_active) VALUES
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Atila', 'agent', 'd0000000-0000-0000-0000-000000000001', true),
  ('a0000000-0000-0000-0000-000000000003', '33333333-3333-3333-3333-333333333333', 'Eva',   'agent', 'd0000000-0000-0000-0000-000000000001', true);
INSERT INTO public.user_roles (user_id, role) VALUES ('33333333-3333-3333-3333-333333333333', 'admin');
INSERT INTO public.departments (id, name, is_active, whatsapp_mode, whatsapp_api_key, whatsapp_instance_id) VALUES
  ('d0000000-0000-0000-0000-000000000001', 'Comercial', true, 'evolution', 'SEGREDO-LEGADO-123', 'inst-1'),
  ('d0000000-0000-0000-0000-000000000002', 'Suporte',   true, 'none',      NULL,                 NULL);
SQL

psql_file_db postgres "$tmp_dir/pre.sql" >/dev/null
psql_file_db postgres "$tmp_dir/seed.sql" >/dev/null
pass 'A.0 estado anterior montado (F10 aplicado, chave em texto puro, Vault falso)'

DEP1='d0000000-0000-0000-0000-000000000001'
DEP2='d0000000-0000-0000-0000-000000000002'
ATILA='{"role":"authenticated","sub":"11111111-1111-1111-1111-111111111111"}'
EVA='{"role":"authenticated","sub":"33333333-3333-3333-3333-333333333333"}'
SR='{"role":"service_role"}'

printf '\n============ BLOCO A ? estado anterior ============\n'
expect_value 'A.1 (DEFEITO) a coluna de texto puro existe' 't' \
  "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='departments' AND column_name='whatsapp_api_key');"
expect_value 'A.2 (DEFEITO) o leitor de servidor devolve a chave em texto puro' 'SEGREDO-LEGADO-123' \
  "SELECT public.get_department_whatsapp_api_key('$DEP1');"
expect_value 'A.3 o Vault falso esta vazio (nenhum segredo semeado)' '0' 'SELECT count(*) FROM vault._secrets;'

printf '\n============ BLOCO B ? migration aplicada ============\n'
psql_file_db postgres "$migration" >/dev/null
pass 'B.0 a migration real aplicou sem erro'

expect_value 'B.1 a coluna de texto puro NAO existe mais' 'f' \
  "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='departments' AND column_name='whatsapp_api_key');"
expect_value 'B.1b a referencia ao Vault existe (uuid)' 'uuid' \
  "SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='departments' AND column_name='whatsapp_api_key_vault_id';"
expect_value 'B.1c exatamente 1 segredo foi criado no Vault' '1' 'SELECT count(*) FROM vault._secrets;'
expect_value 'B.1d o nome do segredo segue o padrao department_whatsapp_api_key_<id>' 't' \
  "SELECT EXISTS (SELECT 1 FROM vault._secrets WHERE name = 'department_whatsapp_api_key_$DEP1');"
expect_value 'B.1e o valor migrado e byte a byte o anterior' 't' \
  "SELECT EXISTS (SELECT 1 FROM vault._secrets WHERE name = 'department_whatsapp_api_key_$DEP1' AND secret = 'SEGREDO-LEGADO-123');"
expect_value 'B.1f o departamento aponta para o segredo' "t" \
  "SELECT d.whatsapp_api_key_vault_id = s.id FROM public.departments d JOIN vault._secrets s ON s.name = 'department_whatsapp_api_key_$DEP1' WHERE d.id = '$DEP1';"

expect_value_as 'B.2 a leitura de TELA segue igual para o admin (mode|instance|has_key)' 'evolution|inst-1|true' "$EVA" authenticated \
  "SELECT mode||'|'||coalesce(instance_id,'')||'|'||has_api_key FROM public.get_department_whatsapp_config('$DEP1');"
expect_value_as 'B.2b a leitura de TELA nao expoe o segredo' 'f' "$EVA" authenticated \
  "SELECT ((public.get_department_whatsapp_config('$DEP1'))::text LIKE '%SEGREDO%');"
expect_error_as 'B.2c agente segue negado na leitura de tela' 'not_authorized' "$ATILA" authenticated \
  "SELECT * FROM public.get_department_whatsapp_config('$DEP1');"

expect_value_as 'B.3 service_role le a chave decifrada do Vault' 'SEGREDO-LEGADO-123' "$SR" service_role \
  "SELECT public.get_department_whatsapp_api_key('$DEP1');"
expect_value_as 'B.3b o json de credencial mantem formato e valores' 'evolution|SEGREDO-LEGADO-123|inst-1' "$SR" service_role \
  "SELECT (c->>'whatsapp_mode') || '|' || (c->>'whatsapp_api_key') || '|' || (c->>'whatsapp_instance_id') FROM (SELECT public.get_department_whatsapp_credentials('$DEP1') AS c) t;"
expect_value_as 'B.3c departamento inexistente devolve NULL' 't' "$SR" service_role \
  "SELECT public.get_department_whatsapp_credentials('d0000000-0000-0000-0000-0000000000ff') IS NULL;"

expect_error_as 'B.4 authenticated NAO executa o leitor de credencial' 'permission denied' "$ATILA" authenticated \
  "SELECT public.get_department_whatsapp_credentials('$DEP1');"
expect_error_as 'B.4b authenticated NAO executa o leitor da chave' 'permission denied' "$ATILA" authenticated \
  "SELECT public.get_department_whatsapp_api_key('$DEP1');"
expect_error_as 'B.4c anon NAO executa o leitor da chave' 'permission denied' '{"role":"anon"}' anon \
  "SELECT public.get_department_whatsapp_api_key('$DEP1');"

expect_value_as 'B.5 a escrita com chave nova responde ok' 'true' "$EVA" authenticated \
  "SELECT public.set_department_whatsapp_config('$DEP1','evolution','CHAVE-NOVA-999','inst-9')->>'ok';"
expect_value 'B.5b a chave nova esta no Vault' 't' \
  "SELECT EXISTS (SELECT 1 FROM vault._secrets WHERE name = 'department_whatsapp_api_key_$DEP1' AND secret = 'CHAVE-NOVA-999');"
expect_value 'B.5c o segredo NAO foi duplicado (update, nao create)' '1' 'SELECT count(*) FROM vault._secrets;'
expect_value 'B.5d a instancia foi atualizada' 'inst-9' "SELECT whatsapp_instance_id FROM public.departments WHERE id = '$DEP1';"
expect_value 'B.5e a auditoria guardou o estado e NAO o segredo' 'evolution|true|false' \
  "SELECT coalesce((details->>'mode'),'')||'|'||coalesce((details->>'has_api_key'),'')||'|'||(details::text LIKE '%CHAVE-NOVA%') FROM public.department_audit_logs WHERE action='whatsapp_updated' ORDER BY created_at DESC, id DESC LIMIT 1;"

expect_value_as 'B.6 a escrita com p_api_key NULL mantem a chave' 'true' "$EVA" authenticated \
  "SELECT public.set_department_whatsapp_config('$DEP1','official',NULL,NULL)->>'ok';"
expect_value 'B.6b o valor do Vault nao mudou com p_api_key NULL' 't' \
  "SELECT EXISTS (SELECT 1 FROM vault._secrets WHERE name = 'department_whatsapp_api_key_$DEP1' AND secret = 'CHAVE-NOVA-999');"
expect_value 'B.6c a auditoria marca has_api_key = true (estado armazenado)' 'true' \
  "SELECT details->>'has_api_key' FROM public.department_audit_logs WHERE action='whatsapp_updated' ORDER BY created_at DESC, id DESC LIMIT 1;"

expect_value_as 'B.7 primeira escrita em departamento SEM chave cria o segredo' 'true' "$EVA" authenticated \
  "SELECT public.set_department_whatsapp_config('$DEP2','evolution','CHAVE-SUPORTE-1',NULL)->>'ok';"
expect_value 'B.7b o segundo departamento tem o proprio segredo' 't' \
  "SELECT EXISTS (SELECT 1 FROM vault._secrets WHERE name = 'department_whatsapp_api_key_$DEP2' AND secret = 'CHAVE-SUPORTE-1');"
expect_value 'B.7c dois departamentos = dois segredos' '2' 'SELECT count(*) FROM vault._secrets;'

expect_value_as 'B.8 guarda canonica preservada: agente negado na ESCRITA' 'not_authorized' "$ATILA" authenticated \
  "SELECT public.set_department_whatsapp_config('$DEP1','official','X',NULL)->>'error';"
expect_value_as 'B.8b modo invalido preservado' 'invalid_mode' "$EVA" authenticated \
  "SELECT public.set_department_whatsapp_config('$DEP1','telegram',NULL,NULL)->>'error';"
expect_value_as 'B.8c departamento inexistente preservado' 'department_not_found' "$EVA" authenticated \
  "SELECT public.set_department_whatsapp_config('d0000000-0000-0000-0000-0000000000ff','official',NULL,NULL)->>'error';"
expect_value 'B.8d nenhuma escrita do agente tocou o Vault' '2' 'SELECT count(*) FROM vault._secrets;'

expect_value 'B.9 a migration e idempotente: reaplicar nao duplica segredo' '2' \
  "SELECT count(*) FROM vault._secrets;"
psql_file_db postgres "$migration" >/dev/null
expect_value 'B.9b reexecucao preservou os 2 segredos' '2' 'SELECT count(*) FROM vault._secrets;'
expect_value_as 'B.9c reexecucao preservou a leitura de servidor' 'CHAVE-NOVA-999' "$SR" service_role \
  "SELECT public.get_department_whatsapp_api_key('$DEP1');"

printf '\nPASS: SL-062 ? a chave da instancia WhatsApp do departamento vive no Vault (referencia na tabela),\n'
printf 'a coluna em texto puro foi removida sem perder dado, leitura/escrita/auditoria e permissoes\n'
printf 'preservadas byte a byte e a migration e reexecutavel.\n'
