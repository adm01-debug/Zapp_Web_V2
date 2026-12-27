-- envio_agendadas_automacoes — prova da saída pelo servidor de agendadas e automações
-- (migration 20261227061000_envio_agendadas_automacoes_pelo_servidor.sql).
--
-- O QUE PROVA:
--   1) agendada vencida vira mensagem 'sending' com agent_id e fica 'sending' (não 'sent');
--      só vira 'sent' na conclusão do contrato que a edge usa; o despacho não a repete;
--   2) mídia sai com legenda; recusa vira 'failed' na agendada; atraso > 15 min expira;
--   3) a varredura marca 'failed' a que nunca foi despachada e não toca na ambígua;
--   4) o tick só chama a edge quando há o que entregar, com {"fila":"envios"};
--   5) tag adicionada pela tela dispara só a automação daquela tag, uma única vez;
--   6) contato bloqueado, sem consentimento ou suprimido não recebe envio automático;
--   7) mensagem antiga do cliente (histórico) não dispara automação; nova dispara;
--   8) ACL fechada para anon/authenticated;
--   9) agendada para contato bloqueado não entra na fila;
--   10) com duas automações de inatividade, cada uma só dispara no próprio tempo;
--   11) 'send_notification' grava o aviso para o responsável (ou admin/supervisor quando
--       não há responsável) e o mesmo aviso não se repete;
--   12) 'close_conversation' sem motivo encerra como 'resolved' ('inactivity' no gatilho
--       de tempo parado).
--
-- COMO RODA (banco LOCAL/descartável, nunca produção):
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/envio_agendadas_automacoes.sql
-- Termina em ROLLBACK.

\set ON_ERROR_STOP on

BEGIN;

-- A imagem local traz auth.uid()/auth.role() antigos; o despacho troca request.jwt.claims,
-- que as versões de produção também leem.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                  nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
$$;

-- O replay local cria as funções como supabase_admin; em produção o dono é postgres.
DO $$
DECLARE v_fn regprocedure;
BEGIN
  FOR v_fn IN
    SELECT p.oid::regprocedure FROM pg_proc p
     WHERE p.pronamespace = 'public'::regnamespace
       AND p.proname IN (
         'dispatch_scheduled_messages', 'enqueue_outbound_message', 'resolve_outbound_whatsapp_connection',
         'sync_scheduled_message_delivery', 'run_outbound_dispatch_tick', 'list_pending_automation_sends',
         'sweep_stuck_outbound_messages', 'run_automations', 'automation_trigger_matches',
         'trg_run_automations_on_inbound', 'trg_run_automations_on_tag_added',
         'talkx_recipient_is_suppressed', 'run_automation_time_inactive', 'claim_outbound_message', 'mark_outbound_post_started',
         'complete_outbound_message', 'fail_outbound_message', 'log_message_attempt')
  LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', v_fn);
  END LOOP;
END $$;

SET LOCAL session_replication_role = replica;
INSERT INTO auth.users (id) VALUES ('e1000000-0000-0000-0000-0000000000a1') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, user_id, name, job_title, is_active) VALUES
  ('e2000000-0000-0000-0000-0000000000a1', 'e1000000-0000-0000-0000-0000000000a1', 'Marta Lima', 'Vendas', true);
INSERT INTO public.user_roles (user_id, role) VALUES ('e1000000-0000-0000-0000-0000000000a1', 'admin');
INSERT INTO public.whatsapp_connections (id, name, phone_number, status, instance_id, created_by) VALUES
  ('e3000000-0000-0000-0000-0000000000a1', 'Teste', '5511900000001', 'connected', 'INST_ENVIOS', 'e2000000-0000-0000-0000-0000000000a1');
INSERT INTO public.contacts (id, name, phone, conversation_status, consent_status, whatsapp_connection_id, assigned_to) VALUES
  ('e4000000-0000-0000-0000-0000000000a1', 'Ana', '5511988880001', 'open', 'unknown', 'e3000000-0000-0000-0000-0000000000a1', 'e2000000-0000-0000-0000-0000000000a1'),
  ('e4000000-0000-0000-0000-0000000000a2', 'Bia', '5511988880002', 'open', 'revoked', 'e3000000-0000-0000-0000-0000000000a1', 'e2000000-0000-0000-0000-0000000000a1'),
  ('e4000000-0000-0000-0000-0000000000a3', 'Caio', '+55 (11) 98888-0003', 'open', 'unknown', 'e3000000-0000-0000-0000-0000000000a1', 'e2000000-0000-0000-0000-0000000000a1'),
  ('e4000000-0000-0000-0000-0000000000a4', 'Duda', '5511988880004', 'open', 'unknown', 'e3000000-0000-0000-0000-0000000000a1', 'e2000000-0000-0000-0000-0000000000a1');
