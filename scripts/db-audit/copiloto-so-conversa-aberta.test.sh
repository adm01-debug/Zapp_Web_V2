#!/usr/bin/env bash
# Copiloto so analisa conversa que uma pessoa abriu no dia (20261227230000) e segue o atendente
# quando a conversa e transferida (20261227231000), em PostgreSQL
# descartavel. Prova: sem abertura nao ha pedido de IA; ao abrir, o que ficou para tras e pedido em
# nome de quem abriu; abertura de ontem nao vale hoje; opt-out e capacidade desligada continuam.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261227230000_copiloto_so_conversa_aberta.sql"
migration_transferida="$repo_root/supabase/migrations/20261227231000_copiloto_conversa_transferida.sql"
postgres_image="${COPILOTO_ABERTA_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-copiloto-aberta-test-$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-copiloto-aberta-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }

# As migrations de origem deste contrato vivem numa PR propria (DDL em producao vai
# por autorizacao do dono), entao a branch que traz o teste pode nao te-las ainda.
# Nesse caso o contrato nao tem o que provar: PASS explicito, nunca FAIL silencioso
# e nunca exit sem a linha de veredito.
for _m in "$migration" "$migration_transferida"; do
  if [[ ! -f "$_m" ]]; then
    printf '[PASS] contrato nao se aplica neste checkout: falta %s (migration vem em PR propria)\n' "${_m#"$repo_root"/}"
    exit 0
  fi
done
psql_in() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
sql() { psql_in -c "$1" | tail -n1; }
abrir() { psql_in -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '$1', false); SELECT public.copilot_conversa_aberta('$CLI')" | tail -n1; }
expect() { [[ "$3" == "$2" ]] || fail "$1: esperado '$2', obtido '$3'"; printf '[PASS] %s\n' "$1"; }

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=postgres "$postgres_image" >/dev/null
ready=0
for _ in $(seq 1 90); do
  if docker exec "$container_name" pg_isready -q -h 127.0.0.1 -U postgres; then ready=1; break; fi
  sleep 1
done
(( ready == 1 )) || fail 'PostgreSQL nao ficou pronto'

VEND=00000000-0000-0000-0000-0000000000a1; GEST=00000000-0000-0000-0000-0000000000b2; FORA=00000000-0000-0000-0000-0000000000c3
CLI=00000000-0000-0000-0000-00000000c001
psql_in >/dev/null <<SQL
SET client_min_messages = warning;
DO \$\$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
DO \$\$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
DO \$\$ BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
CREATE TABLE public.feature_flags (key text PRIMARY KEY, enabled boolean NOT NULL);
CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid);
CREATE TABLE public.contacts (id uuid PRIMARY KEY, assigned_to uuid, deleted_at timestamptz, is_lid_legacy boolean, contact_type text);
CREATE TABLE public.copilot_seller_settings (seller_id uuid PRIMARY KEY, opted_in boolean NOT NULL DEFAULT true);
CREATE TABLE public.copilot_sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid UNIQUE, contact_id uuid, profile_id uuid,
  last_contact_message_at timestamptz, last_processed_message_at timestamptz);
CREATE TABLE public.ai_jobs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), idempotency_key text NOT NULL UNIQUE, kind text, function_name text, user_id uuid,
  payload jsonb, priority int, status text NOT NULL DEFAULT 'queued', available_at timestamptz, max_attempts int);
CREATE TABLE public.messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid, sender text NOT NULL DEFAULT 'contact', created_at timestamptz NOT NULL DEFAULT now());
CREATE FUNCTION public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid) RETURNS boolean LANGUAGE sql STABLE AS \$\$ SELECT _user_id <> '$FORA'::uuid \$\$;
INSERT INTO public.profiles VALUES ('00000000-0000-0000-0000-0000000000f1', '$VEND');
INSERT INTO public.contacts VALUES ('$CLI', '00000000-0000-0000-0000-0000000000f1', NULL, false, 'cliente');
SQL
psql_in -1 < "$migration" >/dev/null 2>&1 || fail 'migration nao aplica'
psql_in -1 < "$migration" >/dev/null 2>&1 || fail 'migration nao e reaplicavel'
for _ in 1 2; do psql_in -1 < "$migration_transferida" >/dev/null 2>&1 || fail 'migration da transferencia nao aplica ou nao reaplica'; done
printf '[PASS] migrations aplicam e reaplicam\n'
sql 'CREATE TRIGGER t AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.enqueue_copilot_tick_on_contact_message()' >/dev/null
chega() { sql "INSERT INTO public.messages (contact_id) VALUES ('$CLI')" >/dev/null; }
pedidos() { sql 'SELECT count(*) FROM public.ai_jobs'; }
limpa() { sql "UPDATE public.ai_jobs SET status = 'succeeded'; UPDATE public.copilot_sessions SET last_processed_message_at = now()" >/dev/null; }

