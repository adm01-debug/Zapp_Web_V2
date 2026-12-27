#!/usr/bin/env bash
# PLPG-01 — Talk X: salvar edicao de modelo (com e sem nota) e excluir modelo com
# historico falhavam com 42883 porque guard_talkx_template_version_immutable() ficou
# apontando para a assinatura de 11 parametros da RPC canonica.
#
# Harness descartavel (PostgreSQL 17). Edita pela ASSINATURA ATUAL: a lista de
# migrations NAO e fixa — entram todas as que definem uma das quatro funcoes; de migration de lote
# (com partes marcadas) entra so a parte que interessa aqui. Uma
# migration futura que mude a assinatura sem atualizar o gatilho derruba este teste
# (se ela exigir objeto novo, acrescente-o em setup_fixture).
#   RED    — sem a correcao: os tres caminhos falham com 42883.
#   GREEN  — com todas: passam; save_talkx_template recusa quem nao e dono nem
#            admin/supervisor; o historico continua fechado a quem nao e a RPC.
#   DENTES — tirar a checagem de dono derruba a prova GREEN.
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
fix_version='20261227100000'
postgres_image="${TALKX_VERSION_GUARD_POSTGRES_IMAGE:-postgres:17-alpine}"
db_name='postgres'

fail() { printf '[FALHA] %s\n' "$1" >&2; exit 1; }
ok() { printf '[OK] %s\n' "$1"; }

cid=''
containers=()
mutant=''
parte_dir="$(mktemp -d)"
cleanup() {
  local c
  for c in "${containers[@]:-}"; do
    if [[ "$c" =~ ^talkx-vguard-[0-9]+$ ]]; then docker rm -f -v "$c" >/dev/null 2>&1 || true; fi
  done
  [[ -z "$mutant" ]] || rm -f -- "$mutant"
  rm -rf -- "$parte_dir"
}
trap cleanup EXIT INT TERM

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao acessivel'