UPDATE public.contacts SET blocked_at = now() WHERE id = 'e4000000-0000-0000-0000-0000000000a4';
INSERT INTO public.talkx_blacklist (phone, reason, origin) VALUES ('5511988880003', 'teste', 'manual');
INSERT INTO public.scheduled_messages (id, contact_id, content, message_type, media_url, scheduled_at, status, created_by) VALUES
  ('e6000000-0000-0000-0000-0000000000a1', 'e4000000-0000-0000-0000-0000000000a1', 'Bom dia', 'text', NULL,
   now() - interval '2 minutes', 'pending', 'e2000000-0000-0000-0000-0000000000a1'),
  ('e6000000-0000-0000-0000-0000000000a2', 'e4000000-0000-0000-0000-0000000000a1', 'Segue a foto', 'image',
   'https://projeto.supabase.co/storage/v1/object/public/whatsapp-media/e4000000-0000-0000-0000-0000000000a1/foto.png',
   now() - interval '1 minute', 'pending', 'e2000000-0000-0000-0000-0000000000a1'),
  ('e6000000-0000-0000-0000-0000000000a3', 'e4000000-0000-0000-0000-0000000000a1', 'Velha', 'text', NULL,
   now() - interval '2 hours', 'pending', 'e2000000-0000-0000-0000-0000000000a1');
SET LOCAL session_replication_role = origin;

SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- 4) com vencida: o tick expira a antiga e chama a edge
DO $$
DECLARE v_antes bigint;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'zapp_anon_key') THEN
    PERFORM vault.create_secret('anon-sintetica', 'zapp_anon_key', 'teste');
  END IF;
  SELECT count(*) INTO v_antes FROM net.http_request_queue WHERE url LIKE '%/followup-dispatch';
  ASSERT (public.run_outbound_dispatch_tick() ->> 'despachado') = 'true', 'tick com vencida';
  ASSERT (SELECT count(*) FROM net.http_request_queue WHERE url LIKE '%/followup-dispatch') = v_antes + 1, 'POST';
  ASSERT EXISTS (SELECT 1 FROM net.http_request_queue
                  WHERE url LIKE '%/followup-dispatch' AND convert_from(body, 'UTF8')::jsonb = '{"fila":"envios"}'), 'corpo';
  ASSERT (SELECT status FROM public.scheduled_messages WHERE id = 'e6000000-0000-0000-0000-0000000000a3') = 'expired';
  ASSERT (SELECT count(*) FROM public.messages WHERE contact_id = 'e4000000-0000-0000-0000-0000000000a1') = 0;
END $$;

-- 1) texto: 'sending' até a conclusão; o despacho não repete
DO $$
DECLARE d record; v_claim record; v_row public.messages%ROWTYPE;
BEGIN
  SELECT * INTO d FROM public.dispatch_scheduled_messages(1);
  ASSERT d.outcome = 'queued' AND d.agent_id = 'e2000000-0000-0000-0000-0000000000a1', d::text;
  ASSERT EXISTS (SELECT 1 FROM public.scheduled_messages
                  WHERE id = 'e6000000-0000-0000-0000-0000000000a1' AND status = 'sending'
                    AND sent_at IS NULL AND message_id = d.message_id), 'agendada ainda não é sent';
  SELECT * INTO v_row FROM public.messages WHERE id = d.message_id;
  ASSERT v_row.status = 'sending' AND v_row.content = E'*Marta - Vendas:*\nBom dia', v_row.content;

  SELECT * INTO v_claim FROM public.claim_outbound_message(d.message_id, d.agent_id, 'edge:followup-dispatch', 90);
  ASSERT v_claim.claim_token IS NOT NULL AND v_claim.whatsapp_instance_name = 'INST_ENVIOS', 'claim';
  PERFORM public.mark_outbound_post_started(d.message_id, v_claim.claim_token);
  PERFORM public.complete_outbound_message(d.message_id, v_claim.claim_token, 'wa-agendada-1', 'sent');
  ASSERT EXISTS (SELECT 1 FROM public.scheduled_messages
                  WHERE id = 'e6000000-0000-0000-0000-0000000000a1' AND status = 'sent' AND sent_at IS NOT NULL);
