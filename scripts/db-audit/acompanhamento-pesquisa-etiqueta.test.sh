#!/usr/bin/env bash
# Contrato do que acontece depois do encerramento e da etiqueta posta por pessoa (20261229113000):
#   - a sequencia de acompanhamento comeca quando encerra quem atende, uma rotina ou uma automacao;
#   - spam, duplicada, transferida, sem resposta e inatividade nao comecam sequencia nem pesquisa;
#   - a pesquisa de satisfacao so sai quando uma pessoa resolveu;
#   - falha na sequencia nao impede o encerramento e avisa quem encerrou;
#   - etiqueta posta por pessoa dispara so a automacao dela, executada pelo servidor, e a falha avisa a pessoa.
# E, com a 20261229130000: automacao uma vez por conversa, sem repetir mensagem, e notificacao que chega.
# Tabelas e papeis abaixo sao o minimo que as funcoes leem e gravam; as funcoes vem da migration,
# menos close_conversation_atomic, que aqui so grava o encerramento com o autor da sessao, e run_automations,
# recortada da migration em que esta vigente.
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261229113000_acompanhamento_pesquisa_e_automacao_por_etiqueta.sql"
por_conversa="$repo_root/supabase/migrations/20261229130000_automacao_uma_vez_por_conversa.sql"
postgres_image="${ENCERRAMENTO_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-encerramento-test-$$"
cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-encerramento-test-[0-9]+$ ]]; then docker rm -f -v "$container_name" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT INT TERM
fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
psql_in() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 --set=client_min_messages=error -U postgres -d postgres "$@" 2>>/tmp/pall.err; }

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null
ready=0
for _ in $(seq 1 90); do
  if docker exec "$container_name" pg_isready -q -h 127.0.0.1 -U postgres; then ready=1; break; fi
  sleep 1
done
(( ready == 1 )) || fail 'PostgreSQL nao ficou pronto'

psql_in <<'SQL'
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.role', true), '') $$;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
INSERT INTO auth.users VALUES ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');
CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid UNIQUE, name text);
CREATE TABLE public.queues (id uuid PRIMARY KEY, name text);
CREATE TABLE public.contacts (id uuid PRIMARY KEY, name text, phone text UNIQUE, assigned_to uuid, queue_id uuid, deleted_at timestamptz, tags text[], whatsapp_connection_id uuid, conversation_status text DEFAULT 'open', updated_at timestamptz);
CREATE TABLE public.user_roles (user_id uuid, role text);
CREATE TABLE public.conversation_closures (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid, closed_by uuid, close_reason text, created_at timestamptz DEFAULT now());
CREATE TABLE public.followup_sequences (id uuid PRIMARY KEY, name text, trigger_event text, is_active boolean);
CREATE TABLE public.followup_steps (sequence_id uuid, step_order int, delay_hours int, is_active boolean);
CREATE TABLE public.followup_executions (sequence_id uuid, contact_id uuid, current_step int, status text, started_at timestamptz, next_step_at timestamptz);
CREATE TABLE public.csat_auto_config (id uuid DEFAULT gen_random_uuid(), is_enabled boolean, delay_minutes int, message_template text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE public.csat_surveys (contact_id uuid, agent_id uuid, conversation_id uuid UNIQUE, conversation_resolved_at timestamptz, status text, send_at timestamptz, message_text text);
CREATE TABLE public.automations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, is_active boolean, trigger_type text, trigger_config jsonb, actions jsonb, last_triggered_at timestamptz, trigger_count int DEFAULT 0, created_at timestamptz DEFAULT now());
CREATE TABLE public.messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid, whatsapp_connection_id uuid, sender text, content text, message_type text, status text, client_message_id uuid);
CREATE TABLE public.automation_executions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), automation_id uuid, contact_id uuid, trigger_type text, event_key text, matched_keyword text, actions_planned jsonb, actions_applied jsonb, actions_skipped jsonb, created_at timestamptz DEFAULT now(), UNIQUE (automation_id, event_key));
CREATE TABLE public.notifications (user_id uuid, title text, message text, type text, metadata jsonb, dedupe_key text);
CREATE UNIQUE INDEX ux_notifications_user_dedupe_key ON public.notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE FUNCTION public.run_automation_time_inactive() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION public.run_automation_time_inactive_tick() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
REVOKE ALL ON FUNCTION public.run_automation_time_inactive_tick() FROM PUBLIC;
CREATE FUNCTION public.close_conversation_atomic(p_contact_id uuid, p_operation_id uuid, p_reason text, p_outcome text, p_class text, p_notes text)
RETURNS void LANGUAGE sql SECURITY DEFINER AS $$
  INSERT INTO public.conversation_closures (contact_id, closed_by, close_reason)
  VALUES (p_contact_id, (SELECT id FROM public.profiles WHERE user_id = auth.uid()), p_reason);
  UPDATE public.contacts SET conversation_status = 'resolved' WHERE id = p_contact_id $$;
