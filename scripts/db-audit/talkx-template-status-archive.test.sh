#!/usr/bin/env bash
# Harness descartavel (postgres:17-alpine) — aprovacao e arquivo de template do Talk X.
#
# Aplica as migrations REAIS que tocam o guard (20261126213000 N-127, 20261206090000
# X096 e 20261206220000 X090) e prova:
#   RED   — talkx_set_template_status (review/approved/draft) e archive_talkx_template
#           levantam 42501 talkx_template_update_requires_authorized_rpc;
#   GREEN — com 20261226141100 as quatro transicoes e o desarquivar funcionam, o
#           UPDATE direto do cliente segue barrado, so o dono da tabela usa o ramo
#           novo e ele so cobre as colunas de estado.
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migrations="$repo_root/supabase/migrations"
fix="${TALKX_STATUS_MIGRATION_FILE:-$migrations/20261226141100_talkx_template_status_e_arquivo_no_guard.sql}"
pg_image="${TALKX_STATUS_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
cid="talkx-status-$RANDOM-$$"
work_dir="$(mktemp -d)"

cleanup() {
  [[ "$cid" =~ ^talkx-status-[0-9]+-[0-9]+$ ]] && docker rm -f -v "$cid" >/dev/null 2>&1
  rm -rf -- "$work_dir"
}
trap cleanup EXIT INT TERM

fail() { printf '[FALHA] %s\n' "$1" >&2; exit 1; }
ok() { printf '[OK] %s\n' "$1"; }
psql_exec() { docker exec -i "$cid" psql -X -Atq -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
val() { psql_exec -c "$1"; }

author='50000000-0000-0000-0000-0000000000a1'
outsider='50000000-0000-0000-0000-0000000000b1'
admin='50000000-0000-0000-0000-0000000000c1'
profile_author='40000000-0000-0000-0000-0000000000a1'
profile_admin='40000000-0000-0000-0000-0000000000c1'
t='70000000-0000-0000-0000-000000000001'

# as <user_uuid> <sql> — roda como o cliente do app (role authenticated + JWT).
as() {
  printf "BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.role='authenticated'; SET LOCAL request.jwt.claim.sub='%s'; %s; COMMIT;\n" "$1" "$2" \
    | psql_exec 2>&1
}
expect_error() {
  local label="$1" expected="$2" output
  shift 2
  if output="$("$@" 2>&1)"; then fail "$label: deveria falhar com $expected -> $output"; fi
  [[ "$output" == *"$expected"* ]] || fail "$label: esperado $expected, obtido $output"
  ok "$label ($expected)"
}
expect_eq() {
  [[ "$3" == "$2" ]] || fail "$1: esperado '$2', obtido '$3'"
  ok "$1"
}
direct() { printf '%s;\n' "$1" | psql_exec 2>&1; }
status_of() { val "SELECT status FROM public.talkx_templates WHERE id='$t'"; }
set_status() { as "$1" "SELECT public.talkx_set_template_status('$t','$2'${3:+,'$3'})"; }
guard_error='talkx_template_update_requires_authorized_rpc'

docker run --rm -d --name "$cid" -e POSTGRES_PASSWORD=talkx_status_test_only "$pg_image" >/dev/null
ready=false
for _ in $(seq 1 90); do
  markers="$(docker logs "$cid" 2>&1 | grep -c 'database system is ready to accept connections' || true)"
  if [[ "$markers" -ge 2 ]] && val 'SELECT 1' >/dev/null 2>&1; then ready=true; break; fi
  sleep 1
done
[[ "$ready" == true ]] || fail 'PostgreSQL de teste não iniciou'

psql_exec >/dev/null <<SQL
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS \$\$
  SELECT NULLIF(current_setting('request.jwt.claim.role', true), '') \$\$;

CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid NOT NULL UNIQUE, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.admins (user_id uuid PRIMARY KEY);
CREATE FUNCTION public.get_profile_id_for_user(p uuid) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS \$\$
  SELECT id FROM public.profiles WHERE user_id = p AND is_active LIMIT 1 \$\$;
CREATE FUNCTION public.is_admin_or_supervisor(p uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS \$\$
  SELECT EXISTS (SELECT 1 FROM public.admins WHERE user_id = p) \$\$;

CREATE TABLE public.talkx_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, description text, category text NOT NULL DEFAULT 'geral',
  content text NOT NULL, media_url text, media_type text,
  tags text[] NOT NULL DEFAULT '{}', status text NOT NULL DEFAULT 'approved',
  use_count integer NOT NULL DEFAULT 0, custom_variables text[] NOT NULL DEFAULT '{}',
  interactive jsonb, current_version_id uuid,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.talkx_template_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid, version_number integer, name text, description text, category text,
  content text, status text, media_url text, media_type text, tags text[],
  custom_variables text[], saved_by uuid, note text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.talkx_template_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), template_id uuid, label text,
  content text, media_url text, media_type text, weight integer
);
CREATE TABLE public.talkx_campaigns (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), template_id uuid);

