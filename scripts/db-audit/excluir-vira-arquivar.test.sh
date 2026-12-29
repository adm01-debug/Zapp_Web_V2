#!/usr/bin/env bash
# Partes CHAT_INTERNO, MIDIA, NOTA_DE_CONTATO, BASE_DE_CONHECIMENTO, CONEXAO_WHATSAPP,
# TENTATIVAS_DE_LOGIN, MENSAGEM_DE_ATENDIMENTO, EMAIL, SUSSURRO_E_MODELO e ARQUIVO_EM_USO do lote que troca excluir por arquivar, em PostgreSQL 17 descartavel e com o
# papel de quem usa (SET ROLE authenticated + JWT).
#   RED    antes do lote, o app apaga de verdade (o teste perde o sentido se nao apagar);
#   GREEN  depois: nenhuma das tabelas aceita DELETE do app, o item sai da tela, o original fica
#          guardado, so arquiva quem podia excluir, e reaplicar nao muda nada.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
lote="$repo_root/supabase/migrations/20261227110000_lote_nada_se_apaga.sql"
imagem="${ARQUIVAR_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
cid="arquivar-$RANDOM$RANDOM"
sql_dir="$(mktemp -d)"
cleanup() { rm -rf -- "$sql_dir"; [[ "$cid" =~ ^arquivar-[0-9]+$ ]] && docker rm -f -v "$cid" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM
fail() { printf '[FALHA] %s\n' "$1" >&2; exit 1; }
ok() { printf '[OK] %s\n' "$1"; }
psql_test() { docker exec -i "$cid" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
val() { psql_test -c "$1"; }
eq() { [[ "$2" == "$3" ]] || fail "$1: esperado '$3', veio '$2'"; ok "$1"; }

admin='a0000000-0000-0000-0000-000000000001'; ana='a0000000-0000-0000-0000-000000000002'; beto='a0000000-0000-0000-0000-000000000003'
como() { # $1=usuario $2=sql ; devolve saida ou "ERRO <mensagem>"
  local s
  s="$(psql_test 2>&1 <<SQL || true
BEGIN;
SET LOCAL request.jwt.claim.role='authenticated';
SET LOCAL request.jwt.claim.sub='$1';
SET LOCAL ROLE authenticated;
$2
COMMIT;
SQL
)"
  if [[ "$s" == *ERROR:* ]]; then printf 'ERRO %s' "$(grep -m1 'ERROR:' <<<"$s" | sed 's/.*ERROR:  //')"; else printf '%s' "$s"; fi
}
recusa() { [[ "$2" == ERRO*"$3"* ]] || fail "$1: esperava recusa com '$3', veio '$2'"; ok "$1"; }

for parte in CHAT_INTERNO MIDIA NOTA_DE_CONTATO BASE_DE_CONHECIMENTO CONEXAO_WHATSAPP TENTATIVAS_DE_LOGIN MENSAGEM_DE_ATENDIMENTO EMAIL SUSSURRO_E_MODELO ARQUIVO_EM_USO; do
  bash "$repo_root/scripts/db-audit/parte-da-migration.sh" "$lote" "$parte"
done > "$sql_dir/partes.sql"

docker run --rm -d --name "$cid" -e POSTGRES_PASSWORD=arquivar_test_only "$imagem" >/dev/null
pronto=0
for _ in $(seq 1 90); do
  if docker exec "$cid" psql -X -U postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then pronto=$((pronto + 1)); (( pronto >= 3 )) && break; fi
  sleep 1
done
(( pronto >= 3 )) || fail 'PostgreSQL descartavel nao ficou pronto'

psql_test >/dev/null <<SQL
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$; do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS \$\$ SELECT nullif(current_setting('request.jwt.claim.role', true), '') \$\$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS \$\$ SELECT jsonb_build_object('email', 'x@y.z') \$\$;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE TABLE public.profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid UNIQUE REFERENCES auth.users(id), name text, avatar_url text, papel text);
CREATE FUNCTION public.current_profile_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS \$\$ SELECT id FROM profiles WHERE user_id = auth.uid() \$\$;
CREATE FUNCTION public.get_profile_id_for_user(u uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS \$\$ SELECT id FROM profiles WHERE user_id = u \$\$;
CREATE FUNCTION public.is_admin(u uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS \$\$ SELECT EXISTS(SELECT 1 FROM profiles WHERE user_id = u AND papel = 'admin') \$\$;
CREATE FUNCTION public.is_admin_or_supervisor(u uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS \$\$ SELECT public.is_admin(u) \$\$;
CREATE TABLE public.audit_logs (id bigserial PRIMARY KEY, user_id uuid REFERENCES auth.users(id), action text NOT NULL, entity_type text, entity_id uuid, details jsonb);
CREATE TABLE public.team_conversations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), type text NOT NULL DEFAULT 'group', name text, department_id uuid, created_by uuid REFERENCES public.profiles(id), updated_at timestamptz DEFAULT now());
CREATE TABLE public.team_conversation_members (conversation_id uuid REFERENCES public.team_conversations(id) ON DELETE CASCADE, profile_id uuid REFERENCES public.profiles(id), member_role text DEFAULT 'member', is_muted boolean, joined_at timestamptz DEFAULT now(), last_read_at timestamptz, PRIMARY KEY (conversation_id, profile_id));
CREATE TABLE public.team_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid NOT NULL REFERENCES public.team_conversations(id) ON DELETE CASCADE, sender_id uuid NOT NULL REFERENCES public.profiles(id), content text NOT NULL, message_type text NOT NULL DEFAULT 'text', media_url text, media_type text, media_bucket text, media_path text, is_edited boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.team_message_receipts (message_id uuid, profile_id uuid, status text);
CREATE TABLE public.stickers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, image_url text, uploaded_by text);
CREATE TABLE public.audio_memes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, audio_url text, category text, duration_seconds numeric(6,2), use_count integer DEFAULT 0, uploaded_by uuid, created_at timestamptz DEFAULT now());
CREATE TABLE public.custom_emojis (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, image_url text, uploaded_by uuid);
CREATE TABLE public.audio_meme_favorites (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), meme_id uuid, user_id uuid);
CREATE TABLE public.contact_notes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid, author_id uuid, content text, created_at timestamptz DEFAULT now());
CREATE TABLE public.knowledge_base_articles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text, is_published boolean DEFAULT true, updated_at timestamptz DEFAULT now());
CREATE TABLE public.knowledge_base_files (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), file_url text, created_at timestamptz DEFAULT now());
CREATE TABLE public.whatsapp_connections (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), status text, qr_code text, is_default boolean, created_at timestamptz DEFAULT now());
CREATE TABLE public.login_attempts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE, attempt_count integer DEFAULT 1, locked_until timestamptz, updated_at timestamptz DEFAULT now());
CREATE TABLE public.messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid, sender text, message_type text, content text, caption text, transcription text, media_url text, status text, is_deleted boolean DEFAULT false);
CREATE TABLE public.scheduled_messages (media_url text); CREATE TABLE public.whisper_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), audio_path text);
CREATE TABLE public.talkx_templates (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text);
CREATE TABLE public.gmail_accounts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, email_address text, is_active boolean DEFAULT true);
CREATE TABLE public.email_threads (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gmail_account_id uuid CONSTRAINT email_threads_gmail_account_id_fkey REFERENCES public.gmail_accounts(id) ON DELETE CASCADE, subject text);
CREATE TABLE public.email_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gmail_account_id uuid CONSTRAINT email_messages_gmail_account_id_fkey REFERENCES public.gmail_accounts(id) ON DELETE CASCADE, thread_id uuid REFERENCES public.email_threads(id) ON DELETE CASCADE, gmail_message_id text UNIQUE, is_read boolean);
CREATE TABLE public.email_attachments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email_message_id uuid REFERENCES public.email_messages(id) ON DELETE CASCADE);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gmail_accounts, public.email_threads, public.email_messages, public.email_attachments, public.whatsapp_connections TO service_role;
CREATE TABLE public.multiplix_blocks (media_url text); CREATE TABLE public.multiplix_dispatches (media_url text);
CREATE SCHEMA storage; GRANT USAGE ON SCHEMA storage TO authenticated;
CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY; GRANT SELECT, UPDATE, DELETE ON storage.objects TO authenticated;
CREATE POLICY ver ON storage.objects FOR SELECT TO authenticated USING (true);
CREATE POLICY apagar ON storage.objects FOR DELETE TO authenticated USING (true);
CREATE POLICY trocar ON storage.objects FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DO \$\$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['team_conversations','team_messages','stickers','audio_memes','custom_emojis','contact_notes','knowledge_base_articles','knowledge_base_files','whatsapp_connections','login_attempts','messages','whisper_messages','talkx_templates','email_threads','email_messages','email_attachments'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('CREATE POLICY tudo ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true)', t);
  END LOOP;
END \$\$;
CREATE POLICY "Sticker delete with ownership" ON public.stickers FOR DELETE TO authenticated USING (true);
GRANT SELECT ON public.team_conversation_members, public.team_message_receipts, public.profiles, public.audit_logs TO authenticated;
CREATE FUNCTION public.team_messages_edit_guard() RETURNS trigger LANGUAGE plpgsql AS \$\$ BEGIN RETURN NEW; END \$\$;
CREATE TRIGGER team_messages_edit_guard_trig BEFORE UPDATE OF content ON public.team_messages FOR EACH ROW EXECUTE FUNCTION public.team_messages_edit_guard();
INSERT INTO auth.users VALUES ('$admin'), ('$ana'), ('$beto');
INSERT INTO public.profiles (user_id, name, papel) VALUES ('$admin', 'Admin', 'admin'), ('$ana', 'Ana', 'agent'), ('$beto', 'Beto', 'agent');
SQL
grupo() { val "WITH g AS (INSERT INTO public.team_conversations(type,name,created_by) SELECT 'group','$1',id FROM public.profiles WHERE user_id='$ana' RETURNING id), m AS (INSERT INTO public.team_conversation_members(conversation_id,profile_id,member_role) SELECT g.id,p.id,CASE WHEN p.user_id='$ana' THEN 'owner' ELSE 'member' END FROM g, public.profiles p WHERE p.user_id IN ('$ana','$beto')) SELECT id FROM g"; }
mensagem() { val "INSERT INTO public.team_messages(conversation_id,sender_id,content,message_type,media_type,media_bucket,media_path,created_at) SELECT '$1',id,'segredo da obra','image','image/png','team-chat-files','x/y.png',now()-interval '5 days' FROM public.profiles WHERE user_id='$ana' RETURNING id"; }

# RED
g0="$(grupo antes)"; m0="$(mensagem "$g0")"
como "$ana" "DELETE FROM public.team_conversations WHERE id='$g0';" >/dev/null
me0="$(val "INSERT INTO public.messages(content) VALUES ('orcamento de ontem') RETURNING id")"
como "$ana" "UPDATE public.messages SET is_deleted=true, content='[Mensagem apagada]' WHERE id='$me0';" >/dev/null
eq 'RED: antes, apagar no atendimento perdia o texto' "$(val "SELECT count(*) FROM public.messages WHERE content='orcamento de ontem'")" '0'
eq 'RED: antes, excluir o grupo apagava a mensagem de todos' "$(val "SELECT count(*) FROM public.team_messages WHERE id='$m0'")" '0'

psql_test < "$sql_dir/partes.sql" >/dev/null 2>"$sql_dir/erro" || fail "o lote nao aplicou: $(cat "$sql_dir/erro")"

for t in team_conversations team_messages stickers audio_memes custom_emojis contact_notes knowledge_base_articles knowledge_base_files whatsapp_connections login_attempts whisper_messages talkx_templates email_threads email_messages email_attachments; do
  recusa "o app nao apaga em $t" "$(como "$admin" "DELETE FROM public.$t;")" 'permission denied'
done

# Mensagem
g="$(grupo obra)"; m="$(mensagem "$g")"
recusa 'colega nao apaga mensagem alheia' "$(como "$beto" "SELECT public.soft_delete_team_message('$m');")" 'not_found_or_not_author'
como "$ana" "SELECT public.soft_delete_team_message('$m');" >/dev/null
eq 'autor apaga mensagem de 5 dias: some o texto, fica a marca, sem "editada"' \
  "$(val "SELECT concat_ws('|', content, message_type, media_path IS NULL, deleted_at IS NOT NULL, is_edited) FROM public.team_messages WHERE id='$m'")" 'Mensagem apagada|text|t|t|f'
eq 'o original fica guardado inteiro' "$(val "SELECT content||'|'||media_path FROM public.team_messages_apagadas WHERE message_id='$m'")" 'segredo da obra|x/y.png'
eq 'so administrador le o original' "$(como "$admin" 'SELECT count(*) FROM public.team_messages_apagadas;')|$(como "$ana" 'SELECT count(*) FROM public.team_messages_apagadas;')|$(como "$beto" 'SELECT count(*) FROM public.team_messages_apagadas;')" '1|0|0'
val "INSERT INTO public.team_messages(conversation_id,sender_id,content) SELECT '$g',id,'entrega dia 10' FROM public.profiles WHERE user_id='$ana'" >/dev/null
como "$ana" "UPDATE public.team_messages SET content='entrega dia 12' WHERE content='entrega dia 10';" >/dev/null
eq 'editar no chat interno guarda o que estava escrito' "$(val "SELECT motivo||'|'||content FROM public.team_messages_apagadas WHERE motivo='editada'")" 'editada|entrega dia 10'
val "ALTER TABLE public.team_messages ALTER COLUMN sender_id DROP NOT NULL; INSERT INTO public.team_messages(id,conversation_id,content) VALUES ('b0000000-0000-0000-0000-000000000001','$g','aviso do sistema')" >/dev/null
recusa 'aviso sem remetente nao se apaga' "$(como "$ana" "SELECT public.soft_delete_team_message('b0000000-0000-0000-0000-000000000001');")" 'not_found_or_not_author'
val "DELETE FROM public.team_messages WHERE id='b0000000-0000-0000-0000-000000000001'; DELETE FROM public.team_messages_apagadas WHERE motivo='editada'; DELETE FROM public.team_messages WHERE content='entrega dia 12'" >/dev/null
recusa 'mensagem apagada nao volta pela API' "$(como "$ana" "UPDATE public.team_messages SET deleted_at=NULL WHERE id='$m';")" 'only_via_rpc'
val "UPDATE public.team_messages SET created_at=now() WHERE id='$m'" >/dev/null
recusa 'mensagem apagada nao se edita' "$(como "$ana" "UPDATE public.team_messages SET content='x' WHERE id='$m';")" 'only_via_rpc'
eq 'repetir nao duplica' "$(como "$ana" "SELECT public.soft_delete_team_message('$m')->>'already_deleted';")" 'true'

# Grupo
recusa 'membro comum nao arquiva' "$(como "$beto" "SELECT public.archive_team_conversation('$g');")" 'not_authorized'
recusa 'arquivar direto pela API e recusado' "$(como "$ana" "UPDATE public.team_conversations SET archived_at=now() WHERE id='$g';")" 'only_via_rpc'
eq 'grupo aparece na lista dos dois' "$(como "$ana" 'SELECT count(*) FROM public.get_team_inbox();')$(como "$beto" 'SELECT count(*) FROM public.get_team_inbox();')" '11'
eq 'grupo ativo com mensagem nova soma no contador' "$(como "$beto" 'SELECT count(*) FROM public.get_team_unread_counts();')" '1'
como "$ana" "SELECT public.archive_team_conversation('$g');" >/dev/null
eq 'arquivado sai da lista dos dois' "$(como "$ana" 'SELECT count(*) FROM public.get_team_inbox();')$(como "$beto" 'SELECT count(*) FROM public.get_team_inbox();')" '00'
eq 'grupo arquivado nao soma no contador de nao lidas' "$(como "$beto" 'SELECT count(*) FROM public.get_team_unread_counts();')" '0'
eq 'as mensagens continuam' "$(val "SELECT count(*) FROM public.team_messages WHERE conversation_id='$g'")" '1'
como "$admin" "SELECT public.archive_team_conversation('$g', false);" >/dev/null
eq 'administrador devolve o grupo' "$(como "$beto" 'SELECT count(*) FROM public.get_team_inbox();')" '1'
como "$beto" "SELECT public.leave_team_group('$g');" >/dev/null; como "$ana" "SELECT public.leave_team_group('$g');" >/dev/null
eq 'ultimo a sair arquiva o grupo com o historico' "$(val "SELECT (archived_at IS NOT NULL)||'|'||(SELECT count(*) FROM public.team_messages WHERE conversation_id='$g') FROM public.team_conversations WHERE id='$g'")" 'true|1'

# Atendimento: apagar guarda o original, so administrador le
me="$(val "INSERT INTO public.messages(sender,message_type,content,caption,transcription,media_url) VALUES ('contact','audio','quero 500 canecas','legenda','fala','https://x/storage/v1/object/public/whatsapp-media/c1/audio.ogg') RETURNING id")"
como "$ana" "UPDATE public.messages SET status='read' WHERE id='$me';" >/dev/null
eq 'mudar so o status nao guarda versao' "$(val "SELECT count(*) FROM public.messages_apagadas")" '0'
como "$ana" "UPDATE public.messages SET is_deleted=true, content='[Mensagem apagada]' WHERE id='$me';" >/dev/null
eq 'apagada: na conversa fica so a marca' "$(val "SELECT concat_ws('|', content, caption, transcription, media_url, is_deleted) FROM public.messages WHERE id='$me'")" '[Mensagem apagada]|t'
eq 'o original do atendimento fica guardado inteiro' "$(val "SELECT concat_ws('|', motivo, sender, content, caption, transcription, right(media_url,9), alterada_por='$ana') FROM public.messages_apagadas WHERE message_id='$me'")" 'apagada|contact|quero 500 canecas|legenda|fala|audio.ogg|t'
eq 'so administrador le o original do atendimento' "$(como "$admin" 'SELECT count(*) FROM public.messages_apagadas;')|$(como "$ana" 'SELECT count(*) FROM public.messages_apagadas;')" '1|0'
recusa 'o app nao grava no guardado' "$(como "$admin" "INSERT INTO public.messages_apagadas(message_id,motivo) VALUES ('$me','apagada');")" 'permission denied'
me2="$(val "INSERT INTO public.messages(sender,content) VALUES ('agent','R\$ 10') RETURNING id")"
como "$ana" "UPDATE public.messages SET content='R\$ 12' WHERE id='$me2';" >/dev/null
eq 'mensagem editada guarda a versao anterior' "$(val "SELECT motivo||'|'||content FROM public.messages_apagadas WHERE message_id='$me2'")" 'editada|R$ 10'

# E-mail: apagar vira arquivar, em qualquer porta
servidor() { psql_test <<SQL
BEGIN;
SET LOCAL ROLE service_role;
$1
COMMIT;
SQL
}
ct="$(val "INSERT INTO public.gmail_accounts(user_id,email_address,is_active) VALUES ('$ana','ana@x.y',false) RETURNING id")"
th="$(val "INSERT INTO public.email_threads(gmail_account_id,subject) VALUES ('$ct','obra') RETURNING id")"
val "INSERT INTO public.email_messages(gmail_account_id,thread_id,gmail_message_id) VALUES ('$ct','$th','g1'),('$ct','$th','g2'); INSERT INTO public.email_attachments(email_message_id) SELECT id FROM public.email_messages" >/dev/null
visivel() { como "$ana" "SELECT (SELECT count(*) FROM public.email_threads)||'|'||(SELECT count(*) FROM public.email_messages);"; }
servidor "DELETE FROM public.email_messages WHERE gmail_message_id='g1';" >/dev/null
recusa 'o dono da conta nao reescreve o e-mail' "$(como "$ana" "UPDATE public.email_messages SET is_read=true;")" 'permission denied'
recusa 'nem a conversa de e-mail' "$(como "$ana" "UPDATE public.email_threads SET subject='x';")" 'permission denied'
eq 'sincronizacao: o e-mail apagado no Gmail sai da tela e fica no banco' "$(visivel)/$(val "SELECT count(*) FROM public.email_messages")" '1|1/2'
servidor "DELETE FROM public.email_messages WHERE gmail_message_id='g2';" >/dev/null
eq 'sem e-mail na tela, a conversa tambem sai, com os anexos guardados' "$(visivel)/$(val "SELECT (SELECT count(*) FROM public.email_threads)||'|'||(SELECT count(*) FROM public.email_attachments)")" '0|0/1|2'
servidor "INSERT INTO public.email_messages(gmail_account_id,thread_id,gmail_message_id,is_read) VALUES ('$ct','$th','g2',true) ON CONFLICT (gmail_message_id) DO UPDATE SET is_read=excluded.is_read;" >/dev/null
eq 'se o Gmail manda de novo, e-mail e conversa voltam' "$(visivel)" '1|1'
recusa 'so administrador limpa conta desligada' "$(como "$ana" "SELECT public.purge_gmail_account_data('$ct','ana@x.y');")" 'admin_required'
eq 'limpar conta conta o que arquivou' "$(como "$admin" "SELECT public.purge_gmail_account_data('$ct','ana@x.y')->'deleted'->>'email_messages';")" '1'
eq 'limpar conta nao apaga linha' "$(visivel)/$(val "SELECT (SELECT count(*) FROM public.email_threads)||'|'||(SELECT count(*) FROM public.email_messages)||'|'||(SELECT count(*) FROM public.email_attachments)")" '0|0/1|2|2'
if servidor "DELETE FROM public.gmail_accounts WHERE id='$ct';" >/dev/null 2>&1; then fail 'a conta com e-mails foi apagada'; fi
ok 'conta com e-mails nao se apaga'

# Conexao: o servidor apaga e ela fica; removida nao religa
cx="$(val "INSERT INTO public.whatsapp_connections(status,is_default) VALUES ('connected',true) RETURNING id")"
servidor "DELETE FROM public.whatsapp_connections WHERE id='$cx'; UPDATE public.whatsapp_connections SET status='connected', is_default=true WHERE id='$cx';" >/dev/null
eq 'conexao excluida pelo servidor fica, removida e desligada' "$(val "SELECT concat_ws('|', status, is_default, removed_at IS NOT NULL, removed_reason) FROM public.whatsapp_connections WHERE id='$cx'")" 'disconnected|f|t|excluida pelo servidor'

# Nota arquivada fica como estava
nt="$(val "INSERT INTO public.contact_notes(author_id,content) SELECT id,'prefere boleto' FROM public.profiles WHERE user_id='$ana' RETURNING id")"
como "$ana" "UPDATE public.contact_notes SET deleted_at=now() WHERE id='$nt';" >/dev/null
recusa 'nota arquivada nao se reescreve' "$(como "$ana" "UPDATE public.contact_notes SET content='.' WHERE id='$nt';")" 'archival is final'
recusa 'nota arquivada nao volta pela API' "$(como "$ana" "UPDATE public.contact_notes SET deleted_at=NULL WHERE id='$nt';")" 'archival is final'

# Midia: so quem enviou ou administrador
f="$(val "INSERT INTO public.stickers(name,uploaded_by) VALUES ('f','$ana') RETURNING id")"
recusa 'colega nao arquiva figurinha alheia' "$(como "$beto" "SELECT public.archive_media_item('stickers','$f');")" 'not_authorized'
como "$ana" "SELECT public.archive_media_item('stickers','$f');" >/dev/null
eq 'quem enviou arquiva e fica registrado' "$(val "SELECT (archived_at IS NOT NULL)||'|'||(archived_by='$ana') FROM public.stickers WHERE id='$f'")" 'true|true'

# Arquivo: o que uma linha ainda cita nao sai do armazenamento
val "INSERT INTO storage.objects(bucket_id,name) VALUES ('whatsapp-media','c1/foto da obra.jpg'),('whatsapp-media','c1/cancelada.jpg'),('stickers','u/f.png'),('team-chat-files','x/y.png'),('avatars','u/antigo.png')" >/dev/null
val "INSERT INTO public.messages(media_url) VALUES ('https://x/storage/v1/object/public/whatsapp-media/c1/foto%20da%20obra.jpg'); UPDATE public.stickers SET image_url='https://x/storage/v1/object/public/stickers/u/f.png' WHERE id='$f'" >/dev/null
val "INSERT INTO storage.objects(bucket_id,name) VALUES ('whatsapp-media','c1/audio.ogg')" >/dev/null
eq 'arquivo em uso nao se move nem se sobrescreve; o solto sim' "$(como "$ana" "WITH m AS (UPDATE storage.objects SET name=name||'.x' WHERE bucket_id IN ('whatsapp-media','stickers','team-chat-files') RETURNING name) SELECT string_agg(name, ',') FROM m;")" 'c1/cancelada.jpg.x'
como "$ana" "DELETE FROM storage.objects;" >/dev/null
eq 'so sai arquivo que ninguem cita (e avatar trocado)' "$(val "SELECT string_agg(name, ',' ORDER BY name) FROM storage.objects")" 'c1/audio.ogg,c1/foto da obra.jpg,u/f.png,x/y.png'

# Login: destravar zera e registra
val "INSERT INTO public.login_attempts(email,attempt_count,locked_until) VALUES ('p@q.r',7,now()+interval '1 hour')" >/dev/null
recusa 'atendente nao destrava' "$(como "$ana" "SELECT public.admin_unlock_login('p@q.r');")" 'admin_required'
como "$admin" "SELECT public.admin_unlock_login('P@q.r');" >/dev/null
eq 'destravar zera o contador e guarda a linha' "$(val "SELECT concat_ws('|',attempt_count,locked_until IS NULL,cleared_reason) FROM public.login_attempts WHERE email='p@q.r'")" '0|t|admin_unlock'

eq 'nenhuma funcao nova com privilegio de dono fica aberta a visitante' "$(val "SELECT coalesce(string_agg(p.proname, ','), '') FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.prosecdef AND has_function_privilege('anon', p.oid, 'EXECUTE') AND p.proname NOT IN ('current_profile_id','get_profile_id_for_user','is_admin','is_admin_or_supervisor')")" ''

antes="$(val "SELECT md5(string_agg(pg_get_functiondef(p.oid),'' ORDER BY p.oid::regprocedure::text)) FROM pg_proc p WHERE pronamespace='public'::regnamespace")"
psql_test < "$sql_dir/partes.sql" >/dev/null 2>&1 || fail 'o lote nao reaplica'
eq 'reaplicar nao muda nada' "$(val "SELECT md5(string_agg(pg_get_functiondef(p.oid),'' ORDER BY p.oid::regprocedure::text)) FROM pg_proc p WHERE pronamespace='public'::regnamespace")" "$antes"
printf '[OK] excluir vira arquivar: tudo conferido\n'