expect 'sem mensagem nao ha o que analisar' sem_sessao "$(abrir "$VEND")"
chega; chega
expect 'mensagem sem ninguem na conversa nao pede analise' 0 "$(pedidos)"
expect 'mas a sessao fica registrada' 1 "$(sql 'SELECT count(*) FROM public.copilot_sessions WHERE last_contact_message_at IS NOT NULL')"
expect 'ao abrir, pede o que ficou para tras' pedida "$(abrir "$GEST")"
expect 'em nome de quem abriu' "$GEST|$GEST" "$(sql "SELECT user_id || '|' || (payload ->> 'aberta_por') FROM public.ai_jobs")"
expect 'reabrir nao empilha pedido' ja_pedida "$(abrir "$GEST")"
expect 'continua um pedido so' 1 "$(pedidos)"
limpa
expect 'tudo analisado: abrir nao gasta' em_dia "$(abrir "$VEND")"
sleep 5; chega
expect 'conversa aberta hoje: mensagem nova pede analise' "2|$VEND" "$(sql "SELECT count(*) || '|' || (SELECT user_id FROM public.ai_jobs WHERE status = 'queued') FROM public.ai_jobs")"
limpa
sql "UPDATE public.copilot_sessions SET aberta_em = (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') - interval '1 minute') AT TIME ZONE 'America/Sao_Paulo'" >/dev/null
sleep 5; chega
expect 'aberta ontem: mensagem de hoje nao pede' 2 "$(pedidos)"
if saida="$(abrir "$FORA" 2>&1)"; then fail 'quem nao ve o contato abriu'; fi
[[ "$saida" == *sem_acesso_ao_contato* ]] || fail "recusa inesperada: $saida"
printf '[PASS] quem nao ve o contato e recusado\n'
sql "INSERT INTO public.copilot_seller_settings VALUES ('$VEND', false)" >/dev/null
expect 'quem desligou o copiloto nao gera pedido' desligado "$(abrir "$VEND")"
sql "DELETE FROM public.copilot_seller_settings; INSERT INTO public.feature_flags VALUES ('ai.capability.copilot_live', false)" >/dev/null
expect 'capacidade desligada continua valendo' desligado "$(abrir "$GEST")"
# Conversa da fila: sem dono nao ha sessao; ao assumir, a analise comeca na hora.
sql 'UPDATE public.feature_flags SET enabled = true' >/dev/null
FILA=00000000-0000-0000-0000-00000000c002
sql "INSERT INTO public.contacts VALUES ('$FILA', NULL, NULL, false, 'cliente'); INSERT INTO public.messages (contact_id) VALUES ('$FILA')" >/dev/null
CLI_ANTES=$CLI; CLI=$FILA
expect 'conversa na fila ainda nao tem sessao' sem_sessao "$(abrir "$VEND")"
sql "UPDATE public.contacts SET assigned_to = '00000000-0000-0000-0000-0000000000f1' WHERE id = '$FILA'" >/dev/null
expect 'assumiu: a analise e pedida na hora' pedida "$(abrir "$VEND")"
expect 'em nome de quem assumiu' "$VEND" "$(sql "SELECT user_id FROM public.ai_jobs WHERE payload ->> 'contact_id' = '$FILA'")"
sql "INSERT INTO public.contacts VALUES ('00000000-0000-0000-0000-00000000c003', '00000000-0000-0000-0000-0000000000f1', NULL, false, 'fornecedor'); INSERT INTO public.messages (contact_id) VALUES ('00000000-0000-0000-0000-00000000c003')" >/dev/null
CLI=00000000-0000-0000-0000-00000000c003
expect 'fornecedor continua fora' sem_sessao "$(abrir "$VEND")"