CREATE FUNCTION public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
  AS $$ SELECT EXISTS (SELECT 1 FROM public.contacts c JOIN public.profiles p ON p.id = c.assigned_to WHERE c.id = _contact_id AND p.user_id = _user_id) $$;
INSERT INTO public.profiles VALUES ('aa000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Atende'),
  ('bb000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Nao atende');
INSERT INTO public.followup_sequences VALUES ('5e000000-0000-0000-0000-000000000001', 'Pos-venda', 'ticket_resolved', true);
INSERT INTO public.followup_steps VALUES ('5e000000-0000-0000-0000-000000000001', 1, 24, true);
INSERT INTO public.csat_auto_config (is_enabled, delay_minutes) VALUES (true, 5);
INSERT INTO public.user_roles VALUES ('22222222-2222-2222-2222-222222222222', 'admin');
INSERT INTO public.automations (name, is_active, trigger_type, trigger_config, actions) VALUES
  ('encerra', true, 'tag_added', '{"tag_id":"Resolvido"}', '[{"type":"close_conversation","config":{"reason":"resolved"}}]'),
  ('mensagem', true, 'tag_added', '{"tag_id":"lead"}', '[{"type":"send_message","config":{"message":"Ola"}}]'),
  ('falha', true, 'tag_added', '{"tag_id":"falha"}', '[{"type":"nao_existe","config":{}}]'),
  ('para', true, 'tag_added', '{"tag_id":"para"}', '{"nao":"e lista"}'),
  ('desligada', false, 'tag_added', '{"tag_id":"desligada"}', '[]');
SQL
# O executor real, e nao um simulado: e ele que manda a mensagem repetida.
executor="$repo_root/supabase/migrations/20261205170000_l05_l06_executores_automacao_followup.sql"
awk '/^CREATE OR REPLACE FUNCTION public\.run_automations\(/ { dentro = 1 } dentro { print } dentro && /^\$(function)?\$;/ { exit }' "$executor" | psql_in
psql_in < "$migration"
psql_in < "$migration" # reaplicavel
psql_in <<'SQL'
CREATE TRIGGER trg_enroll_followup_on_close AFTER INSERT ON public.conversation_closures FOR EACH ROW EXECUTE FUNCTION public.trg_enroll_followup_on_close();
CREATE TRIGGER trg_enqueue_csat_on_closure AFTER INSERT ON public.conversation_closures FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_csat_on_closure();
CREATE TRIGGER trg_run_automations_on_tag_added AFTER UPDATE OF tags ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.trg_run_automations_on_tag_added();
CREATE FUNCTION public.etiqueta(p_uid text, p_role text, p_tag text, p_tira boolean) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v_c uuid := gen_random_uuid(); v_fila int;
BEGIN
  INSERT INTO public.contacts (id, name, phone, assigned_to) VALUES (v_c, 'Cliente', '5511' || left(replace(v_c::text, '-', ''), 7), 'aa000000-0000-0000-0000-000000000001');
  PERFORM set_config('request.jwt.claim.sub', p_uid, true), set_config('request.jwt.claim.role', p_role, true);
  UPDATE public.contacts SET tags = ARRAY[p_tag] WHERE id = v_c;
  IF p_tira THEN UPDATE public.contacts SET tags = '{}' WHERE id = v_c; END IF;
  SELECT count(*) INTO v_fila FROM public.automation_tag_events WHERE contact_id = v_c;
  PERFORM set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', '', true);
  PERFORM public.run_automation_time_inactive_tick();
  RESET ROLE;
  RETURN format('fila=%s fechada=%s autor=%s sequencia=%s pesquisa=%s aviso=%s pendente=%s', v_fila,
    (SELECT count(*) FROM public.conversation_closures WHERE contact_id = v_c), (SELECT count(closed_by) FROM public.conversation_closures WHERE contact_id = v_c),
    (SELECT count(*) FROM public.followup_executions WHERE contact_id = v_c), (SELECT count(*) FROM public.csat_surveys WHERE contact_id = v_c),
    (SELECT count(*) FROM public.notifications WHERE metadata->>'contact_id' = v_c::text AND user_id::text = p_uid),
    (SELECT count(*) FROM public.automation_tag_events WHERE contact_id = v_c AND processed_at IS NULL));