mapfile -t migrations < <(grep -lE \
  '^CREATE (OR REPLACE )?FUNCTION public\.(update_talkx_template_with_snapshot|save_talkx_template|delete_talkx_template|guard_talkx_template_version_immutable)\b' \
  "$repo_root"/supabase/migrations/*.sql | sort)
(( ${#migrations[@]} >= 5 )) || fail "descoberta de migrations incompleta (${#migrations[@]})"
fix_file="$(printf '%s\n' "${migrations[@]}" | grep "/${fix_version}_" || true)"
[[ -n "$fix_file" ]] || fail "migration da correcao $fix_version nao encontrada"
# O arquivar do delete_talkx_template depende do gatilho da parte MODELO_STATUS.
lote_file="$fix_file"
for parte in MODELO_STATUS MODELO_HISTORICO; do
  bash "$repo_root/scripts/db-audit/parte-da-migration.sh" "$lote_file" "$parte"
done > "$parte_dir/${fix_version}_partes_modelo_talkx.sql"
fix_file="$parte_dir/${fix_version}_partes_modelo_talkx.sql"
for i in "${!migrations[@]}"; do
  [[ "${migrations[$i]}" == "$lote_file" ]] && migrations[i]="$fix_file"
done

sup_user='20000000-0000-0000-0000-00000000000a'
owner_user='20000000-0000-0000-0000-00000000000b'
other_user='20000000-0000-0000-0000-00000000000c'
owner_profile='10000000-0000-0000-0000-00000000000b'
t_global='30000000-0000-0000-0000-000000000001'
t_owner='30000000-0000-0000-0000-000000000002'

psql_test()  { docker exec -i "$cid" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$db_name" "$@"; }
psql_value() { psql_test -At -c "$1"; }

new_container() {
  local name="talkx-vguard-$RANDOM$RANDOM" ready=false
  docker run --rm -d --name "$name" -e POSTGRES_PASSWORD=talkx_version_guard_test_only "$postgres_image" >/dev/null
  containers+=("$name")
  cid="$name"
  for _ in $(seq 1 90); do
    if [[ "$(docker logs "$name" 2>&1 | grep -c 'database system is ready to accept connections' || true)" -ge 2 ]] \
       && docker exec "$name" psql -X -U postgres -d "$db_name" -Atqc 'SELECT 1' >/dev/null 2>&1; then
      ready=true; break
    fi
    sleep 1
  done
  [[ "$ready" == true ]] || fail "PostgreSQL descartavel nao ficou pronto ($name)"
}

setup_fixture() {
  psql_test >/dev/null <<SQL
SET client_min_messages TO warning;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS \$\$
  SELECT nullif(current_setting('request.jwt.claim.role', true), '') \$\$;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.role() TO PUBLIC;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY, user_id uuid NOT NULL UNIQUE, role text NOT NULL,
  is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.talkx_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, description text,
  category text NOT NULL DEFAULT 'geral', content text NOT NULL, media_url text, media_type text,
  tags text[] NOT NULL DEFAULT '{}', status text NOT NULL DEFAULT 'approved',
  use_count integer NOT NULL DEFAULT 0, interactive jsonb,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.talkx_template_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.talkx_templates(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (label IN ('A','B','C')), content text NOT NULL, media_url text,
  media_type text, weight integer NOT NULL DEFAULT 50, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (template_id, label));
CREATE TABLE public.talkx_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid REFERENCES public.talkx_templates(id) ON DELETE SET NULL);
CREATE FUNCTION public.get_profile_id_for_user(p_user_id uuid) RETURNS uuid
LANGUAGE sql SECURITY DEFINER STABLE SET search_path=public,pg_temp AS \$\$
  SELECT id FROM public.profiles WHERE user_id=p_user_id AND is_active LIMIT 1 \$\$;
CREATE FUNCTION public.is_admin_or_supervisor(p_user_id uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE SET search_path=public,pg_temp AS \$\$
  SELECT EXISTS(SELECT 1 FROM public.profiles
    WHERE user_id=p_user_id AND is_active AND role IN ('admin','supervisor')) \$\$;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.talkx_templates TO authenticated, service_role;
GRANT SELECT ON public.profiles TO authenticated, service_role;

INSERT INTO public.profiles(id,user_id,role) VALUES
  ('10000000-0000-0000-0000-00000000000a','$sup_user','supervisor'),
  ('$owner_profile','$owner_user','agent'),
  ('10000000-0000-0000-0000-00000000000c','$other_user','agent');
INSERT INTO public.talkx_templates(id,name,content,created_by) VALUES
  ('$t_global','Global','conteudo global',NULL),
  ('$t_owner','Do dono','conteudo do dono','$owner_profile');
SQL
}

# Aplica as migrations descobertas; com "antes", so as anteriores a correcao. O backfill da
# 20261001381230 cria a versao de cada modelo da fixture (historico preexistente, como na producao).
apply_migrations() {
  local mode="$1" fix="${2:-$fix_file}" file base
  for file in "${migrations[@]}"; do
    base="$(basename "$file")"
    if [[ "$mode" == antes ]] && ! [[ "${base%%_*}" < "$fix_version" ]]; then continue; fi
    [[ "$file" == "$fix_file" ]] && file="$fix"
    psql_test < "$file" >/dev/null 2>&1 || fail "migration $base nao aplicou"
  done
  [[ "$(psql_value 'SELECT count(*) FROM public.talkx_templates WHERE current_version_id IS NOT NULL')" == 2 ]] \
    || fail 'fixture sem historico: a prova seria vazia'
}

# Executa um comando como o papel real 'authenticated' e devolve saida ou erro (com SQLSTATE).
as_user() {
  local user="$1" sql="$2"
  docker exec -i "$cid" psql -X -qAt -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -U postgres -d "$db_name" 2>&1 <<SQL || true
BEGIN;
SET LOCAL request.jwt.claim.role = 'authenticated';
SET LOCAL request.jwt.claim.sub = '$user';
SET LOCAL ROLE authenticated;
$sql
COMMIT;
SQL
}

stamp()   { psql_value "SELECT updated_at FROM public.talkx_templates WHERE id='$1'"; }
content() { psql_value "SELECT content FROM public.talkx_templates WHERE id='$1'"; }

save_with_note() {
  as_user "$1" "SELECT 'salvo:' || public.save_talkx_template('$2', '$(stamp "$2")', 'Nome', '$3',
    'geral', 'approved', NULL, NULL, '{}', '{}', 'minha nota');"
}
update_without_note() {
  as_user "$1" "SELECT 'salvo:' || version_number FROM public.update_talkx_template_with_snapshot(
    '$2', '$(stamp "$2")', 'Nome', NULL, 'geral', '$3', NULL, NULL, '{}', 'approved', '{}');"
}
delete_template() { as_user "$1" "SELECT public.delete_talkx_template('$2');"; }

assert_green() {
  local out
  out="$(save_with_note "$owner_user" "$t_owner" 'editado com nota')"
  [[ "$out" == salvo:* ]] || fail "dono nao salvou com nota: $out"
  [[ "$(content "$t_owner")" == 'editado com nota' ]] || fail 'conteudo com nota nao gravou'
  [[ "$(psql_value "SELECT count(*) FROM public.talkx_template_versions WHERE template_id='$t_owner' AND note='minha nota' AND content='conteudo do dono'")" == 1 ]] \
    || fail 'snapshot do estado anterior com a nota nao foi gravado'
  out="$(update_without_note "$owner_user" "$t_owner" 'editado sem nota')"
  [[ "$out" == salvo:* ]] || fail "dono nao salvou sem nota: $out"
  [[ "$(content "$t_owner")" == 'editado sem nota' ]] || fail 'conteudo sem nota nao gravou'
  ok 'GREEN: dono salva com nota e sem nota'

  local alvo
  for alvo in "$t_owner" "$t_global"; do
    local antes versoes
    antes="$(content "$alvo")"
    versoes="$(psql_value "SELECT count(*) FROM public.talkx_template_versions WHERE template_id='$alvo'")"
    out="$(save_with_note "$other_user" "$alvo" 'invadido')"
    [[ "$out" == *42501*talkx_template_not_authorized* ]] || fail "quem nao e dono salvou com nota em $alvo: $out"
    [[ "$(content "$alvo")" == "$antes" ]] || fail "conteudo de $alvo mudou apesar da recusa"
    [[ "$(psql_value "SELECT count(*) FROM public.talkx_template_versions WHERE template_id='$alvo'")" == "$versoes" ]] \
      || fail "historico de $alvo cresceu apesar da recusa"
  done
  out="$(save_with_note "$sup_user" "$t_global" 'editado pelo supervisor')"
  [[ "$out" == salvo:* ]] || fail "supervisor nao salvou modelo global: $out"
  ok 'GREEN: nao-dono e recusado com 42501; supervisor salva modelo global'

  out="$(as_user "$owner_user" "INSERT INTO public.talkx_template_versions(template_id,version_number,name,content,category,status) VALUES ('$t_owner',99,'x','x','geral','approved');")"
  [[ "$out" == *42501* ]] || fail "authenticated escreveu direto no historico: $out"
  out="$(psql_test 2>&1 <<SQL || true
BEGIN;
CREATE ROLE intruso NOLOGIN BYPASSRLS;
GRANT USAGE ON SCHEMA public TO intruso;
GRANT SELECT, UPDATE ON public.talkx_template_versions TO intruso;
SET LOCAL ROLE intruso;
UPDATE public.talkx_template_versions SET content='x' WHERE template_id='$t_owner';
ROLLBACK;
SQL
)"
  [[ "$out" == *talkx_template_history_requires_authorized_rpc* ]] \
    || fail "o gatilho deixou um papel que nao e a RPC alterar o historico: $out"
  [[ "$(psql_value "SELECT has_function_privilege('anon','public.save_talkx_template(uuid,timestamptz,text,text,text,text,text,text,text[],text[],text,jsonb)','execute')")" == f ]] \
    || fail 'anon ganhou EXECUTE em save_talkx_template'
  ok 'GREEN: historico segue fechado a quem nao e a RPC; anon sem EXECUTE'

  local historico
  historico="$(psql_value "SELECT count(*) FROM public.talkx_template_versions WHERE template_id='$t_owner'")"
  out="$(delete_template "$owner_user" "$t_owner")"
  [[ "$out" == *'"ok": true'* ]] || fail "dono nao excluiu modelo com historico: $out"
  [[ "$(psql_value "SELECT count(*) FROM public.talkx_templates WHERE id='$t_owner' AND archived_at IS NOT NULL")" == 1 ]] \
    || fail 'excluir apagou o modelo em vez de arquivar'
  [[ "$(psql_value "SELECT count(*) FROM public.talkx_template_versions WHERE template_id='$t_owner'")" == "$historico" && "$historico" -ge 2 ]] \
    || fail 'historico do modelo arquivado nao ficou inteiro'
  out="$(as_user "$owner_user" "SELECT public.archive_talkx_template('$t_owner', false);")"
  [[ "$out" == *'"ok": true'* ]] || fail "dono nao restaurou o modelo arquivado: $out"
  [[ "$(psql_value "SELECT count(*) FROM public.talkx_templates WHERE id='$t_owner' AND archived_at IS NULL")" == 1 ]] \
    || fail 'modelo nao voltou de Arquivados'
  ok 'GREEN: excluir modelo com historico arquiva, guarda o historico e tem volta'
}

printf '== PLPG-01: %s migrations descobertas (%s) ==\n' "${#migrations[@]}" "$postgres_image"

new_container; setup_fixture; apply_migrations antes
for out in "$(save_with_note "$owner_user" "$t_owner" x)" \
           "$(update_without_note "$owner_user" "$t_owner" x)" \
           "$(delete_template "$owner_user" "$t_owner")"; do
  [[ "$out" == *42883*'update_talkx_template_with_snapshot'*'does not exist'* ]] \
    || fail "RED: esperava 42883 da assinatura antiga, veio: $out"
done
ok 'RED: sem a correcao, salvar (com e sem nota) e excluir falham com 42883'

new_container; setup_fixture; apply_migrations todas
assert_green

mutant="$(mktemp)"
sed '/^CREATE OR REPLACE FUNCTION public.save_talkx_template/,/^\$function\$;/ s/false) IS NOT TRUE THEN$/false) IS NOT TRUE AND false THEN/' \
  "$fix_file" > "$mutant"
cmp -s "$fix_file" "$mutant" && fail 'DENTES: a mutacao nao alterou a migration'
new_container; setup_fixture; apply_migrations todas "$mutant"
if out="$(assert_green 2>&1)"; then fail 'DENTES: sem a checagem de dono a prova passou'; fi
[[ "$out" == *'quem nao e dono salvou com nota'* ]] || fail "DENTES: caiu por outro motivo: $out"
ok 'DENTES: sem a checagem de dono, a prova cai'
