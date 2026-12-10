-- csat_enfileirar — prova do agendamento do convite CSAT no encerramento da conversa
-- (L-12, migration 20261209031000_csat_enfileirar_e_despachar.sql).
--
-- O QUE PROVA:
--   1) encerramento com csat_auto_config LIGADA grava 1 convite 'scheduled' em
--      csat_surveys: contact_id, agent_id = responsável do contato (ainda atribuído no
--      instante do fechamento), conversation_id = id do encerramento,
--      conversation_resolved_at = created_at do encerramento, send_at = created_at +
--      delay_minutes, message_text com {name}, {agent} e {queue} renderizados;
--   2) config DESLIGADA e config inexistente NÃO enfileiram;
--   3) close_reason spam, duplicate, transferred, no_response e inactivity NÃO enfileiram
--      (resolved enfileira);
--   4) sem responsável: agent_id cai para quem encerrou (closed_by);
--   5) delay_minutes 0 = imediato; valor acima de 1440 é limitado a 1440; modelo vazio
--      usa o texto padrão;
--   6) reenfileirar a mesma conversa não duplica (ON CONFLICT DO NOTHING);
--   7) contato com consent 'revoked' ENFILEIRA (o veto é do claim, que o marca 'failed');
--   8) erro no enfileiramento nunca derruba o encerramento (WARNING, closure gravada);
--   9) trigger_csat_dispatch expira convite 'scheduled' com send_at > 72 h e NÃO expira
--      o futuro; ACL: service_role executa as 3 funções, anon/authenticated negados;
--  10) com Vault, o segredo csat_dispatch_cron_secret existe; a mensagem do convite
--      (sender agent, agent_id nulo) NÃO grava primeira resposta em conversation_sla e a
--      resposta de atendente com agent_id continua gravando.
--
-- COMO RODA (banco LOCAL, nunca produção):
--   zapp-db-local psql . csat_enfileirar < supabase/tests/csat_enfileirar.sql
-- Termina em ROLLBACK: nenhuma fixture fica no banco. Sem a migration aplicada o teste
-- FALHA já na 1ª verificação (função inexistente).

\set ON_ERROR_STOP on

BEGIN;

-- ============================ fixtures ============================
SET LOCAL session_replication_role = replica;
INSERT INTO auth.users (id) VALUES ('a1000000-0000-0000-0000-0000000000a1') ON CONFLICT (id) DO NOTHING;
INSERT INTO auth.users (id) VALUES ('a1000000-0000-0000-0000-0000000000a2') ON CONFLICT (id) DO NOTHING;
SET LOCAL session_replication_role = origin;

INSERT INTO public.profiles (id, user_id, name) VALUES
  ('a0000000-0000-0000-0000-0000000000a1', 'a1000000-0000-0000-0000-0000000000a1', 'Marina Atendente'),
  ('a0000000-0000-0000-0000-0000000000a2', 'a1000000-0000-0000-0000-0000000000a2', 'Paulo Supervisor');

INSERT INTO public.queues (id, name, color) VALUES
  ('b0000000-0000-0000-0000-0000000000a1', 'Suporte Premium', '#112233');

-- Desliga o que reage a contato/encerramento e não é objeto do teste (FSM de status,
-- gamificação, follow-up): a prova aqui é só o gatilho do CSAT.
SET LOCAL session_replication_role = replica;
INSERT INTO public.contacts (id, name, phone, conversation_status, consent_status, assigned_to, queue_id) VALUES
  ('c0000000-0000-0000-0000-0000000000a1', 'Ana Cliente',  '5511910000001', 'open', 'granted', 'a0000000-0000-0000-0000-0000000000a1', 'b0000000-0000-0000-0000-0000000000a1'),
  ('c0000000-0000-0000-0000-0000000000a2', 'Bia Cliente',  '5511910000002', 'open', 'granted', NULL, NULL),
  ('c0000000-0000-0000-0000-0000000000a3', 'Caio Cliente', '5511910000003', 'open', 'revoked', 'a0000000-0000-0000-0000-0000000000a1', NULL),
  ('c0000000-0000-0000-0000-0000000000a4', 'Davi Cliente', '5511910000004', 'open', 'granted', 'a0000000-0000-0000-0000-0000000000a1', NULL),
  ('c0000000-0000-0000-0000-0000000000a5', 'Eva Cliente',  '5511910000005', 'open', 'granted', 'a0000000-0000-0000-0000-0000000000a1', NULL);
