-- followup_entrega — prova da saída do follow-up automático
-- (migration 20261226120000_followup_entrega_pelo_servidor.sql).
--
-- O QUE PROVA:
--   1) fechar a conversa inscreve o contato; passo vencido vira mensagem 'sending' com
--      agent_id = dono da conexão, client_message_id e {name} substituído;
--   2) essa linha é aceita por claim_outbound_message -> mark_outbound_post_started ->
--      complete_outbound_message (o contrato que a edge followup-dispatch usa);
--   3) passo 2 conclui a sequência; devolve no máximo p_limit mensagens;
--   4) conexão desconectada: adia 1 h sem gastar o passo nem gravar mensagem;
--   5) consentimento revogado: execução 'cancelled', nada gravado; o mesmo para quem está
--      na lista de supressão (talkx_blacklist) só pelo telefone, sem revogação no contato;
--   6) o tick só chama a edge quando há passo vencido; ACL fechada para anon/authenticated;
--   7) o atendente ('authenticated') que fecha pela tela também inscreve o contato, sem
--      ganhar EXECUTE em enroll_followup_sequence.
--
-- COMO RODA (banco LOCAL/descartável, nunca produção):
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/followup_entrega.sql
-- Termina em ROLLBACK.

\set ON_ERROR_STOP on

BEGIN;

-- O replay local cria as funções como supabase_admin; em produção o dono é postgres, e os
-- guards de messages/conversation_closures só liberam postgres/service_role.
ALTER FUNCTION public.close_conversation_atomic(uuid, uuid, text, text, text, text) OWNER TO postgres;
ALTER FUNCTION public.enroll_followup_sequence(uuid, text) OWNER TO postgres;
ALTER FUNCTION public.trg_enroll_followup_on_close() OWNER TO postgres;
ALTER FUNCTION public.run_followup_sequences(integer) OWNER TO postgres;
ALTER FUNCTION public.run_followup_sequences_tick(integer) OWNER TO postgres;
ALTER FUNCTION public.claim_outbound_message(uuid, uuid, text, integer) OWNER TO postgres;
ALTER FUNCTION public.mark_outbound_post_started(uuid, uuid) OWNER TO postgres;
ALTER FUNCTION public.complete_outbound_message(uuid, uuid, text, text) OWNER TO postgres;
ALTER FUNCTION public.talkx_recipient_is_suppressed(uuid, text) OWNER TO postgres;

SET LOCAL session_replication_role = replica;
INSERT INTO auth.users (id) VALUES ('f1000000-0000-0000-0000-0000000000a1') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, user_id, name, is_active) VALUES
  ('f2000000-0000-0000-0000-0000000000a1', 'f1000000-0000-0000-0000-0000000000a1', 'Dono Conexao', true);
INSERT INTO public.whatsapp_connections (id, name, phone_number, status, instance_id, created_by) VALUES
  ('f3000000-0000-0000-0000-0000000000a1', 'Teste', '5511900000000', 'connected', 'INST_FOLLOWUP', 'f2000000-0000-0000-0000-0000000000a1');
INSERT INTO public.contacts (id, name, phone, conversation_status, consent_status, whatsapp_connection_id) VALUES
  ('f4000000-0000-0000-0000-0000000000a1', 'Ana Souza', '5511999990001', 'open', 'unknown', 'f3000000-0000-0000-0000-0000000000a1'),
  ('f4000000-0000-0000-0000-0000000000a2', 'Bruno', '5511999990002', 'resolved', 'revoked', 'f3000000-0000-0000-0000-0000000000a1');
INSERT INTO public.followup_sequences (id, name, trigger_event, is_active) VALUES
  ('f5000000-0000-0000-0000-0000000000a1', 'Pos-atendimento', 'ticket_resolved', true);
INSERT INTO public.followup_steps (sequence_id, step_order, delay_hours, message_template, is_active) VALUES
  ('f5000000-0000-0000-0000-0000000000a1', 1, 24, 'Olá {name}! Tudo certo?', true),
  ('f5000000-0000-0000-0000-0000000000a1', 2, 48, '{name}, avalie de 1 a 5', true);
SET LOCAL session_replication_role = origin;

SELECT set_config('request.jwt.claim.role', 'service_role', true);

-- 6a) nada vencido: o tick não chama a edge
DO $$
BEGIN
  ASSERT (public.run_followup_sequences_tick(100) ->> 'despachado') = 'false', 'tick sem vencido';
