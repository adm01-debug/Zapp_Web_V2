#!/usr/bin/env bash
# Contrato de public.sincronizar_promessas_da_memoria(uuid, uuid) aberta ao atendente
# (IA-093 / IA-074, migration 20261209031600_ia093_sincronizar_promessas_para_atendente.sql).
#
# Defeito: a funcao (20261205191000) era SECURITY DEFINER so para service_role; nenhuma tela a
# chamava. Para abri-la ao atendente era preciso fechar duas brechas: ler a memoria de contato
# fora do escopo e gravar promessa em nome de outro autor (p_autor_id vindo do cliente).
#
# BLOCO A (antes): com a funcao vigente, authenticated nao tem EXECUTE (nao e chamavel pela tela).
# BLOCO B (depois): aplica o ARQUIVO REAL da migration e prova, com papel real
#   (SET LOCAL ROLE authenticated + claims):
#     B1  atendente do contato importa so os itens validos (string, 'texto' e 'text'); numero,
#         objeto sem texto, vazio e > 2000 caracteres sao ignorados — mesma regra do contador
#         do front (toMemoryItemList soTexto);
#     B2  idempotencia: segunda chamada devolve 0 e nao duplica; promessa ja registrada (mesmo
#         texto apos btrim) nao e recriada;
#     B3  autor FORCADO ao perfil logado: p_autor_id forjado e ignorado;
#     B4  promessa de humano nasce 'confirmada'; a da IA nasce 'proposta';
#     B5  contato fora do escopo -> 42501 (e nada e gravado);
#     B6  usuario sem perfil -> 42501;
#     B7  membro da fila ve o contato da fila; admin importa em qualquer contato;
#     B8  anon sem EXECUTE; service_role mantem p_autor_id / contacts.assigned_to.
# BLOCO C (vacuidade): ZAPP_SINCPROM_SEM_CORRECAO=1 nao aplica a migration e o BLOCO B tem de
#   FALHAR.
#
# Funcoes reais extraidas dos arquivos versionados:
#   current_profile_id             -> 20260928140000_tasks_unify_reminders_kanban.sql
#   is_contact_visible_to_user     -> 20260909200000_harden_inbox_contact_authorization.sql
#   sincronizar_... (versao antiga) -> 20261205191000_ia093_compromissos_estados.sql
#
# Uso: bash scripts/db-audit/sincronizar-promessas-atendente.test.sh
#      SINCPROM_TEST_POSTGRES_IMAGE=postgres:17-alpine  (default)

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261209031600_ia093_sincronizar_promessas_para_atendente.sql"
arq_antiga="$repo_root/supabase/migrations/20261205191000_ia093_compromissos_estados.sql"
arq_profile="$repo_root/supabase/migrations/20260928140000_tasks_unify_reminders_kanban.sql"
arq_visible="$repo_root/supabase/migrations/20260909200000_harden_inbox_contact_authorization.sql"
postgres_image="${SINCPROM_TEST_POSTGRES_IMAGE:-${POSTGRES_TEST_IMAGE:-postgres:17-alpine}}"
container_name="zapp-v2-sincprom-test-$$"
sem_correcao="${ZAPP_SINCPROM_SEM_CORRECAO:-0}"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-sincprom-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }

psql_sql() { docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"; }
psql_file() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"; }

expect_value() {
  local label="$1" expected="$2" sql="$3" actual
  actual="$(psql_sql "$sql" | tail -n1)"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  printf '[PASS] %s\n' "$label"
}
expect_error() {
  local label="$1" needle="$2" sql="$3" output status
  set +e
  output="$(docker exec "$container_name" psql -X -qAt -v VERBOSITY=verbose -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$sql" 2>&1)"; status=$?
  set -e
  (( status == 0 )) && { printf '%s\n' "$output" >&2; fail "$label: deveria falhar, mas passou"; }
  [[ "$output" == *"$needle"* ]] || { printf '%s\n' "$output" >&2; fail "$label: esperava '$needle' no erro"; }
  printf '[PASS] %s\n' "$label"
}
# Executa o SQL, exige sucesso e compara a ULTIMA linha puramente numerica da saida.
expect_retorno() {
  local label="$1" expected="$2" sql="$3" output status actual
  set +e
  output="$(docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$sql" 2>&1)"; status=$?
  set -e
  (( status == 0 )) || { printf '%s\n' "$output" >&2; fail "$label: deveria passar, mas falhou"; }
  actual="$(printf '%s\n' "$output" | grep -E '^[0-9]+$' | tail -n1 || true)"
  [[ "$actual" == "$expected" ]] || fail "$label: retorno esperado '$expected', obtido '$actual' (saida: $output)"
  printf '[PASS] %s\n' "$label"
}