END $$;

-- 2) imagem com legenda; recusa vira 'failed' visível
DO $$
DECLARE d record; v_claim record;
BEGIN
  SELECT * INTO d FROM public.dispatch_scheduled_messages(5);
  ASSERT d.scheduled_message_id = 'e6000000-0000-0000-0000-0000000000a2' AND d.outcome = 'queued', d::text;
  SELECT * INTO v_claim FROM public.claim_outbound_message(d.message_id, d.agent_id, 'edge:followup-dispatch', 90);
  ASSERT v_claim.content = '[Imagem]' AND v_claim.caption = E'*Marta - Vendas:*\nSegue a foto', v_claim.caption;
  PERFORM public.fail_outbound_message(d.message_id, v_claim.claim_token, false);
  ASSERT EXISTS (SELECT 1 FROM public.scheduled_messages
                  WHERE id = 'e6000000-0000-0000-0000-0000000000a2' AND status = 'failed'
                    AND sent_at IS NULL AND error_message = 'envio_falhou');
  ASSERT (SELECT count(*) FROM public.dispatch_scheduled_messages(5)) = 0, 'sem segunda rodada';
  ASSERT (public.run_outbound_dispatch_tick() ->> 'despachado') = 'false', 'tick sem nada';
END $$;

-- 3) varredura: nunca despachada vira failed; POST iniciado fica para verificação
INSERT INTO public.scheduled_messages (id, contact_id, content, scheduled_at, status, created_by) VALUES
  ('e6000000-0000-0000-0000-0000000000a4', 'e4000000-0000-0000-0000-0000000000a1', 'Sem edge', now(), 'pending', 'e2000000-0000-0000-0000-0000000000a1'),
  ('e6000000-0000-0000-0000-0000000000a5', 'e4000000-0000-0000-0000-0000000000a1', 'Ambigua', now(), 'pending', 'e2000000-0000-0000-0000-0000000000a1');
DO $$
DECLARE d record; v_claim record;
BEGIN
  FOR d IN SELECT * FROM public.dispatch_scheduled_messages(5) LOOP
    IF d.scheduled_message_id = 'e6000000-0000-0000-0000-0000000000a5' THEN
      SELECT * INTO v_claim FROM public.claim_outbound_message(d.message_id, d.agent_id, 'edge:followup-dispatch', 90);
      PERFORM public.mark_outbound_post_started(d.message_id, v_claim.claim_token);
    END IF;
  END LOOP;
END $$;
SET LOCAL session_replication_role = replica;
UPDATE public.messages SET status_updated_at = now() - interval '20 minutes',
       created_at = now() - interval '20 minutes',
       delivery_claimed_at = CASE WHEN delivery_claim_token IS NULL THEN NULL
                                  ELSE now() - interval '20 minutes' END,
       delivery_claim_expires_at = CASE WHEN delivery_claim_token IS NULL THEN NULL
                                        ELSE now() - interval '15 minutes' END
 WHERE id IN (SELECT message_id FROM public.scheduled_messages
               WHERE id IN ('e6000000-0000-0000-0000-0000000000a4', 'e6000000-0000-0000-0000-0000000000a5'));
SET LOCAL session_replication_role = origin;
DO $$
BEGIN
  PERFORM public.sweep_stuck_outbound_messages();
  ASSERT (SELECT status FROM public.scheduled_messages WHERE id = 'e6000000-0000-0000-0000-0000000000a4') = 'failed';
  ASSERT (SELECT status FROM public.scheduled_messages WHERE id = 'e6000000-0000-0000-0000-0000000000a5') = 'sending';
END $$;