-- Os dois gatilhos ja existiam antes do N-127; o corpo vem das migrations abaixo.
CREATE FUNCTION public.guard_talkx_template_update() RETURNS trigger LANGUAGE plpgsql AS \$\$ BEGIN RETURN NEW; END \$\$;
CREATE FUNCTION public.set_talkx_template_updated_at() RETURNS trigger LANGUAGE plpgsql AS \$\$ BEGIN RETURN NEW; END \$\$;
CREATE TRIGGER trg_guard_talkx_template_update BEFORE UPDATE ON public.talkx_templates
  FOR EACH ROW EXECUTE FUNCTION public.guard_talkx_template_update();
CREATE TRIGGER update_talkx_templates_updated_at BEFORE UPDATE ON public.talkx_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_talkx_template_updated_at();

ALTER TABLE public.talkx_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY talkx_templates_select ON public.talkx_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY talkx_templates_update ON public.talkx_templates FOR UPDATE TO authenticated
  USING (created_by = public.get_profile_id_for_user(auth.uid()) OR public.is_admin_or_supervisor(auth.uid()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.talkx_templates TO authenticated, service_role;
GRANT SELECT ON public.talkx_template_versions TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_profile_id_for_user(uuid), public.is_admin_or_supervisor(uuid), auth.uid(), auth.role() TO authenticated;

INSERT INTO public.profiles (id, user_id) VALUES
  ('$profile_author', '$author'),
  ('40000000-0000-0000-0000-0000000000b1', '$outsider'),
  ('$profile_admin', '$admin');
INSERT INTO public.admins VALUES ('$admin');
INSERT INTO public.talkx_templates (id, name, content, status, created_by)
  VALUES ('$t', 'Modelo', 'Ola', 'draft', '$profile_author');
SQL

for m in 20261126213000_talkx_template_duplicate_archive_delete.sql \
  20261206090000_x096_interactive_no_template.sql \
  20261206220000_x090_aprovacao_template.sql; do
  psql_exec < "$migrations/$m" >/dev/null || fail "migration nao aplicou: $m"
done

# ── RED ──────────────────────────────────────────────────────────────────────
expect_error 'RED: enviar para revisao' "$guard_error" set_status "$author" review
expect_error 'RED: aprovar' "$guard_error" set_status "$admin" approved
expect_error 'RED: devolver' "$guard_error" set_status "$admin" draft motivo
expect_error 'RED: arquivar' "$guard_error" as "$author" "SELECT public.archive_talkx_template('$t', true)"

[[ -f "$fix" ]] || fail "migration da correcao nao encontrada: $fix"
psql_exec < "$fix" >/dev/null || fail 'correcao nao aplicou'
psql_exec < "$fix" >/dev/null || fail 'correcao nao reaplicou'

# ── GREEN: transicoes ────────────────────────────────────────────────────────
set_status "$author" review >/dev/null || fail 'autor nao enviou para revisao'
expect_eq 'autor envia para revisao' 'review' "$(status_of)"
expect_error 'autor nao aprova o proprio' 'talkx_template_approval_requires_role' set_status "$author" approved
expect_error 'terceiro nao envia template alheio' 'talkx_template_not_authorized' set_status "$outsider" review
set_status "$admin" approved >/dev/null || fail 'admin nao aprovou'
expect_eq 'admin aprova e assina' "approved|$profile_admin|t" \
  "$(val "SELECT status, approved_by, approved_at IS NOT NULL FROM public.talkx_templates WHERE id='$t'")"
expect_error 'devolver sem motivo' 'talkx_template_rejection_reason_required' set_status "$admin" draft
set_status "$admin" draft 'ajustar texto' >/dev/null || fail 'admin nao devolveu'
expect_eq 'admin devolve com motivo' 'draft||ajustar texto' \
  "$(val "SELECT status, approved_by, rejection_reason FROM public.talkx_templates WHERE id='$t'")"

before="$(val "SELECT updated_at FROM public.talkx_templates WHERE id='$t'")"
outsider_archive="$(as "$outsider" "SELECT public.archive_talkx_template('$t', true)")"
[[ "$outsider_archive" == *not_authorized* ]] || fail "terceiro arquivou: $outsider_archive"
as "$author" "SELECT public.archive_talkx_template('$t', true)" >/dev/null || fail 'arquivar falhou'
expect_eq 'arquivar grava archived_at e preserva updated_at' "t|$before" \
  "$(val "SELECT archived_at IS NOT NULL, updated_at FROM public.talkx_templates WHERE id='$t'")"
as "$author" "SELECT public.archive_talkx_template('$t', false)" >/dev/null || fail 'desarquivar falhou'
expect_eq 'desarquivar limpa archived_at' 't' \
  "$(val "SELECT archived_at IS NULL FROM public.talkx_templates WHERE id='$t'")"

# ── GREEN: o que continua barrado ────────────────────────────────────────────
for who in "$author" "$admin"; do
  for set in "status='approved'" "approved_by='$profile_author'" "approved_at=now()" \
    "rejection_reason='x'" "archived_at=now()" "content='x'"; do
    expect_error "UPDATE direto do cliente (${who: -2}) $set" "$guard_error" \
      as "$who" "UPDATE public.talkx_templates SET $set WHERE id='$t'"
  done
done
expect_error 'anon nao executa a RPC' 'permission denied' direct \
  "BEGIN; SET LOCAL ROLE anon; SELECT public.talkx_set_template_status('$t','review'); COMMIT"
expect_error 'dono da tabela nao muda conteudo sem snapshot' "$guard_error" direct \
  "UPDATE public.talkx_templates SET content='x' WHERE id='$t'"
expect_error 'estado junto com conteudo' "$guard_error" direct \
  "UPDATE public.talkx_templates SET status='approved', content='x' WHERE id='$t'"
expect_error 'estado junto com use_count' "$guard_error" direct \
  "UPDATE public.talkx_templates SET status='approved', use_count=use_count+1 WHERE id='$t'"

psql_exec >/dev/null <<SQL
CREATE ROLE outro_dono NOLOGIN BYPASSRLS;
GRANT USAGE ON SCHEMA public, auth TO outro_dono;
GRANT SELECT, UPDATE ON public.talkx_templates TO outro_dono;
GRANT SELECT ON public.talkx_template_versions TO outro_dono;
CREATE FUNCTION public.definer_alheio() RETURNS void LANGUAGE sql SECURITY DEFINER
  SET search_path = public, pg_temp AS \$\$ UPDATE public.talkx_templates SET status = 'approved' WHERE id = '$t' \$\$;
ALTER FUNCTION public.definer_alheio() OWNER TO outro_dono;
GRANT EXECUTE ON FUNCTION public.definer_alheio() TO authenticated;
SQL
expect_error 'SECURITY DEFINER de outro papel nao usa o ramo' "$guard_error" as "$author" 'SELECT public.definer_alheio()'
expect_eq 'nada mudou nas tentativas barradas' 'draft|Ola' \
  "$(val "SELECT status, content FROM public.talkx_templates WHERE id='$t'")"

# ── GREEN: concorrencia com o salvamento de conteudo ─────────────────────────
token="$(val "SELECT updated_at FROM public.talkx_templates WHERE id='$t'")"
as "$author" "SELECT * FROM public.update_talkx_template_with_snapshot('$t','$token','Modelo',NULL,'geral','Ola novo',NULL,NULL,'{}','draft','{}'); SELECT pg_sleep(2)" \
  >"$work_dir/save.log" &
save_pid=$!
sleep 0.7
set_status "$admin" approved >/dev/null || fail 'aprovacao concorrente falhou'
wait "$save_pid" || fail "salvamento concorrente falhou: $(cat "$work_dir/save.log")"
expect_eq 'aprovacao concorrente espera o salvamento e nao perde o texto' 'approved|Ola novo' \
  "$(val "SELECT status, content FROM public.talkx_templates WHERE id='$t'")"

# ── GREEN: excluir o perfil de quem aprovou ──────────────────────────────────
psql_exec -c "DELETE FROM public.profiles WHERE id='$profile_admin'" >/dev/null || fail 'SET NULL de approved_by barrado'
expect_eq 'ON DELETE SET NULL de approved_by passa' 't' \
  "$(val "SELECT approved_by IS NULL FROM public.talkx_templates WHERE id='$t'")"

printf '[OK] Talk X: aprovar, devolver, revisar e arquivar template validados em PostgreSQL descartavel.\n'