SET LOCAL session_replication_role = origin;

-- Config alheia ao teste (se existir) fica de lado até o ROLLBACK.
DELETE FROM public.csat_auto_config;

-- ==================== T0: objetos da migration ====================
DO $$
BEGIN
  IF to_regprocedure('public.fn_enqueue_csat_on_closure()') IS NULL THEN
    RAISE EXCEPTION 'T0 FALHOU: fn_enqueue_csat_on_closure inexistente (migration nao aplicada)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger
                  WHERE tgrelid = 'public.conversation_closures'::regclass
                    AND tgname = 'trg_enqueue_csat_on_closure' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'T0 FALHOU: trigger trg_enqueue_csat_on_closure ausente';
  END IF;
  RAISE NOTICE 'T0 OK: funcao e trigger existem';
END $$;

-- ==================== T1: config inexistente / desligada não enfileira ====================
DO $$
DECLARE v_n integer;
BEGIN
  -- sem nenhuma linha em csat_auto_config
  INSERT INTO public.conversation_closures (id, contact_id, close_reason)
  VALUES ('e0000000-0000-0000-0000-0000000000a1', 'c0000000-0000-0000-0000-0000000000a1', 'resolved');
  SELECT count(*) INTO v_n FROM public.csat_surveys WHERE conversation_id = 'e0000000-0000-0000-0000-0000000000a1';
  IF v_n <> 0 THEN RAISE EXCEPTION 'T1 FALHOU: sem config enfileirou % convite(s)', v_n; END IF;

  INSERT INTO public.csat_auto_config (id, is_enabled, delay_minutes, message_template)
  VALUES ('f0000000-0000-0000-0000-0000000000a1', false, 10, 'Oi {name}');
  INSERT INTO public.conversation_closures (id, contact_id, close_reason)
  VALUES ('e0000000-0000-0000-0000-0000000000a2', 'c0000000-0000-0000-0000-0000000000a1', 'resolved');
  SELECT count(*) INTO v_n FROM public.csat_surveys WHERE conversation_id = 'e0000000-0000-0000-0000-0000000000a2';
  IF v_n <> 0 THEN RAISE EXCEPTION 'T1 FALHOU: config desligada enfileirou % convite(s)', v_n; END IF;

  RAISE NOTICE 'T1 OK: sem config e config desligada nao enfileiram';
END $$;

-- ==================== T2: config ligada enfileira com o modelo renderizado ====================
UPDATE public.csat_auto_config
   SET is_enabled = true, delay_minutes = 30,
       message_template = 'Oi {name}! {agent} da fila {queue} atendeu voce. Nota de 1 a 5? ({name})';

DO $$
DECLARE
  r public.csat_surveys%ROWTYPE;
  v_closure_at timestamptz;
BEGIN
  INSERT INTO public.conversation_closures (id, contact_id, close_reason)
  VALUES ('e0000000-0000-0000-0000-0000000000b1', 'c0000000-0000-0000-0000-0000000000a1', 'resolved');

  SELECT * INTO r FROM public.csat_surveys WHERE conversation_id = 'e0000000-0000-0000-0000-0000000000b1';
  IF NOT FOUND THEN RAISE EXCEPTION 'T2 FALHOU: convite nao foi enfileirado'; END IF;
  SELECT created_at INTO v_closure_at FROM public.conversation_closures WHERE id = 'e0000000-0000-0000-0000-0000000000b1';

  IF r.status <> 'scheduled' THEN RAISE EXCEPTION 'T2 FALHOU: status % (esperado scheduled)', r.status; END IF;
  IF r.contact_id <> 'c0000000-0000-0000-0000-0000000000a1' THEN RAISE EXCEPTION 'T2 FALHOU: contact_id errado'; END IF;
  IF r.agent_id IS DISTINCT FROM 'a0000000-0000-0000-0000-0000000000a1' THEN
    RAISE EXCEPTION 'T2 FALHOU: agent_id % (esperado o responsavel do contato)', r.agent_id;
  END IF;
  IF r.rating IS NOT NULL OR r.responded_at IS NOT NULL THEN RAISE EXCEPTION 'T2 FALHOU: convite ja nasceu respondido'; END IF;
  IF r.conversation_resolved_at IS DISTINCT FROM v_closure_at THEN RAISE EXCEPTION 'T2 FALHOU: conversation_resolved_at'; END IF;
  IF r.send_at IS DISTINCT FROM v_closure_at + interval '30 minutes' THEN
    RAISE EXCEPTION 'T2 FALHOU: send_at % (esperado closure + 30 min)', r.send_at;
  END IF;
  IF r.message_text <> 'Oi Ana Cliente! Marina Atendente da fila Suporte Premium atendeu voce. Nota de 1 a 5? (Ana Cliente)' THEN
    RAISE EXCEPTION 'T2 FALHOU: message_text = %', r.message_text;
  END IF;

  RAISE NOTICE 'T2 OK: convite scheduled com agente, send_at e modelo renderizado';