-- 5 e 6) tag adicionada pela tela
INSERT INTO public.automations (id, name, trigger_type, trigger_config, actions, is_active) VALUES
  ('e7000000-0000-0000-0000-0000000000a1', 'Boas-vindas VIP', 'tag_added', '{"tag_id":"vip"}',
   '[{"type":"send_message","config":{"message":"Você agora é VIP"}}]', true);

SELECT set_config('request.jwt.claims',
  '{"sub":"e1000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
-- outra tag não dispara
UPDATE public.contacts SET tags = ARRAY['frio'] WHERE id = 'e4000000-0000-0000-0000-0000000000a1';
UPDATE public.contacts SET tags = ARRAY['frio', 'vip'] WHERE id IN (
  'e4000000-0000-0000-0000-0000000000a1', 'e4000000-0000-0000-0000-0000000000a2',
  'e4000000-0000-0000-0000-0000000000a3', 'e4000000-0000-0000-0000-0000000000a4');
-- tirar e recolocar não reenvia
UPDATE public.contacts SET tags = ARRAY['frio'] WHERE id = 'e4000000-0000-0000-0000-0000000000a1';
UPDATE public.contacts SET tags = ARRAY['frio', 'vip'] WHERE id = 'e4000000-0000-0000-0000-0000000000a1';
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);

DO $$
DECLARE v_claim record; q record;
BEGIN
  ASSERT (SELECT count(*) FROM public.messages WHERE content = 'Você agora é VIP') = 1, 'um único envio';
  ASSERT EXISTS (SELECT 1 FROM public.messages
                  WHERE content = 'Você agora é VIP' AND contact_id = 'e4000000-0000-0000-0000-0000000000a1'
                    AND status = 'sending' AND agent_id = 'e2000000-0000-0000-0000-0000000000a1'
                    AND client_message_id IS NOT NULL), 'contrato de saída';
  ASSERT (SELECT count(*) FROM public.automation_executions
           WHERE automation_id = 'e7000000-0000-0000-0000-0000000000a1'
             AND actions_skipped ->> 0 = 'send_message: contato nao pode receber envio automatico') = 3,
    'revogado, suprimido e bloqueado ficam fora';

  ASSERT (public.run_outbound_dispatch_tick() ->> 'despachado') = 'true', 'tick com automação';
  SELECT * INTO q FROM public.list_pending_automation_sends();
  ASSERT q.message_id IS NOT NULL, 'listada';
  SELECT * INTO v_claim FROM public.claim_outbound_message(q.message_id, q.agent_id, 'edge:followup-dispatch', 90);
  ASSERT v_claim.claim_token IS NOT NULL, 'claim';
  ASSERT (SELECT count(*) FROM public.list_pending_automation_sends()) = 0, 'reivindicada não volta';
END $$;

-- 7) histórico antigo não dispara; mensagem nova dispara
INSERT INTO public.automations (id, name, trigger_type, trigger_config, actions, is_active) VALUES
  ('e7000000-0000-0000-0000-0000000000a2', 'Recebemos', 'new_message', '{}',
   '[{"type":"send_message","config":{"message":"Recebemos sua mensagem"}}]', true);
SET LOCAL ROLE service_role;  -- quem grava mensagem de cliente é o webhook
INSERT INTO public.messages (contact_id, sender, content, message_type, created_at) VALUES
  ('e4000000-0000-0000-0000-0000000000a1', 'contact', 'de ontem', 'text', now() - interval '1 day');
RESET ROLE;
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM public.messages WHERE content = 'Recebemos sua mensagem') = 0, 'histórico';
END $$;
SET LOCAL ROLE service_role;
INSERT INTO public.messages (contact_id, whatsapp_connection_id, sender, content, message_type) VALUES
  ('e4000000-0000-0000-0000-0000000000a1', 'e3000000-0000-0000-0000-0000000000a1', 'contact', 'oi', 'text');
RESET ROLE;
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM public.messages WHERE content = 'Recebemos sua mensagem' AND status = 'sending') = 1;
END $$;

-- 9) contato bloqueado: a agendada falha e nada é enfileirado
INSERT INTO public.scheduled_messages (id, contact_id, content, message_type, scheduled_at, status, created_by) VALUES
  ('e6000000-0000-0000-0000-0000000000a9', 'e4000000-0000-0000-0000-0000000000a4', 'Para quem foi bloqueado', 'text',
   now() - interval '1 minute', 'pending', 'e2000000-0000-0000-0000-0000000000a1');
