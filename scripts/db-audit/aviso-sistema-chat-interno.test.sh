#!/usr/bin/env bash
# Aviso de sistema no chat interno (parte AVISO_DOS_SISTEMAS do lote 20261229120000), em PostgreSQL descartavel.
#
# Pre-estado minimo com o formato de producao (espelho SEM dp_colaborador_id), a
# migration aplicada duas vezes (idempotente) e o contrato: entrega, duplicado, sem
# destinatario, contagem e leitura, e o que usuario logado NAO consegue fazer
# (forjar, ler aviso alheio, entrar no canal, apagar).

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$(mktemp)"
bash "$repo_root/scripts/db-audit/parte-da-migration.sh" \
  "$repo_root/supabase/migrations/20261229120000_lote_arquivar_e_aviso_dos_sistemas.sql" AVISO_DOS_SISTEMAS > "$migration"
postgres_image="${AVISO_SISTEMA_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-aviso-sistema-test-$$"

cleanup() {
  rm -f -- "$migration"
  if [[ "$container_name" =~ ^zapp-v2-aviso-sistema-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
psql_in() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }

ANA='00000000-0000-0000-0000-0000000000a1'
BIA='00000000-0000-0000-0000-0000000000b2'

sql() { psql_in -c "$1" | tail -n1; }
as_user() { psql_in -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '$1', false); $2"; }
as_service() { psql_in -c "SET ROLE service_role; $1" | tail -n1; }
expect() { [[ "$3" == "$2" ]] || fail "$1: esperado '$2', obtido '$3'"; printf '[PASS] %s\n' "$1"; }
expect_error() {
  local label="$1" needle="$2" output; shift 2
  if output="$("$@" 2>&1)"; then fail "$label: deveria falhar, mas passou ($output)"; fi
  [[ "$output" == *"$needle"* ]] || fail "$label: esperava '$needle', obtido: $output"
  printf '[PASS] %s\n' "$label"
}
aviso() { # chave, email, [consultar]
  as_service "SELECT public.enviar_aviso_sistema('n8n','$1','Fluxo falhou','O fluxo parou.',NULL,'$2',${3:-false})->>'resultado'"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=postgres "$postgres_image" >/dev/null
ready=0
for _ in $(seq 1 90); do
  if docker exec "$container_name" pg_isready -q -h 127.0.0.1 -U postgres; then ready=1; break; fi
  sleep 1
done
(( ready == 1 )) || fail 'PostgreSQL nao ficou pronto'

psql_in <<'SQL' >/dev/null
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
CREATE TABLE public.profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid UNIQUE REFERENCES auth.users(id), email text, is_active boolean DEFAULT true);
CREATE TABLE public.external_collaborators (project text NOT NULL, email text NOT NULL, active boolean NOT NULL DEFAULT true);
CREATE TABLE public.team_conversations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), type text NOT NULL, name text, created_by uuid, metadata jsonb NOT NULL DEFAULT '{}', department_id uuid, updated_at timestamptz DEFAULT now());
CREATE TABLE public.team_conversation_members (conversation_id uuid NOT NULL REFERENCES public.team_conversations(id) ON DELETE CASCADE, profile_id uuid NOT NULL REFERENCES public.profiles(id), member_role text NOT NULL DEFAULT 'member', last_read_at timestamptz, is_muted boolean DEFAULT false, is_archived boolean NOT NULL DEFAULT false, UNIQUE (conversation_id, profile_id));
CREATE TABLE public.team_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid NOT NULL REFERENCES public.team_conversations(id) ON DELETE CASCADE, sender_id uuid NOT NULL REFERENCES public.profiles(id), content text NOT NULL, message_type text NOT NULL DEFAULT 'text', media_url text, media_path text, metadata jsonb DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.team_message_receipts (message_id uuid NOT NULL REFERENCES public.team_messages(id), profile_id uuid NOT NULL, status text NOT NULL, delivered_at timestamptz, read_at timestamptz, PRIMARY KEY (message_id, profile_id));
CREATE FUNCTION public.current_profile_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT id FROM public.profiles WHERE user_id = auth.uid() $$;
CREATE FUNCTION public.is_team_conversation_member(_u uuid, _c uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (SELECT 1 FROM public.team_conversation_members m JOIN public.profiles p ON p.id = m.profile_id WHERE p.user_id = _u AND m.conversation_id = _c) $$;
ALTER TABLE public.team_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY ver ON public.team_messages FOR SELECT TO authenticated USING (public.is_team_conversation_member(auth.uid(), conversation_id));
CREATE POLICY enviar ON public.team_messages FOR INSERT TO authenticated WITH CHECK (public.is_team_conversation_member(auth.uid(), conversation_id) AND sender_id = public.current_profile_id());
GRANT SELECT, INSERT ON public.team_messages TO authenticated;
INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-0000000000a1','ana@example.com',now()), ('00000000-0000-0000-0000-0000000000b2','bia@example.com',now()), ('00000000-0000-0000-0000-0000000000c3','nao-confirmado@example.com',NULL);
INSERT INTO public.profiles (user_id, email) SELECT id, email FROM auth.users;
-- profiles.email e editavel: apontar o proprio para o e-mail de outra pessoa nao pode desviar aviso.
UPDATE public.profiles SET email = 'ana@example.com' WHERE user_id = '00000000-0000-0000-0000-0000000000b2';
SQL

# Sem a parte que arquiva grupo, que vem antes no mesmo lote, o aviso se recusa a entrar.
if saida="$(psql_in < "$migration" 2>&1)"; then fail 'aplicou sem a coluna archived_at'; fi
[[ "$saida" == *'aplique antes a 20261227110000'* ]] || fail "recusa sem o motivo: $saida"
printf '[PASS] recusa entrar antes do lote que arquiva grupo\n'
psql_in -c 'ALTER TABLE public.team_conversations ADD COLUMN archived_at timestamptz, ADD COLUMN archived_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL' >/dev/null

psql_in < "$migration" >/dev/null
psql_in < "$migration" >/dev/null 2>&1 || fail 'migration nao e reaplicavel'
printf '[PASS] migration aplica e reaplica\n'

expect 'entrega por e-mail de login' entregue "$(aviso k1 ANA@example.com)"
expect 'mesma chave nao duplica' duplicado "$(aviso k1 ana@example.com)"
expect 'outra chave entrega' entregue "$(aviso k2 ana@example.com)"
expect 'um canal so por pessoa' 1 "$(sql 'SELECT count(*) FROM public.team_conversations')"
expect 'duas mensagens sem remetente' 2 "$(sql "SELECT count(*) FROM public.team_messages WHERE sender_id IS NULL AND message_type = 'system'")"
expect 'e-mail desconhecido' sem_destinatario "$(aviso k3 ninguem@example.com)"
expect 'login nao confirmado' sem_destinatario "$(aviso k3 nao-confirmado@example.com)"
expect 'consulta de chave inexistente nao grava' desconhecido "$(aviso k9 ana@example.com true)"
sql "INSERT INTO public.external_collaborators (project, email, dp_colaborador_id) VALUES ('promo_gifts','bia@example.com','dp-7')" >/dev/null
expect 'entrega por id do DP' entregue "$(as_service "SELECT public.enviar_aviso_sistema('n8n','k1','T','x','dp-7',NULL)->>'resultado'")"
expect 'authenticated sem EXECUTE na RPC' 'f' "$(sql "SELECT has_function_privilege('authenticated','public.enviar_aviso_sistema(text,text,text,text,text,text,boolean)','execute')")"
expect_error 'texto de 701 caracteres' aviso_invalido as_service "SELECT public.enviar_aviso_sistema('n8n','k4','T',repeat('a',701),NULL,'ana@example.com')"

nao_lidas() { as_user "$1" 'SELECT coalesce(sum(unread_count),0) FROM public.get_team_inbox()' | tail -n1; }
expect 'aviso conta como nao lido' 2 "$(nao_lidas "$ANA")"
expect 'contagem por last_read_at tambem' 2 "$(as_user "$ANA" 'SELECT coalesce(sum(unread_count),0) FROM public.get_team_unread_counts()' | tail -n1)"
as_user "$ANA" 'SELECT public.mark_team_conversation_read(conversation_id) FROM public.get_team_inbox()' >/dev/null
expect 'lido zera a contagem' 0 "$(nao_lidas "$ANA")"
expect 'estado de leitura consultavel' true "$(as_service "SELECT public.enviar_aviso_sistema('n8n','k1',NULL,NULL,NULL,'ana@example.com',true)->>'lido'")"

canal='(SELECT conversation_id FROM public.team_messages LIMIT 1)'
expect_error 'usuario nao forja aviso' 'row-level security' as_user "$ANA" "INSERT INTO public.team_messages (conversation_id, sender_id, content, message_type) VALUES ($canal, NULL, 'falso', 'system')"
expect_error 'usuario nao chama a RPC' 'permission denied' as_user "$ANA" "SELECT public.enviar_aviso_sistema('n8n','z','t','x',NULL,'bia@example.com')"
expect 'outra pessoa nao ve o aviso alheio' 1 "$(as_user "$BIA" 'SELECT count(*) FROM public.team_messages' | tail -n1)"
expect_error 'mensagem sem remetente so como aviso' team_messages_sem_remetente_so_aviso sql "INSERT INTO public.team_messages (conversation_id, content) SELECT id, 'x' FROM public.team_conversations LIMIT 1"
expect_error 'canal nao pode ser apagado' canal_de_avisos_nao_pode_ser_apagado sql 'DELETE FROM public.team_conversations'
expect_error 'canal e individual' canal_de_avisos_e_individual sql "INSERT INTO public.team_conversation_members (conversation_id, profile_id) SELECT c.conversation_id, p.id FROM public.team_notice_channels c JOIN public.profiles p ON p.id <> c.profile_id LIMIT 1"

# O canal de avisos nao some da lista: arquivar e sair sao recusados; se alguem arquivar por
# fora, o proximo aviso reabre.
expect_error 'canal nao se arquiva' canal_de_avisos_nao_pode_ser_arquivado sql 'UPDATE public.team_conversations SET archived_at = now()'
expect_error 'ninguem sai do canal' canal_de_avisos_nao_permite_sair sql 'DELETE FROM public.team_conversation_members'
expect 'aviso ainda nao lido' entregue "$(aviso k5 ana@example.com)"
contador() { as_user "$ANA" 'SELECT coalesce(sum(unread_count),0) FROM public.get_team_unread_counts()' | tail -n1; }
expect 'conta na lista e no contador' '1|1' "$(nao_lidas "$ANA")|$(contador)"
sql "ALTER TABLE public.team_conversations DISABLE TRIGGER team_notice_channel_block_archive_trig; UPDATE public.team_conversations SET archived_at = now(); ALTER TABLE public.team_conversations ENABLE TRIGGER team_notice_channel_block_archive_trig" >/dev/null
expect 'arquivado por fora some da lista e do contador' '0|0' "$(nao_lidas "$ANA")|$(contador)"
expect 'aviso novo entrega' entregue "$(aviso k6 ana@example.com)"
expect 'e reabre o canal com os dois avisos' '2|2' "$(nao_lidas "$ANA")|$(contador)"

# Grupo comum continua podendo ser arquivado e abandonado.
sql "INSERT INTO public.team_conversations (id, type, name) VALUES ('00000000-0000-0000-0000-00000000c001','group','Obra')" >/dev/null
sql "INSERT INTO public.team_conversation_members (conversation_id, profile_id) SELECT '00000000-0000-0000-0000-00000000c001', id FROM public.profiles" >/dev/null
sql "DELETE FROM public.team_conversation_members WHERE conversation_id = '00000000-0000-0000-0000-00000000c001' AND profile_id = (SELECT id FROM public.profiles WHERE user_id = '$ANA')" >/dev/null
sql "UPDATE public.team_conversations SET archived_at = now() WHERE id = '00000000-0000-0000-0000-00000000c001'" >/dev/null
expect 'grupo comum arquiva e deixa sair' "2|t" "$(sql "SELECT (SELECT count(*) FROM public.team_conversation_members WHERE conversation_id = c.id) || '|' || CASE WHEN archived_at IS NOT NULL THEN 't' ELSE 'f' END FROM public.team_conversations c WHERE id = '00000000-0000-0000-0000-00000000c001'")"

printf 'aviso de sistema no chat interno: contrato OK\n'