END $$;

-- ==================== T3: motivos que não geram pesquisa ====================
DO $$
DECLARE
  v_reason text;
  v_n integer;
  v_i integer := 0;
BEGIN
  FOREACH v_reason IN ARRAY ARRAY['spam', 'duplicate', 'transferred', 'no_response', 'inactivity'] LOOP
    v_i := v_i + 1;
    INSERT INTO public.conversation_closures (id, contact_id, close_reason)
    VALUES (('e0000000-0000-0000-0000-0000000000c' || v_i)::uuid, 'c0000000-0000-0000-0000-0000000000a4', v_reason);
    SELECT count(*) INTO v_n FROM public.csat_surveys WHERE conversation_id = ('e0000000-0000-0000-0000-0000000000c' || v_i)::uuid;
    IF v_n <> 0 THEN RAISE EXCEPTION 'T3 FALHOU: close_reason % enfileirou convite', v_reason; END IF;
  END LOOP;

  -- self_resolved e other seguem a regra geral (enfileiram)
  INSERT INTO public.conversation_closures (id, contact_id, close_reason)
  VALUES ('e0000000-0000-0000-0000-0000000000c6', 'c0000000-0000-0000-0000-0000000000a4', 'self_resolved');
  SELECT count(*) INTO v_n FROM public.csat_surveys WHERE conversation_id = 'e0000000-0000-0000-0000-0000000000c6';
  IF v_n <> 1 THEN RAISE EXCEPTION 'T3 FALHOU: self_resolved deveria enfileirar (achou %)', v_n; END IF;

  RAISE NOTICE 'T3 OK: spam/duplicate/transferred/no_response/inactivity nao enfileiram';
END $$;

-- ==================== T4: sem responsável cai para quem encerrou ====================
DO $$
DECLARE v_agent uuid; v_text text;
BEGIN
  -- Rodando como postgres (sem auth.uid()), trg_conversation_closures_force_author
  -- preserva closed_by informado.
  INSERT INTO public.conversation_closures (id, contact_id, close_reason, closed_by)
  VALUES ('e0000000-0000-0000-0000-0000000000d1', 'c0000000-0000-0000-0000-0000000000a2', 'resolved', 'a0000000-0000-0000-0000-0000000000a2');

  SELECT agent_id, message_text INTO v_agent, v_text
    FROM public.csat_surveys WHERE conversation_id = 'e0000000-0000-0000-0000-0000000000d1';
  IF NOT FOUND THEN RAISE EXCEPTION 'T4 FALHOU: convite nao enfileirado para contato sem responsavel'; END IF;
  IF v_agent IS DISTINCT FROM 'a0000000-0000-0000-0000-0000000000a2' THEN
    RAISE EXCEPTION 'T4 FALHOU: agent_id % (esperado closed_by)', v_agent;
  END IF;
  IF v_text <> 'Oi Bia Cliente! Paulo Supervisor da fila atendimento atendeu voce. Nota de 1 a 5? (Bia Cliente)' THEN
    RAISE EXCEPTION 'T4 FALHOU: texto sem fallback de fila: %', v_text;
  END IF;

  -- sem responsavel e sem autor: agente nulo e texto com o fallback 'nosso time'
  INSERT INTO public.conversation_closures (id, contact_id, close_reason)
  VALUES ('e0000000-0000-0000-0000-0000000000d2', 'c0000000-0000-0000-0000-0000000000a2', 'other');
  SELECT agent_id, message_text INTO v_agent, v_text
    FROM public.csat_surveys WHERE conversation_id = 'e0000000-0000-0000-0000-0000000000d2';
  IF v_agent IS NOT NULL OR v_text NOT LIKE '%nosso time da fila atendimento%' THEN
    RAISE EXCEPTION 'T4 FALHOU: fallback sem agente: % / %', v_agent, v_text;
  END IF;

  RAISE NOTICE 'T4 OK: agente cai para closed_by; sem ele, agent_id nulo e texto com fallbacks';
