#!/usr/bin/env bash
# IA-108b — contrato das RPCs de posse/devolução da conversa em PostgreSQL
# descartável. Prova os dois defeitos lidos no banco oficial em 06/12/2026 e a
# correção da migration 20261204150000_ia108b_posse_devolucao_concorrencia.sql:
#
#   ANTES  — reproduz as duas funções COMO ESTÃO em produção (pg_get_functiondef):
#            A1: release_conversation_ownership libera a posse de contato que o
#                usuário não pode ver (nenhuma checagem de auth.uid()).
#            A2: return_conversation_to_queue responde ok=true mesmo quando o
#                UPDATE condicional não gravou nada (PERFORM antes do guard
#                sobrescreve FOUND).
#   DEPOIS — aplica o ARQUIVO REAL da migration e prova: release exige usuário
#            autenticado (42501) e contato visível (42501), funciona para o
#            membro ativo da fila, a devolução normal libera a posse e audita, e
#            a devolução que não grava levanta concurrent_update SEM liberar a posse.
#   MUT A  — copia da migration com o PERFORM de volta para antes do guard:
#            o contrato FALHA (o guard volta a ser código morto).
#   MUT B  — copia da migration sem a checagem is_contact_visible_to_user:
#            o contrato FALHA (o furo volta).
#
# O "UPDATE que não grava" é forçado por um trigger BEFORE UPDATE que devolve
# NULL: a linha é pulada e ROW_COUNT fica 0, o mesmo estado que a corrida real
# entre dois atendentes produz, sem sleep nem sessão paralela (anti-flake).
#
# Uso: bash scripts/db-audit/ia108b-posse-devolucao.test.sh
#      IA108B_TEST_POSTGRES_IMAGE=postgres:17-alpine  (default)

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261204150000_ia108b_posse_devolucao_concorrencia.sql"
postgres_image="${IA108B_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-ia108b-$RANDOM-$$"
test_password="ia108b_test_only"
tmp_dir="${TMPDIR:-$repo_root/.tmp}/zapp-ia108b.$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-ia108b-[0-9]+-[0-9]+$ ]]; then
    docker rm -f "$container_name" >/dev/null 2>&1 || true
  fi
  case "$tmp_dir" in
    */zapp-ia108b.*) rm -rf "$tmp_dir" ;;
  esac
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
psql_test() { docker exec -i "$container_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }

[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"
mkdir -p "$tmp_dir"
command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
docker run --rm -d --name "$container_name" \
  -e POSTGRES_PASSWORD="$test_password" "$postgres_image" >/dev/null

ready=false
for _ in $(seq 1 90); do
  ready_markers="$(docker logs "$container_name" 2>&1 \
    | grep -c 'database system is ready to accept connections' || true)"
  if [[ "$ready_markers" -ge 2 ]] \
    && docker exec "$container_name" psql -X -U postgres -d postgres -Atqc 'SELECT 1' \
      >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done
[[ "$ready" = true ]] || fail "PostgreSQL descartavel ($postgres_image) nao ficou pronto"

# --- bootstrap minimo: so o que as duas RPCs leem -------------------------------
psql_test >/dev/null <<'SQL'
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END
$roles$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  role text NOT NULL DEFAULT 'agent'
);
CREATE TABLE public.contacts (
  id uuid PRIMARY KEY,
  assigned_to uuid,
  queue_id uuid,
  conversation_status text NOT NULL DEFAULT 'open',
  conversation_status_changed_at timestamptz,
  whatsapp_connection_id uuid
);
CREATE TABLE public.queue_members (
  queue_id uuid NOT NULL,
  profile_id uuid NOT NULL,
  is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE public.conversation_ownership (
  contact_id uuid NOT NULL,
  whatsapp_connection_id uuid NOT NULL,
  owner_kind text NOT NULL,
  owner_user_id uuid,
  held_until timestamptz,
  updated_at timestamptz DEFAULT now(),
  PRIMARY KEY (contact_id, whatsapp_connection_id)
);
CREATE TABLE public.audit_logs (
  id bigserial PRIMARY KEY,
  user_id uuid,
  action text,
  entity_type text,
  entity_id uuid,
  details jsonb
);

CREATE OR REPLACE FUNCTION public.get_profile_id_for_user(_user_id uuid) RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT id FROM public.profiles WHERE user_id = _user_id $$;
CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT coalesce((SELECT role IN ('admin','supervisor') FROM public.profiles WHERE user_id = _user_id), false)
$$;
CREATE OR REPLACE FUNCTION public.get_visible_agent_ids(_user_id uuid) RETURNS SETOF uuid
LANGUAGE sql STABLE AS $$ SELECT id FROM public.profiles WHERE user_id = _user_id $$;

-- copia fiel da is_contact_visible_to_user do banco oficial
CREATE OR REPLACE FUNCTION public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT _user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.contacts AS contact
      WHERE contact.id = _contact_id
        AND (
          public.is_admin_or_supervisor(_user_id)
          OR contact.assigned_to IN (SELECT public.get_visible_agent_ids(_user_id))
          OR EXISTS (
            SELECT 1 FROM public.queue_members AS member
            WHERE member.queue_id = contact.queue_id
              AND member.profile_id = public.get_profile_id_for_user(_user_id)
              AND member.is_active = true
          )
        )
    );
$$;

-- trigger de teste: faz o UPDATE em contacts casar 0 linhas sob demanda
CREATE OR REPLACE FUNCTION public.test_trava_update() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$;

INSERT INTO public.profiles(id, user_id, role) VALUES
  ('a0000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001'::uuid,'agent'),
  ('a0000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002'::uuid,'agent');
INSERT INTO public.contacts(id, assigned_to, queue_id, conversation_status, whatsapp_connection_id)
VALUES ('c0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001',
        'f0000000-0000-0000-0000-000000000001','open','b0000000-0000-0000-0000-000000000001');
INSERT INTO public.queue_members(queue_id, profile_id, is_active)
VALUES ('f0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001',true);
SQL

uid_dono='10000000-0000-0000-0000-000000000001'
uid_fora='10000000-0000-0000-0000-000000000002'
contato='c0000000-0000-0000-0000-000000000001'
conexao='b0000000-0000-0000-0000-000000000001'

repor_posse() {
  psql_test >/dev/null <<SQL
DELETE FROM public.conversation_ownership WHERE contact_id = '$contato';
INSERT INTO public.conversation_ownership(contact_id, whatsapp_connection_id, owner_kind, owner_user_id, held_until, updated_at)
VALUES ('$contato','$conexao','agent','a0000000-0000-0000-0000-000000000001', now() + interval '30 minutes', now());
UPDATE public.contacts
   SET assigned_to = 'a0000000-0000-0000-0000-000000000001', conversation_status = 'open'
 WHERE id = '$contato';
DELETE FROM public.audit_logs;
SQL
}

travar_update() {
  psql_test -c "CREATE TRIGGER test_trava BEFORE UPDATE ON public.contacts
    FOR EACH ROW EXECUTE FUNCTION public.test_trava_update();" >/dev/null
}
destravar_update() {
  psql_test -c 'DROP TRIGGER IF EXISTS test_trava ON public.contacts;' >/dev/null
}

# retorno da RPC (ou o erro) com um uid fixo
chamar() {
  local uid="$1" sql="$2" saida_local status
  set +e
  saida_local="$(docker exec -i "$container_name" psql -X -U postgres -d postgres -Atq <<SQL 2>&1
SET test.uid = '$uid';
$sql
SQL
)"
  status=$?
  set -e
  if [[ "$status" -ne 0 && -z "$saida_local" ]]; then
    saida_local="psql saiu com status $status sem mensagem"
  fi
  printf '%s' "$saida_local"
}