DO $$
DECLARE d record;
BEGIN
  SELECT * INTO d FROM public.dispatch_scheduled_messages(5);
  ASSERT d.outcome = 'failed' AND d.failure_reason = 'contato_bloqueado', d::text;
  ASSERT (SELECT count(*) FROM public.messages WHERE contact_id = 'e4000000-0000-0000-0000-0000000000a4') = 0;
END $$;

-- 10) inatividade: 5 min e 24 h; quem espera há 10 min recebe só a de 5 min
UPDATE public.automations SET is_active = false;
SET LOCAL session_replication_role = replica;
INSERT INTO public.contacts (id, name, phone, conversation_status, consent_status, whatsapp_connection_id) VALUES
  ('e4000000-0000-0000-0000-0000000000a5', 'Edu', '5511988880005', 'open', 'unknown', 'e3000000-0000-0000-0000-0000000000a1'),
  ('e4000000-0000-0000-0000-0000000000a6', 'Fabi', '5511988880006', 'open', 'unknown', 'e3000000-0000-0000-0000-0000000000a1');
INSERT INTO public.messages (contact_id, whatsapp_connection_id, sender, content, message_type, status, created_at) VALUES
  ('e4000000-0000-0000-0000-0000000000a5', 'e3000000-0000-0000-0000-0000000000a1', 'contact', 'oi', 'text', 'delivered', now() - interval '10 minutes'),
  ('e4000000-0000-0000-0000-0000000000a6', 'e3000000-0000-0000-0000-0000000000a1', 'contact', 'oi', 'text', 'delivered', now() - interval '2 days');
SET LOCAL session_replication_role = origin;
INSERT INTO public.automations (name, trigger_type, trigger_config, actions, is_active) VALUES
  ('Aguarde', 'time_inactive', '{"minutes":"5"}', '[{"type":"send_message","config":{"message":"Já vamos responder"}}]', true),
  ('Um dia', 'time_inactive', '{"minutes":"1440"}', '[{"type":"send_message","config":{"message":"Seguimos à disposição"}}]', true);
SELECT public.run_automation_time_inactive();
DO $$
BEGIN
  ASSERT (SELECT array_agg(content ORDER BY content) FROM public.messages
           WHERE contact_id = 'e4000000-0000-0000-0000-0000000000a5' AND sender = 'agent')
         = ARRAY['Já vamos responder'], 'antes da hora';
  ASSERT (SELECT count(*) FROM public.messages
           WHERE contact_id = 'e4000000-0000-0000-0000-0000000000a6' AND sender = 'agent') = 2, 'as duas vencidas';
END $$;

-- 11) notificação: responsável (profiles.id -> auth.users.id) ou, sem ele, admin/supervisor
UPDATE public.automations SET is_active = false;
SET LOCAL session_replication_role = replica;
INSERT INTO auth.users (id) VALUES ('e1000000-0000-0000-0000-0000000000a2');
INSERT INTO public.profiles (id, user_id, name, is_active) VALUES
  ('e2000000-0000-0000-0000-0000000000a2', 'e1000000-0000-0000-0000-0000000000a2', 'Nuno', true);
INSERT INTO public.contacts (id, name, phone, conversation_status, assigned_to) VALUES
  ('e4000000-0000-0000-0000-0000000000a7', 'Gil', '5511988880007', 'open', 'e2000000-0000-0000-0000-0000000000a2'),
  ('e4000000-0000-0000-0000-0000000000a8', 'Hel', '5511988880008', 'open', NULL);
SET LOCAL session_replication_role = origin;
INSERT INTO public.automations (id, name, trigger_type, trigger_config, actions, is_active) VALUES
  ('e7000000-0000-0000-0000-0000000000a3', 'Aviso', 'new_message', '{}',
   '[{"type":"send_notification","config":{"message":"Cliente escreveu"}}]', true);