END $$;

-- ==================== T5: delay 0, teto 1440 e modelo vazio ====================
DO $$
DECLARE r public.csat_surveys%ROWTYPE; v_at timestamptz;
BEGIN
  UPDATE public.csat_auto_config SET delay_minutes = 0, message_template = '   ';
  INSERT INTO public.conversation_closures (id, contact_id, close_reason)
  VALUES ('e0000000-0000-0000-0000-0000000000e1', 'c0000000-0000-0000-0000-0000000000a5', 'resolved');
  SELECT * INTO r FROM public.csat_surveys WHERE conversation_id = 'e0000000-0000-0000-0000-0000000000e1';
  SELECT created_at INTO v_at FROM public.conversation_closures WHERE id = 'e0000000-0000-0000-0000-0000000000e1';
  IF r.send_at IS DISTINCT FROM v_at THEN RAISE EXCEPTION 'T5 FALHOU: delay 0 deveria ser imediato (send_at %)', r.send_at; END IF;
  IF r.message_text NOT LIKE 'Olá Eva Cliente! Como foi seu atendimento?%5️⃣ Excelente' THEN
    RAISE EXCEPTION 'T5 FALHOU: modelo vazio nao usou o texto padrao: %', r.message_text;
  END IF;

  UPDATE public.csat_auto_config SET delay_minutes = 99999, message_template = 'Oi';
  INSERT INTO public.conversation_closures (id, contact_id, close_reason)
  VALUES ('e0000000-0000-0000-0000-0000000000e2', 'c0000000-0000-0000-0000-0000000000a1', 'other');
  SELECT * INTO r FROM public.csat_surveys WHERE conversation_id = 'e0000000-0000-0000-0000-0000000000e2';
  SELECT created_at INTO v_at FROM public.conversation_closures WHERE id = 'e0000000-0000-0000-0000-0000000000e2';
  IF r.send_at IS DISTINCT FROM v_at + interval '1440 minutes' THEN
    RAISE EXCEPTION 'T5 FALHOU: delay acima do teto nao foi limitado a 1440 (send_at %)', r.send_at;
  END IF;

  RAISE NOTICE 'T5 OK: delay 0 imediato, teto 1440 e texto padrao';
END $$;

-- ==================== T6: reenfileirar a mesma conversa não duplica ====================
DO $$
DECLARE v_n integer;
BEGIN
  -- convite ja existente para a conversa (ex.: reprocessamento) + encerramento com o mesmo id
  INSERT INTO public.csat_surveys (id, contact_id, conversation_id, status, send_at, message_text)
  VALUES ('d0000000-0000-0000-0000-0000000000b1', 'c0000000-0000-0000-0000-0000000000a1',
          'e0000000-0000-0000-0000-0000000000f3', 'scheduled', now(), 'original');
  INSERT INTO public.conversation_closures (id, contact_id, close_reason)
  VALUES ('e0000000-0000-0000-0000-0000000000f3', 'c0000000-0000-0000-0000-0000000000a1', 'resolved');

  SELECT count(*) INTO v_n FROM public.csat_surveys WHERE conversation_id = 'e0000000-0000-0000-0000-0000000000f3';
  IF v_n <> 1 THEN RAISE EXCEPTION 'T6 FALHOU: % convites para a mesma conversa', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.csat_surveys
                  WHERE conversation_id = 'e0000000-0000-0000-0000-0000000000f3' AND message_text = 'original') THEN
    RAISE EXCEPTION 'T6 FALHOU: o convite original foi sobrescrito';
  END IF;
  RAISE NOTICE 'T6 OK: um convite por conversa (ON CONFLICT DO NOTHING)';
END $$;

