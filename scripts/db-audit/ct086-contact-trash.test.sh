#!/usr/bin/env bash
# Contrato da LIXEIRA de contatos (CT-086): listar, restaurar e expurgar.
#
# Cobre as 4 funcoes entregues por supabase/migrations/20261213173000_ct086_lixeira_de_contatos.sql:
#   public.contact_trash_purge_after(timestamptz)  -> prazo unico de retencao (30 dias)
#   public.contacts_trash(text, integer, integer)  -> lista da lixeira com dias restantes
#   public.restore_contacts(uuid[])                -> volta o contato (deleted_at = NULL)
#   public.purge_contacts(uuid[])                  -> expurgo definitivo (admin/supervisor + 30 dias)
#
# Regras de negocio verificadas:
#   * quem podia excluir pode restaurar (mesmo predicado can_edit_contact), nem mais nem menos;
#   * a lista nunca vaza contato fora do alcance do agente;
#   * expurgo definitivo exige admin/supervisor e 30 dias completos de lixeira;
#   * expurgo apaga as linhas de copilot_* do contato antes de apagar o contato;
#   * expurgo com vinculo remanescente falha com foreign_key_violation (nao apaga pela metade);
#   * as 4 funcoes sao negadas para anon e para PUBLIC, liberadas para authenticated.
#
# A migration e aplicada a partir do proprio arquivo versionado, sobre um PostgreSQL
# descartavel, com as roles reais (authenticated/anon/service_role) e auth.uid() lendo
# o claim 'sub'. Os predicados auxiliares (can_edit_contact, get_visible_agent_ids,
# get_profile_id_for_user, is_admin_or_supervisor) sao stubs com o MESMO contrato que a
# migration chama — o alvo do teste e o CT-086, nao a aritmetica de permissao deles.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261213173000_ct086_lixeira_de_contatos.sql"
postgres_image="${CT086_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-ct086-contact-trash-$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-ct086-contact-trash-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() {
  printf '[FAIL] %s\n' "$1" >&2
  exit 1
}

pass() {
  printf '[PASS] %s\n' "$1"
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
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  pass "$label"
}

expect_ok() {
  local label="$1" sql="$2"
  psql_sql "$sql" >/dev/null || fail "$label: deveria ter sucesso"
  pass "$label"
}

expect_error() {
  local label="$1" expected_msg="$2" sql="$3" output rc
  if output="$(psql_sql "$sql" 2>&1)"; then
    fail "$label: deveria ter falhado, mas passou"
  else
    rc=$?
  fi
  [[ "$rc" -ne 0 ]] || fail "$label: codigo de saida deveria ser diferente de zero"
  case "$output" in
    *"$expected_msg"*) ;;
    *) fail "$label: mensagem '$expected_msg' ausente na saida: $(printf '%s' "$output" | tr '\n' ' ')" ;;
  esac
  pass "$label"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"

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
if (( ready_checks < 2 )); then
  printf 'FAIL: PostgreSQL de teste não iniciou (imagem %s)\n' "$postgres_image" >&2
  exit 1
fi

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"; cleanup' EXIT INT TERM

# ── Ambiente: roles reais, auth.uid(), tabelas e stubs dos predicados ────────────
cat > "$tmp_dir/pre.sql" <<'SQL'
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(coalesce(
       nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub',
       nullif(current_setting('request.jwt.claim.sub', true), '')
     ), '')::uuid $$;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE,
  full_name text,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE public.user_roles (
  user_id uuid NOT NULL,
  role text NOT NULL,
  PRIMARY KEY (user_id, role)
);

CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
     WHERE user_id = _user_id AND role IN ('admin', 'supervisor')
  )
$$;

CREATE FUNCTION public.get_visible_agent_ids(_user_id uuid)
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT NULL::uuid WHERE false $$;

CREATE FUNCTION public.get_profile_id_for_user(_user_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT id FROM public.profiles WHERE user_id = _user_id $$;

-- Assinatura de 5 parametros: a versao hoisted (20260929810000) que a migration chama.
CREATE FUNCTION public.can_edit_contact(
  p_assigned_to uuid,
  p_queue_id uuid,
  p_visible uuid[],
  p_profile uuid,
  p_admin boolean
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT coalesce(p_admin, false) OR p_assigned_to IS NOT DISTINCT FROM p_profile $$;

CREATE TABLE public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  phone text,
  company text,
  email text,
  queue_id uuid,
  assigned_to uuid,
  avatar_url text,
  notes text,
  lead_origin text,
  tags text[],
  deleted_at timestamptz,
  anonymized_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.copilot_sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid);
CREATE TABLE public.copilot_feedback (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid);
CREATE TABLE public.copilot_help_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid);
CREATE TABLE public.copilot_outcomes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid);
CREATE TABLE public.copilot_conversation_scores (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid);