# Extrai o CREATE FUNCTION <nome> de um arquivo versionado, verbatim.
extrair_funcao() {
  python3 - "$1" "$2" <<'PY'
import re, sys
caminho, nome = sys.argv[1], sys.argv[2]
fonte = open(caminho, encoding='utf-8').read()
padrao = re.compile(r'^CREATE (?:OR REPLACE )?FUNCTION public\.' + re.escape(nome)
                    + r'\s*\(.*?\n(?:\$function\$|\$fn\$|\$\$);', re.S | re.M)
achado = padrao.search(fonte)
if not achado:
    sys.exit('funcao %s nao encontrada em %s' % (nome, caminho))
sys.stdout.write(achado.group(0) + '\n')
PY
}

# Executa $2 como o usuario autenticado $1 (papel real + claims), em transacao propria.
como() {
  printf "BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claims', '{\"sub\":\"%s\",\"role\":\"authenticated\"}', true); %s COMMIT;" "$1" "$2"
}
como_service() {
  printf "BEGIN; SET LOCAL ROLE service_role; %s COMMIT;" "$1"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null

ready_checks=0
for _ in $(seq 1 90); do
  if psql_sql 'SELECT 1' >/dev/null 2>&1; then
    ready_checks=$((ready_checks + 1)); (( ready_checks >= 2 )) && break
  else ready_checks=0; fi
  sleep 1
done
(( ready_checks >= 2 )) || fail 'PostgreSQL descartavel nao ficou pronto'

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"; cleanup' EXIT INT TERM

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

CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid NOT NULL UNIQUE);
CREATE TABLE public.user_roles (user_id uuid NOT NULL, role text NOT NULL, PRIMARY KEY (user_id, role));
CREATE TABLE public.queue_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), queue_id uuid NOT NULL, profile_id uuid NOT NULL,
  is_active boolean DEFAULT true
);
CREATE TABLE public.contacts (
  id uuid PRIMARY KEY, assigned_to uuid REFERENCES public.profiles(id), queue_id uuid
);
CREATE TABLE public.conversation_memory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL UNIQUE REFERENCES public.contacts(id) ON DELETE CASCADE,
  promises_made jsonb DEFAULT '[]'::jsonb
);
CREATE TABLE public.contact_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id),
  content text NOT NULL,
  category text,
  promise_status text NOT NULL DEFAULT 'proposta',
  promise_owner_id uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Dependencias de visibilidade (corpos simplificados; o que esta sob teste e a funcao).
CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'admin') $$;
CREATE FUNCTION public.get_profile_id_for_user(_user_id uuid) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT id FROM public.profiles WHERE user_id = _user_id LIMIT 1 $$;
CREATE FUNCTION public.get_visible_agent_ids(_user_id uuid) RETURNS SETOF uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT id FROM public.profiles WHERE user_id = _user_id $$;

GRANT SELECT ON public.contacts, public.profiles, public.queue_members TO authenticated;
SQL