-- ==================== T7: consentimento revogado enfileira (o claim veta) ====================
DO $$
DECLARE v_n integer; v_st text;
BEGIN
  INSERT INTO public.conversation_closures (id, contact_id, close_reason)
  VALUES ('e0000000-0000-0000-0000-0000000000f1', 'c0000000-0000-0000-0000-0000000000a3', 'resolved');
  SELECT count(*) INTO v_n FROM public.csat_surveys WHERE conversation_id = 'e0000000-0000-0000-0000-0000000000f1';
  IF v_n <> 1 THEN RAISE EXCEPTION 'T7 FALHOU: contato revoked deveria enfileirar (achou %)', v_n; END IF;

  UPDATE public.csat_surveys SET send_at = now() - interval '1 minute'
   WHERE conversation_id = 'e0000000-0000-0000-0000-0000000000f1';
  SET LOCAL ROLE service_role;
  PERFORM count(*) FROM public.claim_due_csat_surveys(50);
  RESET ROLE;
  SELECT status INTO v_st FROM public.csat_surveys WHERE conversation_id = 'e0000000-0000-0000-0000-0000000000f1';
  IF v_st <> 'failed' THEN RAISE EXCEPTION 'T7 FALHOU: claim deveria marcar revoked como failed (%)', v_st; END IF;
  RAISE NOTICE 'T7 OK: revoked enfileira e o claim o marca failed';
END $$;

-- ==================== T8: erro no enfileiramento não derruba o encerramento ====================
DO $$
DECLARE v_n integer;
BEGIN
  -- CHECK que sempre falha: o INSERT do convite estoura DENTRO do gatilho.
  ALTER TABLE public.csat_surveys ADD CONSTRAINT t8_forca_erro CHECK (false) NOT VALID;

  INSERT INTO public.conversation_closures (id, contact_id, close_reason)
  VALUES ('e0000000-0000-0000-0000-0000000000f2', 'c0000000-0000-0000-0000-0000000000a1', 'resolved');

  ALTER TABLE public.csat_surveys DROP CONSTRAINT t8_forca_erro;

  SELECT count(*) INTO v_n FROM public.conversation_closures WHERE id = 'e0000000-0000-0000-0000-0000000000f2';
  IF v_n <> 1 THEN RAISE EXCEPTION 'T8 FALHOU: encerramento nao foi gravado'; END IF;
  SELECT count(*) INTO v_n FROM public.csat_surveys WHERE conversation_id = 'e0000000-0000-0000-0000-0000000000f2';
  IF v_n <> 0 THEN RAISE EXCEPTION 'T8 FALHOU: convite existe apesar do erro forcado'; END IF;
  RAISE NOTICE 'T8 OK: falha do CSAT vira WARNING e o encerramento persiste';
END $$;

-- ==================== T9: expiração no tick e ACL ====================
DO $$
DECLARE v_old text; v_new text;
BEGIN
  -- isola: so os dois convites abaixo ficam 'scheduled'
  UPDATE public.csat_surveys SET status = 'failed' WHERE status = 'scheduled';
  INSERT INTO public.csat_surveys (id, contact_id, status, send_at, conversation_id, message_text) VALUES
    ('d0000000-0000-0000-0000-0000000000a1', 'c0000000-0000-0000-0000-0000000000a4', 'scheduled', now() - interval '80 hours', 'e0000000-0000-0000-0000-0000000000f9', 'velho'),
    ('d0000000-0000-0000-0000-0000000000a2', 'c0000000-0000-0000-0000-0000000000a5', 'scheduled', now() + interval '2 hours',  'e0000000-0000-0000-0000-0000000000fa', 'futuro');

  -- O tick expira o velho e, sem nenhum convite devido (o outro e futuro), retorna sem
  -- chamar a edge: nao exige Vault nem pg_net no banco local.
  PERFORM public.trigger_csat_dispatch();

  SELECT status INTO v_old FROM public.csat_surveys WHERE id = 'd0000000-0000-0000-0000-0000000000a1';
  SELECT status INTO v_new FROM public.csat_surveys WHERE id = 'd0000000-0000-0000-0000-0000000000a2';
  IF v_old <> 'failed' THEN RAISE EXCEPTION 'T9 FALHOU: convite de 80 h deveria expirar (%)', v_old; END IF;
  IF v_new <> 'scheduled' THEN RAISE EXCEPTION 'T9 FALHOU: convite futuro nao pode expirar (%)', v_new; END IF;

  IF NOT has_function_privilege('service_role', 'public.trigger_csat_dispatch()', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.get_csat_dispatch_cron_secret()', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.fn_enqueue_csat_on_closure()', 'EXECUTE') THEN
    RAISE EXCEPTION 'T9 FALHOU: service_role sem EXECUTE';
  END IF;
  IF has_function_privilege('anon', 'public.trigger_csat_dispatch()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.trigger_csat_dispatch()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.get_csat_dispatch_cron_secret()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.get_csat_dispatch_cron_secret()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.fn_enqueue_csat_on_closure()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.fn_enqueue_csat_on_closure()', 'EXECUTE') THEN
    RAISE EXCEPTION 'T9 FALHOU: anon/authenticated com EXECUTE';
  END IF;
  RAISE NOTICE 'T9 OK: expiracao de 72 h e ACL';
