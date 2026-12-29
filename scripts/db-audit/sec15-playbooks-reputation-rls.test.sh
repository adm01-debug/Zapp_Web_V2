#!/usr/bin/env bash
# SEC-SAIDAS_DE_INFORMACAO-15 (docs/audits/SEGURANCA_SAIDAS_DE_INFORMACAO_2026-10-07.md:486).
#
# Prova, em PostgreSQL 17 descartavel, que playbooks e number_reputation sairam
# de "qualquer autenticado le a tabela inteira" e passaram a ser lidas so por
# admin/supervisor — o mesmo vinculo que a escrita ja exigia.
#
# Red-first: antes da migration as duas tabelas tem SELECT USING (true), ou seja
# o agente ve a linha do admin. Se o harness nao reproduzir esse vazamento antes
# da migration, ele nao estaria provando nada.
set -Eeuo pipefail
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration_file="$repo_root/supabase/migrations/20261217013000_sec15_playbooks_reputation_leitura_admin.sql"
postgres_image="${SEC15_RLS_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-sec15-rls-$RANDOM-$$"
test_password="sec15_rls_test_only"
admin_uid='40000000-0000-0000-0000-000000000001'
agent_uid='40000000-0000-0000-0000-000000000002'
cleanup() { docker rm -f -v "$container_name" >/dev/null 2>&1 || true; }
trap cleanup EXIT
fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
psql_test() { docker exec -i "$container_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
[[ -f "$migration_file" ]] || fail 'migration do SEC-15 nao existe'
for attempt in 1 2 3; do
  docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  if ! docker run -d --name "$container_name" -e POSTGRES_PASSWORD="$test_password" "$postgres_image" >/dev/null; then
    printf 'WARN: container falhou (%s/3)\n' "$attempt" >&2; continue
  fi
  ready=false
  if bash "$repo_root/scripts/db-audit/wait-postgres-final-start.sh" "$container_name" 30; then
    ready=true
  fi
  [[ "$ready" == true ]] && break
done
[[ "$ready" == true ]] || fail 'PostgreSQL 17 descartavel nao ficou pronto'
psql_test >/dev/null <<'SQL'
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
DO $__guard__$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$; END IF; END $__guard__$;
CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid UNIQUE, role text NOT NULL);
CREATE FUNCTION public.is_admin_or_supervisor(p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user AND role IN ('admin','supervisor'))
$$;
CREATE TABLE public.playbooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  created_by uuid
);
CREATE TABLE public.number_reputation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  whatsapp_connection_id uuid NOT NULL,
  health_score integer NOT NULL DEFAULT 100,
  warmup_day integer,
  daily_limit integer
);
ALTER TABLE public.playbooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.number_reputation ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.playbooks, public.number_reputation FROM PUBLIC;
GRANT ALL ON public.playbooks, public.number_reputation TO authenticated;
-- estado efetivo pre-migration: leitura aberta para qualquer autenticado.
CREATE POLICY "Authenticated can view playbooks"
  ON public.playbooks FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can view reputation"
  ON public.number_reputation FOR SELECT TO authenticated USING (true);
INSERT INTO public.profiles(id, user_id, role) VALUES
  ('40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'admin'),
  ('40000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002', 'agent');
INSERT INTO public.playbooks(name) VALUES ('Playbook interno do admin');
INSERT INTO public.number_reputation(whatsapp_connection_id) VALUES ('50000000-0000-0000-0000-000000000001');
SQL
conta_como() { # $1 = uid, $2 = tabela
  psql_test -Atqc "BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = '$1'; SELECT count(*) FROM public.$2; COMMIT;"
}
# --- red-first: o agente ve o dado antes da migration (o vazamento) ---
[[ "$(conta_como "$agent_uid" playbooks)" == '1' ]] \
  || fail 'harness invalido: o agente deveria ver playbooks antes da migration'
[[ "$(conta_como "$agent_uid" number_reputation)" == '1' ]] \
  || fail 'harness invalido: o agente deveria ver number_reputation antes da migration'
printf '[OK] red-first: antes do SEC-15 o agente lia as duas tabelas inteiras (vazamento reproduzido).\n'
# --- aplica a migration (e prova idempotencia) ---
psql_test < "$migration_file" >/dev/null || fail 'migration do SEC-15 nao aplicou'
psql_test < "$migration_file" >/dev/null || fail 'migration do SEC-15 nao e idempotente'
# --- agente NAO le mais ---
[[ "$(conta_como "$agent_uid" playbooks)" == '0' ]] || fail 'SEC-15: o agente continua lendo playbooks'
[[ "$(conta_como "$agent_uid" number_reputation)" == '0' ]] \
  || fail 'SEC-15: o agente continua lendo number_reputation'
# --- admin continua lendo (sem regressao de acesso legitimo) ---
[[ "$(conta_como "$admin_uid" playbooks)" == '1' ]] || fail 'SEC-15: admin perdeu a leitura de playbooks'
[[ "$(conta_como "$admin_uid" number_reputation)" == '1' ]] \
  || fail 'SEC-15: admin perdeu a leitura de number_reputation'
printf '[OK] SEC-15: playbooks e number_reputation legiveis so por admin/supervisor.\n'