SELECT public.run_automations('new_message', c, 'oi', k) FROM (VALUES
  ('e4000000-0000-0000-0000-0000000000a7'::uuid, 'aviso:1'),
  ('e4000000-0000-0000-0000-0000000000a7'::uuid, 'aviso:2'),
  ('e4000000-0000-0000-0000-0000000000a8'::uuid, 'aviso:3')) AS f(c, k);
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM public.automation_executions
           WHERE automation_id = 'e7000000-0000-0000-0000-0000000000a3'
             AND actions_applied = '["send_notification"]' AND actions_skipped = '[]') = 3,
    (SELECT string_agg(actions_skipped::text, ' ') FROM public.automation_executions
      WHERE automation_id = 'e7000000-0000-0000-0000-0000000000a3');
  ASSERT (SELECT array_agg(user_id) FROM public.notifications
           WHERE metadata ->> 'contact_id' = 'e4000000-0000-0000-0000-0000000000a7')
         = ARRAY['e1000000-0000-0000-0000-0000000000a2'::uuid], 'só o responsável, uma vez';
  ASSERT (SELECT count(*) FROM public.notifications
           WHERE metadata ->> 'contact_id' = 'e4000000-0000-0000-0000-0000000000a8'
             AND user_id = 'e1000000-0000-0000-0000-0000000000a1'
             AND title = 'Automacao: Aviso' AND message = 'Cliente escreveu') = 1, 'sem responsável: admin';
END $$;

-- 12) 'close_conversation' sem motivo grava o mesmo padrão da tela
UPDATE public.automations SET is_active = false;
SET LOCAL session_replication_role = replica;
INSERT INTO public.contacts (id, name, phone, conversation_status) VALUES
  ('e4000000-0000-0000-0000-0000000000b1', 'Iara', '5511988880011', 'open'),
  ('e4000000-0000-0000-0000-0000000000b2', 'Juca', '5511988880012', 'open');
INSERT INTO public.messages (contact_id, sender, content, message_type, status, created_at) VALUES
  ('e4000000-0000-0000-0000-0000000000b2', 'contact', 'oi', 'text', 'delivered', now() - interval '10 minutes');
SET LOCAL session_replication_role = origin;
INSERT INTO public.automations (name, trigger_type, trigger_config, actions, is_active) VALUES
  ('Fecha', 'new_message', '{}', '[{"type":"close_conversation","config":{}}]', true),
  ('Fecha parado', 'time_inactive', '{"minutes":"5"}', '[{"type":"close_conversation","config":{}}]', true);
-- Em produção o dono é postgres (o guard de client_request_id só aceita postgres/service_role).
ALTER FUNCTION public.close_conversation_atomic(uuid, uuid, text, text, text, text) OWNER TO postgres;
SELECT public.run_automations('new_message', 'e4000000-0000-0000-0000-0000000000b1', 'tchau', 'fecha:1');
SELECT public.run_automations('time_inactive', m.contact_id, NULL, 'time_inactive:' || m.id::text)
  FROM public.messages m WHERE m.contact_id = 'e4000000-0000-0000-0000-0000000000b2';
DO $$
BEGIN
  ASSERT (SELECT array_agg(close_reason ORDER BY contact_id) FROM public.conversation_closures
           WHERE contact_id IN ('e4000000-0000-0000-0000-0000000000b1', 'e4000000-0000-0000-0000-0000000000b2'))
         = ARRAY['resolved', 'inactivity'],
    (SELECT string_agg(actions_skipped::text, ' ') FROM public.automation_executions
      WHERE contact_id IN ('e4000000-0000-0000-0000-0000000000b1', 'e4000000-0000-0000-0000-0000000000b2'));
END $$;

-- 8) ACL
DO $$
DECLARE v_fn text; v_role text;
BEGIN
  FOREACH v_fn IN ARRAY ARRAY[
    'public.dispatch_scheduled_messages(integer)',
    'public.run_outbound_dispatch_tick()',
    'public.list_pending_automation_sends(integer)',
    'public.run_automations(text, uuid, text, text, uuid, uuid)',
    'public.talkx_recipient_is_suppressed(uuid, text)',
    'public.sweep_stuck_outbound_messages(interval, integer)'] LOOP
    FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      ASSERT NOT has_function_privilege(v_role, v_fn, 'EXECUTE'), v_role || ' ' || v_fn;
    END LOOP;
    ASSERT has_function_privilege('service_role', v_fn, 'EXECUTE'), 'service_role ' || v_fn;
  END LOOP;
END $$;

SELECT 'envio_agendadas_automacoes: OK' AS resultado;
ROLLBACK;