END $$;

-- ==================== T10: segredo no Vault e convite fora do SLA ====================
-- (a) Com Vault no banco, a migration TEM de ter criado o segredo dedicado (antes, o guard
--     de assinatura e o EXCEPTION engoliam a falha e ele nunca existia).
DO $$
BEGIN
  IF to_regclass('vault.secrets') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'csat_dispatch_cron_secret') THEN
      RAISE EXCEPTION 'T10 FALHOU: segredo csat_dispatch_cron_secret ausente no Vault';
    END IF;
    RAISE NOTICE 'T10a OK: segredo dedicado existe no Vault';
  ELSE
    RAISE NOTICE 'T10a PULADO: banco sem schema vault';
  END IF;
END $$;

-- (b) A mensagem do convite (sender agent, agent_id nulo, texto = convite 'sent') NAO vira
--     primeira resposta em conversation_sla; resposta de atendente com agent_id continua
--     registrando (controle).
INSERT INTO public.messages (contact_id, sender, content, message_type, status, created_at) VALUES
  ('c0000000-0000-0000-0000-0000000000a4', 'contact', 'Preciso de ajuda', 'text', 'received', now() - interval '10 minutes'),
  ('c0000000-0000-0000-0000-0000000000a5', 'contact', 'Preciso de ajuda', 'text', 'received', now() - interval '10 minutes');
DELETE FROM public.conversation_sla WHERE contact_id IN
  ('c0000000-0000-0000-0000-0000000000a4', 'c0000000-0000-0000-0000-0000000000a5');
INSERT INTO public.csat_surveys (id, contact_id, status, send_at, conversation_id, message_text) VALUES
  ('d0000000-0000-0000-0000-0000000000b1', 'c0000000-0000-0000-0000-0000000000a4', 'sent', now() - interval '1 minute',
   'e0000000-0000-0000-0000-0000000000fb', 'Ola Davi! Avalie de 1 a 5.');

DO $$
DECLARE v_n integer;
BEGIN
  -- como a edge grava: sender agent, agent_id nulo, status sent, texto do convite (com espacos nas pontas)
  INSERT INTO public.messages (contact_id, sender, content, message_type, status, is_read, created_at)
  VALUES ('c0000000-0000-0000-0000-0000000000a4', 'agent', ' Ola Davi! Avalie de 1 a 5. ', 'text', 'sent', true, now() - interval '5 minutes');
  SELECT count(*) INTO v_n FROM public.conversation_sla
   WHERE contact_id = 'c0000000-0000-0000-0000-0000000000a4' AND first_response_at IS NOT NULL;
  IF v_n <> 0 THEN RAISE EXCEPTION 'T10 FALHOU: convite CSAT registrou primeira resposta no SLA (% linha(s))', v_n; END IF;

  -- controle: atendente com agent_id responde outro contato sem resposta -> SLA registrado
  INSERT INTO public.messages (contact_id, sender, content, message_type, status, agent_id, created_at)
  VALUES ('c0000000-0000-0000-0000-0000000000a5', 'agent', 'Ola, ja te ajudo', 'text', 'sent',
          'a0000000-0000-0000-0000-0000000000a1', now() - interval '5 minutes');
  SELECT count(*) INTO v_n FROM public.conversation_sla
   WHERE contact_id = 'c0000000-0000-0000-0000-0000000000a5' AND first_response_at IS NOT NULL;
  IF v_n <> 1 THEN RAISE EXCEPTION 'T10 FALHOU: resposta de atendente deveria registrar SLA (% linha(s))', v_n; END IF;
  RAISE NOTICE 'T10b OK: convite CSAT nao suja o SLA; resposta de atendente continua registrando';
END $$;

ROLLBACK;