END $$;
-- Tira e poe a etiqueta de novo, antes ou depois da rotina: conta as mensagens, e nao so o historico.
CREATE FUNCTION public.repete(p_uid text, p_role text, p_quando text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v_c uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.contacts (id, name, phone, assigned_to) VALUES (v_c, 'Cliente', '5511' || left(replace(v_c::text, '-', ''), 7), 'aa000000-0000-0000-0000-000000000001');
  FOR i IN 1..2 LOOP
    PERFORM set_config('request.jwt.claim.sub', p_uid, true), set_config('request.jwt.claim.role', p_role, true);
    IF p_quando = 'antes' THEN
      -- Tirar e por antes da rotina, no mesmo comando: a pessoa fez as duas coisas, o servidor nao viu nada.
      UPDATE public.contacts SET tags = CASE WHEN tags = ARRAY['lead'] THEN '{}'::text[] ELSE ARRAY['lead'] END WHERE id = v_c;
    ELSE
      -- Por, a rotina rodar, e so entao tirar.
      UPDATE public.contacts SET tags = ARRAY['lead'] WHERE id = v_c;
      RESET ROLE;
      PERFORM set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'service_role', true);
      PERFORM public.run_automation_tag_events();
      RESET ROLE;
      UPDATE public.contacts SET tags = CASE WHEN tags = ARRAY['lead'] THEN '{}'::text[] ELSE ARRAY['lead'] END WHERE id = v_c;
    END IF;
    RESET ROLE;
    PERFORM set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'service_role', true);
    PERFORM public.run_automation_tag_events();
  END LOOP;
  RETURN format('mensagens=%s historico=%s pendente=%s', (SELECT string_agg(content, '+' ORDER BY content DESC) FROM public.messages WHERE contact_id = v_c),
    (SELECT count(*) FROM public.automation_executions WHERE contact_id = v_c), (SELECT count(*) FROM public.automation_tag_events WHERE contact_id = v_c AND processed_at IS NULL));