aplicar_funcoes_antigas() {
  psql_test >/dev/null <<'SQL'
create or replace function public.release_conversation_ownership(p_contact_id uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_conn uuid;
begin
  select whatsapp_connection_id into v_conn from public.contacts where id = p_contact_id;
  if v_conn is null then
    return false;
  end if;

  update public.conversation_ownership
     set held_until = now(), updated_at = now()
   where contact_id = p_contact_id
     and whatsapp_connection_id = v_conn;

  return found;
end;
$$;

CREATE OR REPLACE FUNCTION public.return_conversation_to_queue(p_contact_id uuid, p_reason text DEFAULT NULL::text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $f$
DECLARE
  v_user_id    uuid := auth.uid();
  v_profile_id uuid;
  v_contact    record;
  v_expected   uuid;
  v_is_admin   boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  v_profile_id := public.get_profile_id_for_user(v_user_id);
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'profile_not_found' USING ERRCODE = '42501';
  END IF;
  v_is_admin := public.is_admin_or_supervisor(v_user_id);
  SELECT id, assigned_to, queue_id, conversation_status INTO v_contact
    FROM public.contacts WHERE id = p_contact_id;
  IF v_contact.id IS NULL THEN
    RAISE EXCEPTION 'contact_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_contact.conversation_status IN ('resolved', 'archived') THEN
    RAISE EXCEPTION 'conversation_not_active' USING ERRCODE = 'P0001';
  END IF;
  IF v_contact.queue_id IS NULL
     OR NOT EXISTS (
       SELECT 1 FROM public.queue_members qm
        WHERE qm.queue_id = v_contact.queue_id
          AND qm.profile_id = v_profile_id
          AND qm.is_active IS TRUE
     ) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;
  IF v_contact.assigned_to IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'contact_id', p_contact_id, 'assigned_to', NULL,
      'queue_id', v_contact.queue_id, 'conversation_status', v_contact.conversation_status);
  END IF;
  IF v_contact.assigned_to <> v_profile_id AND NOT v_is_admin THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;
  v_expected := v_contact.assigned_to;

  UPDATE public.contacts
     SET assigned_to = NULL, conversation_status = 'waiting', conversation_status_changed_at = now()
   WHERE id = p_contact_id AND assigned_to = v_expected;

  PERFORM public.release_conversation_ownership(p_contact_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'concurrent_update' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (v_user_id, 'conversation_returned_to_queue', 'contact', p_contact_id,
    jsonb_build_object('queue_id', v_contact.queue_id, 'previous_assigned_to', v_expected,
      'reason', p_reason, 'previous_status', v_contact.conversation_status, 'status', 'waiting'));

  RETURN jsonb_build_object('ok', true, 'contact_id', p_contact_id, 'assigned_to', NULL,
    'queue_id', v_contact.queue_id, 'conversation_status', 'waiting');
END;
$f$;
SQL
}

# ---------------- ANTES: as duas funcoes como estao em producao ----------------
aplicar_funcoes_antigas
repor_posse

saida="$(chamar "$uid_fora" "SELECT public.release_conversation_ownership('$contato');")"
[[ "$saida" == "t" ]] || fail "ANTES/A1: esperava a release liberando sem checagem (t), veio: $saida"

repor_posse
travar_update
saida="$(chamar "$uid_dono" "SELECT public.return_conversation_to_queue('$contato','teste') ->> 'ok';")"
destravar_update
[[ "$saida" == "true" ]] \
  || fail "ANTES/A2: esperava falso sucesso (ok=true) com UPDATE de 0 linhas, veio: $saida"
printf '[OK] ANTES: os dois defeitos reproduzidos (release sem dono do escopo; ok=true sem gravar).\n'

# ---------------- DEPOIS: arquivo real da migration ----------------------------
provar_corrigido() {
  local rotulo="$1" modo="${2:-estrito}" erro=''

  repor_posse
  saida="$(chamar "$uid_fora" "SELECT public.release_conversation_ownership('$contato');")"
  grep -q 'contato fora do escopo do usuário' <<<"$saida" \
    || erro="D1 release de quem nao ve o contato deveria falhar com 42501, veio: $saida"

  if [[ -z "$erro" ]]; then
    saida="$(chamar '' "SELECT public.release_conversation_ownership('$contato');")"
    grep -q 'sem usuário autenticado' <<<"$saida" \
      || erro="D2 release sem auth.uid() deveria falhar com 42501, veio: $saida"
  fi

  if [[ -z "$erro" ]]; then
    saida="$(chamar "$uid_dono" "SELECT public.release_conversation_ownership('$contato');
SELECT held_until <= now() FROM public.conversation_ownership WHERE contact_id = '$contato';")"
    [[ "$saida" == $'t\nt' ]] \
      || erro="D3 release pelo membro ativo da fila deveria liberar a posse, veio: $saida"
  fi

  if [[ -z "$erro" ]]; then
    repor_posse
    saida="$(chamar "$uid_dono" "SELECT public.return_conversation_to_queue('$contato','teste') ->> 'ok';
SELECT assigned_to IS NULL AND conversation_status = 'waiting' FROM public.contacts WHERE id = '$contato';
SELECT held_until <= now() FROM public.conversation_ownership WHERE contact_id = '$contato';
SELECT count(*) FROM public.audit_logs WHERE action = 'conversation_returned_to_queue';")"
    [[ "$saida" == $'true\nt\nt\n1' ]] \
      || erro="D4 devolucao normal deveria gravar, liberar a posse e auditar, veio: $saida"
  fi

  if [[ -z "$erro" ]]; then
    repor_posse
    travar_update
    saida="$(chamar "$uid_dono" "SELECT public.return_conversation_to_queue('$contato','teste') ->> 'ok';")"
    grep -q 'concurrent_update' <<<"$saida" \
      || erro="D5 devolucao que nao grava deveria levantar concurrent_update, veio: $saida"
    if [[ -z "$erro" ]]; then
      saida="$(psql_test -Atqc "SELECT held_until > now() FROM public.conversation_ownership WHERE contact_id = '$contato';")"
      [[ "$saida" == "t" ]] \
        || erro="D5 concurrent_update nao deveria liberar a posse, held_until>now veio: $saida"
    fi
    destravar_update
  fi

  if [[ "$modo" == estrito ]]; then
    [[ -z "$erro" ]] || fail "$rotulo: $erro"
    printf '[OK] %s\n' "$rotulo"
  else
    [[ -n "$erro" ]] || fail "$rotulo: a mutacao passou no contrato — o teste nao prova o defeito"
    printf '[OK] %s pegou a mutacao: %s\n' "$rotulo" "$erro"
  fi
}

psql_test < "$migration" >/dev/null
psql_test < "$migration" >/dev/null
provar_corrigido 'DEPOIS: migration real fecha o furo da release e o guard de concorrencia'

# ---------------- MUTACAO A: PERFORM de volta para antes do guard --------------
mut_a="$tmp_dir/mut-a.sql"
python3 - "$migration" "$mut_a" <<'PY'
import sys
src, dst = sys.argv[1], sys.argv[2]
texto = open(src, encoding='utf-8').read()
guarda = """  IF NOT FOUND THEN
    RAISE EXCEPTION 'concurrent_update' USING ERRCODE = 'P0001';
  END IF;
"""
perform = "  PERFORM public.release_conversation_ownership(p_contact_id);\n"
assert texto.count(guarda) == 1 and texto.count(perform) == 1, 'migration mudou de forma'
texto = texto.replace(guarda, '').replace(perform, perform + '\n' + guarda)
open(dst, 'w', encoding='utf-8').write(texto)
PY
psql_test < "$mut_a" >/dev/null
provar_corrigido 'MUTACAO A (PERFORM antes do guard)' mutante

# ---------------- MUTACAO B: release sem checagem de visibilidade --------------
mut_b="$tmp_dir/mut-b.sql"
python3 - "$migration" "$mut_b" <<'PY'
import sys
src, dst = sys.argv[1], sys.argv[2]
texto = open(src, encoding='utf-8').read()
bloco = """  if not public.is_contact_visible_to_user(p_contact_id, v_uid) then
    raise exception 'release_conversation_ownership: contato fora do escopo do usuário' using errcode = '42501';
  end if;
"""
assert texto.count(bloco) == 1, 'checagem de visibilidade mudou de forma'
open(dst, 'w', encoding='utf-8').write(texto.replace(bloco, ''))
PY
psql_test < "$mut_b" >/dev/null
provar_corrigido 'MUTACAO B (release sem is_contact_visible_to_user)' mutante

psql_test < "$migration" >/dev/null
provar_corrigido 'DEPOIS (reaplicada): migration e idempotente'
printf '[OK] IA-108b: contrato completo (ANTES, DEPOIS, 2 mutacoes, idempotencia).\n'