END $$;

SELECT public.close_conversation_atomic('f4000000-0000-0000-0000-0000000000a1', gen_random_uuid(), 'resolved');
UPDATE public.followup_executions SET next_step_at = now() - interval '1 minute'
 WHERE contact_id = 'f4000000-0000-0000-0000-0000000000a1';

-- 6b) com vencido: o tick enfileira o POST para a edge
DO $$
DECLARE v_antes bigint; v_secret text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'zapp_anon_key') THEN
    PERFORM vault.create_secret('anon-sintetica', 'zapp_anon_key', 'teste');
  END IF;
  SELECT count(*) INTO v_antes FROM net.http_request_queue WHERE url LIKE '%/followup-dispatch';
  ASSERT (public.run_followup_sequences_tick(100) ->> 'despachado') = 'true', 'tick com vencido';
  ASSERT (SELECT count(*) FROM net.http_request_queue WHERE url LIKE '%/followup-dispatch') = v_antes + 1, 'POST na fila';
  ASSERT length(public.get_followup_dispatch_cron_secret()) = 64, 'segredo dedicado';
  ASSERT NOT EXISTS (SELECT 1 FROM public.messages WHERE contact_id = 'f4000000-0000-0000-0000-0000000000a1'),
    'o tick não grava mensagem';
END $$;

-- 1 e 2) enfileira e percorre o contrato de saída
DO $$
DECLARE
  v_r jsonb; v_msg uuid; v_agent uuid; v_row public.messages%ROWTYPE; v_claim record;
BEGIN
  v_r := public.run_followup_sequences(1);
  ASSERT (v_r ->> 'enviados')::int = 1 AND jsonb_array_length(v_r -> 'mensagens') = 1, v_r::text;
  v_msg := (v_r -> 'mensagens' -> 0 ->> 'message_id')::uuid;
  v_agent := (v_r -> 'mensagens' -> 0 ->> 'agent_id')::uuid;
  ASSERT v_agent = 'f2000000-0000-0000-0000-0000000000a1', 'agent = dono da conexão';
  SELECT * INTO v_row FROM public.messages WHERE id = v_msg;
  ASSERT v_row.status = 'sending' AND v_row.client_message_id IS NOT NULL, v_row.status;
  ASSERT v_row.content = 'Olá Ana Souza! Tudo certo?', v_row.content;

  SELECT * INTO v_claim FROM public.claim_outbound_message(v_msg, v_agent, 'edge:followup-dispatch', 90);
  ASSERT v_claim.claim_token IS NOT NULL AND v_claim.whatsapp_instance_name = 'INST_FOLLOWUP'
     AND v_claim.contact_phone = '5511999990001', 'claim';
  PERFORM public.mark_outbound_post_started(v_msg, v_claim.claim_token);
  PERFORM public.complete_outbound_message(v_msg, v_claim.claim_token, 'wa-teste-1', 'sent');
  ASSERT (SELECT status FROM public.messages WHERE id = v_msg) = 'sent', 'concluída';
END $$;

-- 4) conexão fora: adia sem gastar o passo
UPDATE public.whatsapp_connections SET status = 'disconnected' WHERE id = 'f3000000-0000-0000-0000-0000000000a1';
UPDATE public.followup_executions SET next_step_at = now() - interval '1 minute'
 WHERE contact_id = 'f4000000-0000-0000-0000-0000000000a1';
DO $$
DECLARE v_r jsonb;
BEGIN
  v_r := public.run_followup_sequences(1);
  ASSERT (v_r ->> 'adiados')::int = 1 AND (v_r ->> 'enviados')::int = 0, v_r::text;
  ASSERT EXISTS (SELECT 1 FROM public.followup_executions
                  WHERE contact_id = 'f4000000-0000-0000-0000-0000000000a1'
                    AND current_step = 1 AND status = 'running' AND next_step_at > now()), 'passo preservado';
  ASSERT (SELECT count(*) FROM public.messages WHERE contact_id = 'f4000000-0000-0000-0000-0000000000a1') = 1;
END $$;

-- 3) reconectada: passo 2 conclui
UPDATE public.whatsapp_connections SET status = 'connected' WHERE id = 'f3000000-0000-0000-0000-0000000000a1';
UPDATE public.followup_executions SET next_step_at = now() - interval '1 minute'
 WHERE contact_id = 'f4000000-0000-0000-0000-0000000000a1';