-- Vinculo real de conversa: o expurgo NAO pode apagar contato com conversa pendente.
CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contacts(id)
);
SQL

cat > "$tmp_dir/seed.sql" <<'SQL'
DELETE FROM public.conversations;
DELETE FROM public.copilot_sessions;
DELETE FROM public.copilot_feedback;
DELETE FROM public.copilot_help_requests;
DELETE FROM public.copilot_outcomes;
DELETE FROM public.copilot_conversation_scores;
DELETE FROM public.contacts;
DELETE FROM public.user_roles;
DELETE FROM public.profiles;

INSERT INTO public.profiles (id, user_id, full_name) VALUES
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Admin'),
  ('a0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'Supervisor'),
  ('a0000000-0000-0000-0000-000000000003', '33333333-3333-3333-3333-333333333333', 'Agente');

INSERT INTO public.user_roles (user_id, role) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin'),
  ('22222222-2222-2222-2222-222222222222', 'supervisor'),
  ('33333333-3333-3333-3333-333333333333', 'agent');

INSERT INTO public.contacts (id, name, phone, company, assigned_to, deleted_at) VALUES
  ('d0000000-0000-0000-0000-000000000001', 'AGENT_OWN', '5511900000001', 'Alpha',   'a0000000-0000-0000-0000-000000000003', now() - interval '1 day'),
  ('d0000000-0000-0000-0000-000000000002', 'OTHER_OWN', '5511900000002', 'Beta',    'a0000000-0000-0000-0000-000000000002', now() - interval '2 days'),
  ('d0000000-0000-0000-0000-000000000003', 'OLD_31D',   '5511900000003', 'Gamma',   'a0000000-0000-0000-0000-000000000003', now() - interval '31 days'),
  ('d0000000-0000-0000-0000-000000000004', 'ACTIVE',    '5511900000004', 'Delta',   'a0000000-0000-0000-0000-000000000003', NULL),
  ('d0000000-0000-0000-0000-000000000005', 'FK_BLOCK',  '5511900000005', 'Epsilon', 'a0000000-0000-0000-0000-000000000003', now() - interval '31 days');

INSERT INTO public.copilot_sessions (contact_id) VALUES
  ('d0000000-0000-0000-0000-000000000003'), ('d0000000-0000-0000-0000-000000000005');
INSERT INTO public.copilot_feedback (contact_id) VALUES
  ('d0000000-0000-0000-0000-000000000003'), ('d0000000-0000-0000-0000-000000000005');
INSERT INTO public.copilot_help_requests (contact_id) VALUES
  ('d0000000-0000-0000-0000-000000000003'), ('d0000000-0000-0000-0000-000000000005');
INSERT INTO public.copilot_outcomes (contact_id) VALUES
  ('d0000000-0000-0000-0000-000000000003'), ('d0000000-0000-0000-0000-000000000005');
INSERT INTO public.copilot_conversation_scores (contact_id) VALUES
  ('d0000000-0000-0000-0000-000000000003'), ('d0000000-0000-0000-0000-000000000005');

INSERT INTO public.conversations (contact_id) VALUES ('d0000000-0000-0000-0000-000000000005');
SQL

psql_file "$tmp_dir/pre.sql"
psql_file "$tmp_dir/seed.sql"

ADMIN_CLAIMS='{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}'
SUPERVISOR_CLAIMS='{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}'
AGENT_CLAIMS='{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}'
NO_CLAIMS='{"role":"authenticated"}'

admin()      { printf "SET ROLE authenticated; SELECT set_config('request.jwt.claims', '%s', false); %s" "$ADMIN_CLAIMS" "$1"; }
supervisor() { printf "SET ROLE authenticated; SELECT set_config('request.jwt.claims', '%s', false); %s" "$SUPERVISOR_CLAIMS" "$1"; }
agent()      { printf "SET ROLE authenticated; SELECT set_config('request.jwt.claims', '%s', false); %s" "$AGENT_CLAIMS" "$1"; }
anonimo()    { printf "SET ROLE authenticated; SELECT set_config('request.jwt.claims', '%s', false); %s" "$NO_CLAIMS" "$1"; }

C_OWN='d0000000-0000-0000-0000-000000000001'
C_OTHER='d0000000-0000-0000-0000-000000000002'
C_OLD='d0000000-0000-0000-0000-000000000003'
C_ACTIVE='d0000000-0000-0000-0000-000000000004'
C_FK='d0000000-0000-0000-0000-000000000005'

SIG_PURGE_AFTER='public.contact_trash_purge_after(timestamptz)'
SIG_LIST='public.contacts_trash(text,integer,integer)'
SIG_RESTORE='public.restore_contacts(uuid[])'
SIG_PURGE='public.purge_contacts(uuid[])'

echo '── RED: as 4 funcoes do CT-086 nao existem antes da migration ──────────────────'

expect_value 'R1 contact_trash_purge_after ausente antes da migration' 'true' \
  "SELECT (to_regprocedure('$SIG_PURGE_AFTER') IS NULL)::text"
expect_value 'R2 contacts_trash ausente antes da migration' 'true' \
  "SELECT (to_regprocedure('$SIG_LIST') IS NULL)::text"
expect_value 'R3 restore_contacts ausente antes da migration' 'true' \
  "SELECT (to_regprocedure('$SIG_RESTORE') IS NULL)::text"
expect_value 'R4 purge_contacts ausente antes da migration' 'true' \
  "SELECT (to_regprocedure('$SIG_PURGE') IS NULL)::text"

echo
echo '── Aplicando a migration ──────────────────────────────────────────────────────'
psql_file "$migration"
psql_file "$tmp_dir/seed.sql"

echo
echo '── BLOCO A: assinatura, volatilidade e prazo de retencao ──────────────────────'

expect_value 'A1 as 4 funcoes existem depois da migration' '4' \
  "SELECT count(*) FROM unnest(ARRAY['$SIG_PURGE_AFTER','$SIG_LIST','$SIG_RESTORE','$SIG_PURGE']) s WHERE to_regprocedure(s) IS NOT NULL"
expect_value 'A2 contact_trash_purge_after e IMMUTABLE e nao SECURITY DEFINER' 'i|false' \
  "SELECT p.provolatile::text || '|' || p.prosecdef::text FROM pg_proc p WHERE p.oid = '$SIG_PURGE_AFTER'::regprocedure"
expect_value 'A3 contacts_trash e STABLE SECURITY DEFINER' 's|true' \
  "SELECT p.provolatile::text || '|' || p.prosecdef::text FROM pg_proc p WHERE p.oid = '$SIG_LIST'::regprocedure"
expect_value 'A4 restore_contacts e VOLATILE SECURITY DEFINER' 'v|true' \
  "SELECT p.provolatile::text || '|' || p.prosecdef::text FROM pg_proc p WHERE p.oid = '$SIG_RESTORE'::regprocedure"
expect_value 'A5 purge_contacts e VOLATILE SECURITY DEFINER' 'v|true' \
  "SELECT p.provolatile::text || '|' || p.prosecdef::text FROM pg_proc p WHERE p.oid = '$SIG_PURGE'::regprocedure"
expect_value 'A6 retencao e exatamente 30 dias' 'true' \
  "SELECT (public.contact_trash_purge_after('2026-01-01 00:00:00+00'::timestamptz) = '2026-01-31 00:00:00+00'::timestamptz)::text"
expect_value 'A7 purge_after devolvido pela lista fica no futuro (dono recem-excluido)' 'true' \
  "$(admin "SELECT (t.purge_after > now())::text FROM public.contacts_trash(NULL, 200, 0) t WHERE t.id = '$C_OWN';")"

echo
echo '── BLOCO B: a lista nao vaza contato fora do alcance ─────────────────────────'

expect_value 'B1 agente ve 3 contatos na lixeira (todos atribuidos a ele)' '3' \
  "$(agent 'SELECT count(*) FROM public.contacts_trash(NULL, 200, 0);')"
expect_value 'B2 agente NAO ve o contato de outro dono' '0' \
  "$(agent "SELECT count(*) FROM public.contacts_trash(NULL, 200, 0) WHERE id = '$C_OTHER';")"
expect_value 'B3 admin ve os 4 contatos na lixeira' '4' \
  "$(admin 'SELECT count(*) FROM public.contacts_trash(NULL, 200, 0);')"
expect_value 'B4 contato ativo (deleted_at NULL) nunca aparece' '0' \
  "$(admin "SELECT count(*) FROM public.contacts_trash(NULL, 200, 0) WHERE id = '$C_ACTIVE';")"
expect_value 'B5 days_left de contato com 1 dia de lixeira e 29' '29' \
  "$(admin "SELECT days_left FROM public.contacts_trash(NULL, 200, 0) WHERE id = '$C_OWN';")"
expect_value 'B6 days_left de contato vencido (31 dias) e 0' '0' \
  "$(admin "SELECT days_left FROM public.contacts_trash(NULL, 200, 0) WHERE id = '$C_OLD';")"

echo
echo '── BLOCO C: busca por nome, telefone e empresa ───────────────────────────────'

expect_value 'C1 busca por nome encontra 1' '1' \
  "$(admin "SELECT count(*) FROM public.contacts_trash('AGENT_OWN', 200, 0);")"
expect_value 'C2 busca por empresa encontra 1' '1' \
  "$(admin "SELECT count(*) FROM public.contacts_trash('Gamma', 200, 0);")"
expect_value 'C3 busca por telefone encontra 1' '1' \
  "$(admin "SELECT count(*) FROM public.contacts_trash('5511900000002', 200, 0);")"
expect_value 'C4 busca sem correspondencia devolve 0' '0' \
  "$(admin "SELECT count(*) FROM public.contacts_trash('zzz-nao-existe', 200, 0);")"

echo
echo '── BLOCO D: teto de pagina e offset ──────────────────────────────────────────'

psql_sql "INSERT INTO public.contacts (name, phone, company, assigned_to, deleted_at)
          SELECT 'BULK_' || g, '55119000' || lpad(g::text, 5, '0'), 'Bulk',
                 'a0000000-0000-0000-0000-000000000001', now() - interval '1 day'
            FROM generate_series(1, 600) g;" >/dev/null
expect_value 'D0 carga de 600 contatos extras (604 na lixeira, conta direta)' '604' \
  "SELECT count(*) FROM public.contacts WHERE deleted_at IS NOT NULL"
expect_value 'D1 p_limit acima de 500 e truncado em 500' '500' \
  "$(admin 'SELECT count(*) FROM public.contacts_trash(NULL, 9999, 0);')"
expect_value 'D2 p_limit 0 sobe para o piso de 1' '1' \
  "$(admin 'SELECT count(*) FROM public.contacts_trash(NULL, 0, 0);')"
expect_value 'D3 p_limit NULL usa o default 200 e offset negativo sobe para 0' '200' \
  "$(admin 'SELECT count(*) FROM public.contacts_trash(NULL, NULL, -5);')"
expect_value 'D4 offset 600 devolve o resto (4)' '4' \
  "$(admin 'SELECT count(*) FROM public.contacts_trash(NULL, NULL, 600);')"

psql_file "$tmp_dir/seed.sql"

echo
echo '── BLOCO E: restaurar ────────────────────────────────────────────────────────'

expect_value 'E1 agente restaura o proprio contato (1)' '1' \
  "$(agent "SELECT public.restore_contacts(ARRAY['$C_OWN']::uuid[]);")"
expect_value 'E2 contato restaurado sai da lixeira (deleted_at NULL)' 'true' \
  "SELECT (deleted_at IS NULL)::text FROM public.contacts WHERE id = '$C_OWN'"
expect_error 'E3 agente NAO restaura contato de outro dono' \
  'Nenhum contato restaurado: sem permissao ou o contato nao esta na lixeira.' \
  "$(agent "SELECT public.restore_contacts(ARRAY['$C_OTHER']::uuid[]);")"
expect_value 'E4 p_ids NULL devolve 0 (sem erro)' '0' \
  "$(admin 'SELECT public.restore_contacts(NULL::uuid[]);')"
expect_error 'E5 restaurar contato que nao esta na lixeira falha' \
  'Nenhum contato restaurado: sem permissao ou o contato nao esta na lixeira.' \
  "$(admin "SELECT public.restore_contacts(ARRAY['$C_ACTIVE']::uuid[]);")"
expect_value 'E6 admin restaura contato de qualquer dono (1)' '1' \
  "$(admin "SELECT public.restore_contacts(ARRAY['$C_OTHER']::uuid[]);")"

psql_file "$tmp_dir/seed.sql"

echo
echo '── BLOCO F: expurgo definitivo ───────────────────────────────────────────────'

expect_error 'F1 agente NAO expurga (exige admin/supervisor)' \
  'Expurgo definitivo exige admin ou supervisor.' \
  "$(agent "SELECT public.purge_contacts(ARRAY['$C_OWN']::uuid[]);")"
expect_error 'F2 supervisor TAMBEM nao expurga? (is_admin_or_supervisor permite: ver F3)' \
  'Nenhum contato elegivel: o expurgo definitivo so libera depois de 30 dias na lixeira.' \
  "$(supervisor "SELECT public.purge_contacts(ARRAY['$C_OWN']::uuid[]);")"
expect_value 'F3 p_ids NULL devolve 0 para admin' '0' \
  "$(admin 'SELECT public.purge_contacts(NULL::uuid[]);')"
expect_value 'F4 admin expurga contato com 31 dias de lixeira (1)' '1' \
  "$(admin "SELECT public.purge_contacts(ARRAY['$C_OLD']::uuid[]);")"
expect_value 'F5 contato expurgado sumiu da tabela' '0' \
  "SELECT count(*) FROM public.contacts WHERE id = '$C_OLD'"
expect_value 'F6 as 5 linhas de copilot_* do contato expurgado sumiram (sobram so as 5 do contato com FK)' '5' \
  "SELECT (SELECT count(*) FROM public.copilot_sessions WHERE contact_id = '$C_OLD')
        + (SELECT count(*) FROM public.copilot_feedback WHERE contact_id = '$C_OLD')
        + (SELECT count(*) FROM public.copilot_help_requests WHERE contact_id = '$C_OLD')
        + (SELECT count(*) FROM public.copilot_outcomes WHERE contact_id = '$C_OLD')
        + (SELECT count(*) FROM public.copilot_conversation_scores WHERE contact_id = '$C_OLD')
        + (SELECT count(*) FROM public.copilot_sessions WHERE contact_id = '$C_FK')
        + (SELECT count(*) FROM public.copilot_feedback WHERE contact_id = '$C_FK')
        + (SELECT count(*) FROM public.copilot_help_requests WHERE contact_id = '$C_FK')
        + (SELECT count(*) FROM public.copilot_outcomes WHERE contact_id = '$C_FK')
        + (SELECT count(*) FROM public.copilot_conversation_scores WHERE contact_id = '$C_FK')"
expect_value 'F7 expurgo nao deixou conversa orfa' '0' \
  "SELECT count(*) FROM public.conversations cv WHERE NOT EXISTS (SELECT 1 FROM public.contacts c WHERE c.id = cv.contact_id)"
expect_error 'F8 expurgo com conversa vinculada e bloqueado (nao apaga pela metade)' \
  'Expurgo bloqueado: o contato ainda tem vinculos (conversas/mensagens) que precisam de tratamento antes.' \
  "$(admin "SELECT public.purge_contacts(ARRAY['$C_FK']::uuid[]);")"
expect_value 'F9 contato bloqueado por FK continua intacto' '1' \
  "SELECT count(*) FROM public.contacts WHERE id = '$C_FK'"

psql_file "$tmp_dir/seed.sql"

echo
echo '── BLOCO G: sem sessao autenticada ───────────────────────────────────────────'

expect_error 'G1 listar sem sessao autenticada falha' 'Sem sessao autenticada.' \
  "$(anonimo 'SELECT count(*) FROM public.contacts_trash(NULL, 200, 0);')"
expect_error 'G2 restaurar sem sessao autenticada falha' 'Sem sessao autenticada.' \
  "$(anonimo "SELECT public.restore_contacts(ARRAY['$C_OWN']::uuid[]);")"
expect_error 'G3 expurgar sem sessao autenticada falha' 'Sem sessao autenticada.' \
  "$(anonimo "SELECT public.purge_contacts(ARRAY['$C_OWN']::uuid[]);")"

echo
echo '── BLOCO H: privilegios ──────────────────────────────────────────────────────'

expect_value 'H1 anon nao executa contacts_trash' 'false' \
  "SELECT has_function_privilege('anon', '$SIG_LIST', 'EXECUTE')::text"
expect_value 'H2 authenticated executa contacts_trash' 'true' \
  "SELECT has_function_privilege('authenticated', '$SIG_LIST', 'EXECUTE')::text"
expect_value 'H3 anon nao executa purge_contacts' 'false' \
  "SELECT has_function_privilege('anon', '$SIG_PURGE', 'EXECUTE')::text"
expect_value 'H4 authenticated executa as 4 funcoes' '4' \
  "SELECT count(*) FROM unnest(ARRAY['$SIG_PURGE_AFTER','$SIG_LIST','$SIG_RESTORE','$SIG_PURGE']) s WHERE has_function_privilege('authenticated', s, 'EXECUTE')"
expect_value 'H5 nenhuma das 4 abre EXECUTE para PUBLIC' '0' \
  "SELECT count(*) FROM unnest(ARRAY['$SIG_PURGE_AFTER','$SIG_LIST','$SIG_RESTORE','$SIG_PURGE']) s
     JOIN pg_proc p ON p.oid = s::regprocedure
    WHERE EXISTS (SELECT 1 FROM unnest(p.proacl) a WHERE a::text LIKE '=X%')"

printf '\n[OK] lixeira de contatos (CT-086) verificada\n'