{
  extrair_funcao "$arq_profile" current_profile_id
  extrair_funcao "$arq_visible" is_contact_visible_to_user
  # Versao ANTERIOR da funcao + as permissoes que ela tinha (20261205191000).
  extrair_funcao "$arq_antiga" sincronizar_promessas_da_memoria
  cat <<'SQL'
REVOKE ALL ON FUNCTION public.sincronizar_promessas_da_memoria(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sincronizar_promessas_da_memoria(uuid, uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sincronizar_promessas_da_memoria(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.current_profile_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_contact_visible_to_user(uuid, uuid) TO authenticated, service_role;
SQL
} > "$tmp_dir/funcoes.sql"

# Perfis: A (dono de c1), B (dono de c2/c4), C (membro da fila q1; c3 na fila), D (admin),
# E (usuario autenticado SEM perfil).
# Memoria de c1/c2/c3/c4: 3 itens validos (string, {texto, origem ia}, {text}) + 4 ignorados
# (numero, objeto sem texto, espaco, > 2000 caracteres).
cat > "$tmp_dir/dados.sql" <<'SQL'
INSERT INTO public.profiles(id, user_id) VALUES
  ('a0000000-0000-0000-0000-00000000000a','aaaaaaaa-0000-0000-0000-00000000000a'),
  ('b0000000-0000-0000-0000-00000000000b','bbbbbbbb-0000-0000-0000-00000000000b'),
  ('c0000000-0000-0000-0000-00000000000c','cccccccc-0000-0000-0000-00000000000c'),
  ('d0000000-0000-0000-0000-00000000000d','dddddddd-0000-0000-0000-00000000000d');
INSERT INTO public.user_roles VALUES ('dddddddd-0000-0000-0000-00000000000d','admin');
INSERT INTO public.queue_members(queue_id, profile_id)
  VALUES ('90000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-00000000000c');
INSERT INTO public.contacts(id, assigned_to, queue_id) VALUES
  ('10000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-00000000000a',NULL),
  ('20000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-00000000000b',NULL),
  ('30000000-0000-0000-0000-000000000003',NULL,'90000000-0000-0000-0000-000000000001'),
  ('40000000-0000-0000-0000-000000000004','b0000000-0000-0000-0000-00000000000b',NULL);
INSERT INTO public.conversation_memory(contact_id, promises_made)
SELECT c, jsonb_build_array(
         '  Enviar amostra  ',
         jsonb_build_object('texto', 'Ligar sexta', 'origem', 'ia'),
         jsonb_build_object('text', 'Visitar cliente'),
         42,
         jsonb_build_object('valor', 1),
         '   ',
         repeat('x', 2001))
  FROM unnest(ARRAY[
    '10000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000002',
    '30000000-0000-0000-0000-000000000003',
    '40000000-0000-0000-0000-000000000004']::uuid[]) AS c;
SQL

psql_file "$tmp_dir/pre.sql"
psql_file "$tmp_dir/funcoes.sql"
psql_file "$tmp_dir/dados.sql"

UA=aaaaaaaa-0000-0000-0000-00000000000a
UC=cccccccc-0000-0000-0000-00000000000c
UD=dddddddd-0000-0000-0000-00000000000d
UE=eeeeeeee-0000-0000-0000-00000000000e
PA=a0000000-0000-0000-0000-00000000000a
PB=b0000000-0000-0000-0000-00000000000b
PC=c0000000-0000-0000-0000-00000000000c
PD=d0000000-0000-0000-0000-00000000000d
C1=10000000-0000-0000-0000-000000000001
C2=20000000-0000-0000-0000-000000000002
C3=30000000-0000-0000-0000-000000000003
C4=40000000-0000-0000-0000-000000000004
chama() { printf "SELECT public.sincronizar_promessas_da_memoria('%s', %s);" "$1" "$2"; }

echo '== BLOCO A: funcao vigente nao e chamavel pelo atendente =='
expect_value 'A1 antes: authenticated NAO tem EXECUTE' 'f' \
  "SELECT has_function_privilege('authenticated', 'public.sincronizar_promessas_da_memoria(uuid, uuid)', 'EXECUTE')"
expect_error 'A2 antes: chamada do atendente e negada' 'permission denied' \
  "$(como "$UA" "$(chama "$C1" NULL)")"

if [[ "$sem_correcao" != "1" ]]; then
  psql_file "$migration"
fi

echo '== BLOCO B: contrato apos a migration =='
expect_value 'B0 authenticated tem EXECUTE; anon nao' 'tf' \
  "SELECT has_function_privilege('authenticated', 'public.sincronizar_promessas_da_memoria(uuid, uuid)', 'EXECUTE')::text::char(1)
          || has_function_privilege('anon', 'public.sincronizar_promessas_da_memoria(uuid, uuid)', 'EXECUTE')::text::char(1)"

# B1 + B3: atendente dono de c1 importa 3 itens validos; p_autor_id forjado (PB) e ignorado.
expect_retorno 'B1 atendente importa so os 3 itens validos (string, texto, text)' '3' \
  "$(como "$UA" "$(chama "$C1" "'$PB'")")"
expect_value 'B1b nada alem dos 3 itens validos foi gravado' '3' \
  "SELECT count(*) FROM public.contact_notes WHERE contact_id='$C1' AND category='promise'"
expect_value 'B1c texto da string veio com btrim' '1' \
  "SELECT count(*) FROM public.contact_notes WHERE contact_id='$C1' AND content='Enviar amostra'"
expect_value 'B1d chave "text" foi aceita' '1' \
  "SELECT count(*) FROM public.contact_notes WHERE contact_id='$C1' AND content='Visitar cliente'"
expect_value 'B3 autor FORCADO ao perfil logado (p_autor_id forjado ignorado)' '3' \
  "SELECT count(*) FROM public.contact_notes WHERE contact_id='$C1' AND author_id='$PA'"
expect_value 'B3b nenhuma nota ficou em nome do perfil forjado' '0' \
  "SELECT count(*) FROM public.contact_notes WHERE author_id='$PB'"
expect_value 'B4 humano nasce confirmada; IA nasce proposta' 'confirmada,confirmada,proposta' \
  "SELECT string_agg(promise_status, ',' ORDER BY promise_status) FROM public.contact_notes WHERE contact_id='$C1'"

# B2: idempotencia e dedupe por texto apos btrim.
expect_retorno 'B2 segunda chamada nao cria nada (idempotente)' '0' \
  "$(como "$UA" "$(chama "$C1" NULL)")"
expect_value 'B2b continua com 3 promessas, sem duplicar' '3' \
  "SELECT count(*) FROM public.contact_notes WHERE contact_id='$C1' AND category='promise'"
psql_sql "INSERT INTO public.contact_notes(contact_id, author_id, content, category) VALUES ('$C4','$PB','  Ligar sexta ','promise')"
expect_retorno 'B2c promessa ja registrada (texto igual apos btrim) nao e recriada' '2' \
  "$(como_service "$(chama "$C4" "'$PB'")")"

# B5: contato fora do escopo -> 42501 e nada gravado.
expect_error 'B5 atendente nao importa em contato fora do escopo' 'contato fora do escopo' \
  "$(como "$UA" "$(chama "$C2" NULL)")"
expect_error 'B5b o erro e 42501 (insufficient_privilege)' '42501' \
  "$(como "$UA" "$(chama "$C2" NULL)")"
expect_value 'B5c nada foi gravado no contato negado' '0' \
  "SELECT count(*) FROM public.contact_notes WHERE contact_id='$C2'"

# B6: usuario autenticado sem perfil.
expect_error 'B6 usuario sem perfil e recusado' 'perfil não encontrado' \
  "$(como "$UE" "$(chama "$C1" NULL)")"

# B7: membro da fila e admin.
expect_retorno 'B7 membro da fila importa no contato da fila' '3' \
  "$(como "$UC" "$(chama "$C3" NULL)")"
expect_value 'B7b autor = perfil do membro da fila' '3' \
  "SELECT count(*) FROM public.contact_notes WHERE contact_id='$C3' AND author_id='$PC'"
expect_retorno 'B7c admin importa em qualquer contato' '3' \
  "$(como "$UD" "$(chama "$C2" "'$PA'")")"
expect_value 'B7d autor do admin = perfil do admin (p_autor_id forjado ignorado)' '3' \
  "SELECT count(*) FROM public.contact_notes WHERE contact_id='$C2' AND author_id='$PD'"

# B8: anon e service_role.
expect_error 'B8 anon nao executa' 'permission denied' \
  "BEGIN; SET LOCAL ROLE anon; $(chama "$C1" NULL) COMMIT;"
psql_sql "DELETE FROM public.contact_notes WHERE contact_id='$C2'"
expect_retorno 'B8b service_role segue importando' '3' \
  "$(como_service "$(chama "$C2" "'$PA'")")"
expect_value 'B8c service_role mantem o p_autor_id informado' '3' \
  "SELECT count(*) FROM public.contact_notes WHERE contact_id='$C2' AND author_id='$PA'"
psql_sql "DELETE FROM public.contact_notes WHERE contact_id='$C2'"
expect_retorno 'B8d service_role sem p_autor_id usa contacts.assigned_to' '3' \
  "$(como_service "$(chama "$C2" NULL)")"
expect_value 'B8e autor = dono do contato' '3' \
  "SELECT count(*) FROM public.contact_notes WHERE contact_id='$C2' AND author_id='$PB'"

echo 'OK: sincronizar_promessas_da_memoria respeita escopo do contato, forca o autor ao perfil logado e e idempotente'