DO $$
DECLARE v_r jsonb;
BEGIN
  v_r := public.run_followup_sequences(1);
  ASSERT (v_r ->> 'enviados')::int = 1, v_r::text;
  ASSERT EXISTS (SELECT 1 FROM public.followup_executions
                  WHERE contact_id = 'f4000000-0000-0000-0000-0000000000a1'
                    AND current_step = 2 AND status = 'completed'), 'concluída';
  ASSERT EXISTS (SELECT 1 FROM public.messages WHERE content = 'Ana Souza, avalie de 1 a 5');
END $$;

-- 5) consentimento revogado: cancela
INSERT INTO public.followup_executions (sequence_id, contact_id, current_step, status, next_step_at)
VALUES ('f5000000-0000-0000-0000-0000000000a1', 'f4000000-0000-0000-0000-0000000000a2', 0, 'pending', now() - interval '1 minute');
DO $$
DECLARE v_r jsonb;
BEGIN
  v_r := public.run_followup_sequences(1);
  ASSERT (v_r ->> 'cancelados')::int = 1, v_r::text;
  ASSERT NOT EXISTS (SELECT 1 FROM public.messages WHERE contact_id = 'f4000000-0000-0000-0000-0000000000a2');
END $$;

-- 5b) opt-out só na lista de supressão (bloqueio por telefone, consentimento 'unknown'): cancela
INSERT INTO public.contacts (id, name, phone, conversation_status, consent_status, whatsapp_connection_id) VALUES
  ('f4000000-0000-0000-0000-0000000000a3', 'Carla', '+55 (11) 99999-0003', 'resolved', 'unknown', 'f3000000-0000-0000-0000-0000000000a1');
INSERT INTO public.talkx_blacklist (phone, reason, origin) VALUES ('5511999990003', 'teste', 'manual');
INSERT INTO public.followup_executions (sequence_id, contact_id, current_step, status, next_step_at)
VALUES ('f5000000-0000-0000-0000-0000000000a1', 'f4000000-0000-0000-0000-0000000000a3', 0, 'pending', now() - interval '1 minute');
DO $$
DECLARE v_r jsonb;
BEGIN
  v_r := public.run_followup_sequences(1);
  ASSERT (v_r ->> 'cancelados')::int = 1 AND (v_r ->> 'enviados')::int = 0, v_r::text;
  ASSERT NOT EXISTS (SELECT 1 FROM public.messages WHERE contact_id = 'f4000000-0000-0000-0000-0000000000a3');
END $$;

-- 7) fechamento pela tela: mesma RPC do CloseConversationDialog, com o JWT do atendente.
INSERT INTO public.contacts (id, name, phone, conversation_status, assigned_to, whatsapp_connection_id) VALUES
  ('f4000000-0000-0000-0000-0000000000a4', 'Davi', '5511999990004', 'open', 'f2000000-0000-0000-0000-0000000000a1', 'f3000000-0000-0000-0000-0000000000a1');
SELECT set_config('request.jwt.claim.role', 'authenticated', true),
       set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-0000000000a1', true);
SET LOCAL ROLE authenticated;
SELECT public.close_conversation_atomic('f4000000-0000-0000-0000-0000000000a4', gen_random_uuid(), 'resolved');
RESET ROLE;
DO $$
BEGIN
  ASSERT EXISTS (SELECT 1 FROM public.followup_executions
                  WHERE contact_id = 'f4000000-0000-0000-0000-0000000000a4'
                    AND status = 'pending' AND current_step = 0 AND next_step_at > now()),
    'fechar pela tela deve inscrever o contato';
END $$;
SELECT set_config('request.jwt.claim.role', 'service_role', true);

-- 6c) ACL
DO $$
DECLARE v_fn text; v_role text;
BEGIN
  FOREACH v_fn IN ARRAY ARRAY[
    'public.enroll_followup_sequence(uuid, text)',
    'public.run_followup_sequences(integer)',
    'public.run_followup_sequences_tick(integer)',
    'public.get_followup_dispatch_cron_secret()'] LOOP
    FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      ASSERT NOT has_function_privilege(v_role, v_fn, 'EXECUTE'), v_role || ' ' || v_fn;
    END LOOP;
    ASSERT has_function_privilege('service_role', v_fn, 'EXECUTE'), 'service_role ' || v_fn;
  END LOOP;
END $$;

SELECT 'followup_entrega: OK' AS resultado;
ROLLBACK;