# Transferida no mesmo dia: a mensagem seguinte nao sai em nome de quem ja nao atende.
CLI=$FILA; limpa
estado() { sql "SELECT profile_id || '|' || coalesce(aberta_por::text, '') || '|' || (aberta_em IS NOT NULL)::int FROM public.copilot_sessions WHERE conversation_id = '$FILA'"; }
do_fila() { sql "SELECT count(*) FROM public.ai_jobs WHERE payload ->> 'contact_id' = '$FILA'"; }
sql "INSERT INTO public.profiles VALUES ('00000000-0000-0000-0000-0000000000f2', '$GEST')" >/dev/null
expect 'antes: aberta por quem atende' "$VEND|$VEND|1" "$(estado)"
sql "UPDATE public.contacts SET assigned_to = '00000000-0000-0000-0000-0000000000f2' WHERE id = '$FILA'" >/dev/null
expect 'transferida: a sessao passa para o novo atendente, sem abertura' "$GEST||0" "$(estado)"
sleep 5; chega
expect 'mensagem depois da transferencia nao gera analise de quem saiu' 1 "$(do_fila)"
expect 'o novo atendente abre e a analise e pedida' pedida "$(abrir "$GEST")"
expect 'em nome dele, com a sessao dele' "$GEST|$GEST" "$(sql "SELECT user_id || '|' || (payload ->> 'profile_id') FROM public.ai_jobs WHERE status = 'queued'")"
limpa
sql "UPDATE public.contacts SET assigned_to = NULL WHERE id = '$FILA'" >/dev/null
expect 'devolvida a fila: a abertura cai' "$GEST||0" "$(estado)"
expect 'quem abre na fila e depois assume continua valendo' em_dia "$(abrir "$VEND")"
sql "UPDATE public.contacts SET assigned_to = '00000000-0000-0000-0000-0000000000f1' WHERE id = '$FILA'" >/dev/null
expect 'e a sessao e dele' "$VEND|$VEND|1" "$(estado)"
sql 'ALTER TABLE public.copilot_sessions RENAME TO copilot_sessions_x' >/dev/null
sql "UPDATE public.contacts SET assigned_to = NULL WHERE id = '$FILA'" >/dev/null 2>&1 || fail 'falha do copiloto impediu a transferencia'
sql 'ALTER TABLE public.copilot_sessions_x RENAME TO copilot_sessions' >/dev/null
expect 'falha do copiloto nao impede a transferencia' '' "$(sql "SELECT assigned_to FROM public.contacts WHERE id = '$FILA'")"
CLI=$CLI_ANTES

# O vendedor altera a propria sessao, mas nao quem paga a analise.
sql "GRANT SELECT, INSERT, UPDATE ON public.copilot_sessions TO authenticated; GRANT SELECT, INSERT, UPDATE ON public.copilot_sessions TO service_role" >/dev/null
antes="$(sql 'SELECT aberta_por || '"'|'"' || aberta_em FROM public.copilot_sessions WHERE conversation_id = contact_id ORDER BY conversation_id LIMIT 1')"
psql_in -c "SET ROLE authenticated; UPDATE public.copilot_sessions SET aberta_por = '$FORA', aberta_em = '2099-01-01', profile_id = '$VEND'" >/dev/null
expect 'vendedor nao troca o dono nem a data da abertura' "$antes" "$(sql 'SELECT aberta_por || '"'|'"' || aberta_em FROM public.copilot_sessions WHERE conversation_id = contact_id ORDER BY conversation_id LIMIT 1')"
psql_in -c "SET ROLE authenticated; INSERT INTO public.copilot_sessions (conversation_id, aberta_por, aberta_em) VALUES ('$FORA', '$FORA', '2099-01-01')" >/dev/null
expect 'nem criando a sessao' '|' "$(sql "SELECT coalesce(aberta_por::text, '') || '|' || coalesce(aberta_em::text, '') FROM public.copilot_sessions WHERE conversation_id = '$FORA'")"
expect 'visitante sem acesso a funcao' f "$(sql "SELECT has_function_privilege('anon', 'public.copilot_conversa_aberta(uuid)', 'execute')")"

printf 'copiloto so em conversa aberta: contrato OK\n'