END $$;
-- Encerra como close_conversation_atomic grava: autor so quando ha pessoa logada.
CREATE FUNCTION public.encerra(p_uid text, p_role text, p_motivo text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v_c uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.contacts (id, name, phone, assigned_to) VALUES (v_c, 'Cliente', '5511' || left(replace(v_c::text, '-', ''), 7), 'aa000000-0000-0000-0000-000000000001');
  PERFORM set_config('request.jwt.claim.sub', p_uid, true), set_config('request.jwt.claim.role', p_role, true);
  INSERT INTO public.conversation_closures (contact_id, closed_by, close_reason)
  VALUES (v_c, (SELECT id FROM public.profiles WHERE user_id = auth.uid()), p_motivo);
  RETURN format('sequencia=%s pesquisa=%s aviso=%s fechada=%s', (SELECT count(*) FROM public.followup_executions WHERE contact_id = v_c),
    (SELECT count(*) FROM public.csat_surveys WHERE contact_id = v_c), (SELECT count(*) FROM public.notifications WHERE metadata->>'contact_id' = v_c::text),
    (SELECT count(*) FROM public.conversation_closures WHERE contact_id = v_c));
END $$;
SQL

confere() {
  # Sem pipe no lado bash: o psql roda com docker exec -i e um pipe roubaria o stdin.
  # Aviso do banco nao e resposta: fica so na linha que comeca por WARNING.
  local obtido; obtido="$(psql_in -c "$3" 2>&1 | sed -e '/^WARNING:/d' -e '/^NOTICE:/d')"
  [[ "$obtido" == "$2" ]] || fail "$1: esperado '$2', obtido '$obtido'"
  printf '[PASS] %s\n' "$1"
}

caso() { # $1=rotulo $2=pessoa $3=papel $4=motivo $5=esperado
  confere "$1" "$5" "SELECT public.encerra('$2', '$3', '$4')"
}
etiqueta() { # $1=rotulo $2=pessoa $3=papel $4=etiqueta $5=tira antes $6=esperado
  confere "$1" "$6" "SELECT public.etiqueta('$2', '$3', '$4', $5)"
}

atende=11111111-1111-1111-1111-111111111111; outra=22222222-2222-2222-2222-222222222222
caso 'quem atende resolve: sequencia e pesquisa' "$atende" authenticated resolved 'sequencia=1 pesquisa=1 aviso=0 fechada=1'
caso 'cliente resolveu sozinho: sequencia e pesquisa' "$atende" authenticated self_resolved 'sequencia=1 pesquisa=1 aviso=0 fechada=1'
caso 'automacao ou servidor resolve: sequencia, sem pesquisa' '' service_role resolved 'sequencia=1 pesquisa=0 aviso=0 fechada=1'
caso 'rotina do banco resolve: sequencia, sem pesquisa' '' '' resolved 'sequencia=1 pesquisa=0 aviso=0 fechada=1'
for motivo in spam duplicate transferred no_response inactivity; do
  caso "$motivo: nem sequencia nem pesquisa" "$atende" authenticated "$motivo" 'sequencia=0 pesquisa=0 aviso=0 fechada=1'
done
caso 'quem nao atende nao comeca a sequencia, e fica sabendo' "$outra" authenticated resolved 'sequencia=0 pesquisa=1 aviso=1 fechada=1'
etiqueta 'pessoa poe a etiqueta (outra caixa): o servidor encerra, sem autor e sem pesquisa' "$atende" authenticated resolvido false 'fila=1 fechada=1 autor=0 sequencia=1 pesquisa=0 aviso=0 pendente=0'
etiqueta 'servidor poe a etiqueta: roda na hora, sem fila' '' service_role resolvido false 'fila=0 fechada=1 autor=0 sequencia=1 pesquisa=0 aviso=0 pendente=0'
etiqueta 'etiqueta sem automacao nao dispara as outras' "$atende" authenticated vip false 'fila=0 fechada=0 autor=0 sequencia=0 pesquisa=0 aviso=0 pendente=0'
etiqueta 'servidor com etiqueta sem automacao nao dispara as outras' '' service_role vip false 'fila=0 fechada=0 autor=0 sequencia=0 pesquisa=0 aviso=0 pendente=0'
etiqueta 'automacao desligada nao entra na fila' "$atende" authenticated desligada false 'fila=0 fechada=0 autor=0 sequencia=0 pesquisa=0 aviso=0 pendente=0'
etiqueta 'etiqueta retirada antes da rotina nao dispara' "$atende" authenticated resolvido true 'fila=1 fechada=0 autor=0 sequencia=0 pesquisa=0 aviso=0 pendente=0'
etiqueta 'acao que falha avisa quem pos a etiqueta' "$atende" authenticated falha false 'fila=1 fechada=0 autor=0 sequencia=0 pesquisa=0 aviso=1 pendente=0'
etiqueta 'automacao que quebra avisa e nao trava a fila' "$atende" authenticated para false 'fila=1 fechada=0 autor=0 sequencia=0 pesquisa=0 aviso=1 pendente=0'
passos() { # $1=rotulo $2=pessoa $3=papel $4=etiqueta $5=passos $6=esperado [$7=atendente]
  confere "$1" "$6" "SELECT public.passos('$2', '$3', '$4', '$5', ${7:-'aa000000-0000-0000-0000-000000000001'})"
}
if psql_in -c "SET ROLE authenticated; SELECT public.contact_conversation_key(gen_random_uuid())" >/dev/null 2>&1; then fail 'pessoa logada nao deveria executar contact_conversation_key'; fi

confere 'por, tirar e por antes da rotina: uma mensagem so' 'mensagens=Ola historico=1 pendente=0' "SELECT public.repete('$atende', 'authenticated', 'antes')"
confere 'tirar e por depois da rotina: nao repete a mensagem' 'mensagens=Ola historico=1 pendente=0' "SELECT public.repete('$atende', 'authenticated', 'depois')"
for chamada in 'SELECT count(*) FROM public.automation_tag_events' 'SELECT public.run_automation_tag_events(1)' "SELECT public.enroll_followup_sequence(gen_random_uuid(), 'ticket_resolved')"; do
  if psql_in -c "SET ROLE authenticated; $chamada" >/dev/null 2>&1; then fail "pessoa logada nao deveria poder: $chamada"; fi
  printf '[PASS] pessoa logada nao executa: %s\n' "$chamada"
done


# --- 20261229130000: uma vez por conversa ---------------------------------------------------------------------------
psql_in < "$por_conversa"
psql_in < "$por_conversa" # reaplicavel
if ! psql_in 2>/tmp/e2.sql <<'SQL'
INSERT INTO public.automations (name, is_active, trigger_type, trigger_config, actions) VALUES
  ('despede', true, 'tag_added', '{"tag_id":"fim"}', '[{"type":"send_message","config":{"message":"Tchau"}},{"type":"close_conversation","config":{"reason":"resolved"}}]'),
  ('notifica', true, 'tag_added', '{"tag_id":"nota"}', '[{"type":"send_notification","config":{"message":"veja"}}]');
-- E = poe a etiqueta (tirando antes), F = encerra, N = cria outra automacao para a etiqueta.
CREATE FUNCTION public.passos(p_uid text, p_role text, p_tag text, p_passos text, p_atende uuid DEFAULT NULL) RETURNS text LANGUAGE plpgsql AS $funcao$
DECLARE v_c uuid := gen_random_uuid(); v_p text; i int; r record;
BEGIN
  INSERT INTO public.contacts (id, name, phone, assigned_to) VALUES (v_c, 'Cliente', '5511' || left(replace(v_c::text, '-', ''), 7), p_atende);
  -- Um passo por vez, pelo tamanho do texto: dentro da funcao o split e o FOREACH entregam tudo junto.
  FOR i IN 1..length(p_passos) LOOP
    v_p := substr(p_passos, i, 1);
    -- is_local=false: dentro da funcao o valor local nao sobrevive ao bloco seguinte.
    PERFORM set_config('request.jwt.claim.sub', p_uid, false), set_config('request.jwt.claim.role', p_role, false);
    CASE v_p
      WHEN 'E' THEN
        -- Etiqueta ja posta e tirada de novo antes da rotina: sem tirar, o gatilho nao ve etiqueta nova.
        UPDATE public.contacts SET tags = '{}'::text[] WHERE id = v_c;
        UPDATE public.contacts SET tags = CASE WHEN tags = ARRAY[p_tag] THEN '{}'::text[] ELSE ARRAY[p_tag] END WHERE id = v_c;
      WHEN 'F' THEN
        -- Um toque a cada encerramento: a conversa e identificada pelo encerramento, e no mesmo instante o
        -- desempate cai no id (aleatorio), que ora acha conversa nova, ora a antiga.
        INSERT INTO public.conversation_closures (id, contact_id, close_reason, created_at)
        VALUES (gen_random_uuid(), v_c, 'resolved', clock_timestamp() + make_interval(secs => i));
        UPDATE public.contacts SET conversation_status = 'resolved' WHERE id = v_c;
      WHEN 'R' THEN UPDATE public.contacts SET conversation_status = 'open' WHERE id = v_c;
      WHEN 'N' THEN
        INSERT INTO public.automations (name, is_active, trigger_type, trigger_config, actions)
        VALUES ('nova', true, 'tag_added', jsonb_build_object('tag_id', p_tag), '[{"type":"send_message","config":{"message":"Nova"}}]');
      ELSE
        CONTINUE; -- o split devolve um item a menos (o separador engole o ultimo); so E, F, R e N contam.
    END CASE;
    -- Servidor assume: a etiqueta posta por pessoa roda na rotina depois de sair do JWT dela.
    -- A rotina le a fila como servidor, nao na sessao de quem pos a etiqueta (a fila nao tem permissao para pessoa logada).
    RESET ROLE;
    PERFORM set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', 'service_role', false);
    PERFORM public.run_automation_tag_events();
  END LOOP;
  RESET ROLE;
  FOR r IN SELECT user_id, dedupe_key FROM public.notifications WHERE metadata->>'contact_id' = v_c::text LOOP
    RAISE NOTICE 'XXaviso user=% dedupe=%', left(r.user_id::text,8), r.dedupe_key;
    RAISE NOTICE 'XXmeta %', (SELECT string_agg(DISTINCT coalesce(metadata->>'contact_id','nulo'), ',') FROM public.notifications);
    RAISE NOTICE 'XXall %', (SELECT string_agg(DISTINCT to_char(created_at,'HH24:MI:SS.US') || '#' || left(coalesce(metadata->>'automation_id','n'),4) || '#' || coalesce(metadata->>'contact_id','nulo'), ' ; ') FROM public.notifications WHERE created_at > now() - interval '40 seconds');
    RAISE NOTICE 'XXcont %', v_c;
  END LOOP;
  RAISE NOTICE 'XXexec %', (SELECT string_agg(event_key, ' ;; ') FROM public.automation_executions WHERE contact_id = v_c);
  RAISE NOTICE 'XXchave %', public.contact_conversation_key(v_c);
  RAISE NOTICE 'XXconta %', (SELECT count(*) FROM public.notifications WHERE metadata->>'contact_id' = v_c::text);
  DELETE FROM public.automations WHERE name = 'nova';
  RETURN format('mensagens=%s avisados=%s', COALESCE((SELECT string_agg(content, '+' ORDER BY content DESC) FROM public.messages WHERE contact_id = v_c), '-'),
    COALESCE((SELECT string_agg(left(user_id::text, 1), '+' ORDER BY user_id) FROM public.notifications WHERE metadata->>'contact_id' = v_c::text), '-'));
END $funcao$;
SQL
then echo HEREDOC-FALHOU >&2; cat /tmp/e2.sql >&2; fi
passos 'mesma conversa: tirar e por de novo nao repete' "$atende" authenticated lead EE 'mensagens=Ola avisados=-'
passos 'encerrada e ainda nao reaberta: nao repete' "$atende" authenticated lead EFE 'mensagens=Ola avisados=-'
passos 'conversa seguinte do mesmo cliente: roda de novo, uma vez' "$atende" authenticated lead EFREE 'mensagens=Ola+Ola avisados=-'
passos 'automacao que manda e encerra nao repete' "$atende" authenticated fim EE 'mensagens=Tchau avisados=-'
passos 'servidor repete a etiqueta: nao repete a mensagem' '' service_role lead EE 'mensagens=Ola avisados=-'
passos 'servidor, conversa seguinte: roda de novo' '' service_role lead EFRE 'mensagens=Ola+Ola avisados=-'
passos 'automacao criada depois roda, e a antiga nao repete' '' service_role lead ENE 'mensagens=Ola+Nova avisados=-'
passos 'notificacao chega ao login de quem atende, uma vez' "$atende" authenticated nota EE 'mensagens=- avisados=1'
passos 'notificacao sem atendente vai para o administrador' '' service_role nota E 'mensagens=- avisados=2' NULL

printf '[PASS] pessoa logada nao executa contact_conversation_key\n'
confere 'mesma conversa: por de novo depois de encerrar nao repete a mensagem' 'mensagens=Tchau avisados=-' "SELECT public.passos('', 'service_role', 'fim', 'EFE')"
confere 'mesma conversa: automacao que so avisa nao repete o aviso' 'mensagens=- avisados=1' "SELECT public.passos('', 'service_role', 'nota', 'EE')"

psql_in -c 'ALTER TABLE public.followup_executions ADD CONSTRAINT quebra CHECK (false) NOT VALID'
caso 'a sequencia quebra: a conversa fecha e quem encerrou e avisado' "$atende" authenticated resolved 'sequencia=0 pesquisa=1 aviso=1 fechada=1'

printf '\n[OK] contrato de acompanhamento, pesquisa e automacao por etiqueta verificado\n'
