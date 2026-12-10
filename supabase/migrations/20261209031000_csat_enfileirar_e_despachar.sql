-- 20261209031000_csat_enfileirar_e_despachar
--
-- CSAT ponta a ponta (cluster C6, L-12 de docs/pendencias): o ciclo da pesquisa e
-- agendar -> enviar -> capturar. Só o terceiro passo existia (fn_capture_csat_replies,
-- cron 'csat-reply-capture-tick', migration 20261015210626_csat_pipeline.sql).
--
-- Medido em produção (tnnnlkbymytvtqngbbqh, leitura, 09/12/2026): csat_surveys = 0
-- linhas, csat_auto_config = 0 linhas. Nada cria convite 'scheduled' (o fechamento é
-- close_conversation_atomic -> conversation_closures, que não olha csat_auto_config) e
-- nada chama claim_due_csat_surveys nem envia a mensagem (não havia edge de CSAT).
--
-- O que esta migration faz (aditiva; nada é removido):
--   1. Segredo DEDICADO do job no Vault (csat_dispatch_cron_secret), criado só se
--      ausente, com valor aleatório gerado in-db (falha de criação aborta a migration); RPC SECURITY DEFINER para a edge ler
--      o mesmo segredo (padrão de 20261130150000_auto_close_conversations_cron.sql).
--   2. fn_enqueue_csat_on_closure + trigger AFTER INSERT em conversation_closures:
--      lê csat_auto_config e grava o convite 'scheduled' em csat_surveys. Nunca barra
--      o encerramento: qualquer erro vira WARNING e a conversa fecha normalmente.
--   2b. messages_sla_first_response_trigger passa a ignorar a mensagem do convite (sender
--      'agent' sem agent_id e com o texto de um convite 'sent'): não vira primeira resposta no SLA.
--   3. trigger_csat_dispatch + job pg_cron 'csat-dispatch-tick' (1 min): chama a edge
--      csat-dispatch (supabase/functions/csat-dispatch/index.ts) via pg_net, com os
--      headers de gateway de 20261204220000_auto_close_cron_gateway_headers.sql
--      (apikey/Authorization com a anon key do Vault + x-cron-secret dedicado). Só
--      chama a edge quando há convite devido; antes disso, expira convites 'scheduled'
--      parados há mais de 72 h (janela de resposta): o claim deixa 'scheduled' o convite
--      barrado pelo cooldown de 30 dias e, sem esta expiração, ele sairia dias depois,
--      fora de contexto, e o tick chamaria a edge para sempre por causa dele.
--
-- Regras de negócio (decisão do plano C6):
--   * Só enfileira com csat_auto_config.is_enabled = true.
--   * Não enfileira encerramento por spam, duplicado, transferido, sem resposta do
--     cliente nem inatividade (encerramento automático): o cliente não foi atendido.
--   * Um convite por conversa: ON CONFLICT (conversation_id) DO NOTHING (índice único
--     parcial uq_csat_surveys_conversation). conversation_id = id do encerramento.
--   * send_at = momento do encerramento + delay_minutes (0 a 1440; 0 = imediato).
--   * message_text = modelo já renderizado com {name}, {agent} e {queue}.
--   * Contato com consent_status 'revoked' NÃO é filtrado aqui: o claim o marca
--     'failed' (regra única, no claim).
--
-- Nenhum segredo neste arquivo. Aplicar depois do merge e do deploy da edge csat-dispatch
-- (docs/agentes/banco.md): se aplicar antes, o tick chama a edge ainda inexistente e o
-- gateway devolve 404 até o deploy, sem efeito no banco.
--
-- rollback:
--   SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'csat-dispatch-tick';
--   DROP TRIGGER IF EXISTS trg_enqueue_csat_on_closure ON public.conversation_closures;
--   DROP FUNCTION IF EXISTS public.fn_enqueue_csat_on_closure();
--   DROP FUNCTION IF EXISTS public.trigger_csat_dispatch();
--   DROP FUNCTION IF EXISTS public.get_csat_dispatch_cron_secret();
--   recriar public.messages_sla_first_response_trigger() com o corpo de 20261006211248
--   (seção 2b abaixo)
--   (o segredo pode ficar no Vault; convites já gravados em csat_surveys ficam)

-- ---------------------------------------------------------------------------
-- 1) Segredo dedicado do cron + RPC de leitura para a edge
-- ---------------------------------------------------------------------------
-- Sem guard de assinatura (em produção a função é vault.create_secret(text,text,text,uuid),
-- e um guard de 3 args dava NULL e pulava a criação em silêncio) e SEM EXCEPTION: se o
-- Vault existe e a criação falha, a migration falha em vez de seguir sem segredo
-- (mesmo padrão de 20261130150000_auto_close_conversations_cron.sql). Só a ausência do
-- schema vault (replay local sem a extensão) vira NOTICE.
DO $$
BEGIN
  IF to_regclass('vault.secrets') IS NULL THEN
    RAISE NOTICE 'csat-dispatch: supabase_vault ausente - segredo nao criado neste ambiente.';
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'csat_dispatch_cron_secret') THEN
    PERFORM vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'csat_dispatch_cron_secret',
      'Credencial de maquina do cron de csat-dispatch (pg_cron -> edge, CSAT L-12). Gerada in-db 2026-12-09. NUNCA logar.'
    );
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.get_csat_dispatch_cron_secret()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_secret text;
BEGIN
  IF to_regclass('vault.decrypted_secrets') IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets
  WHERE name = 'csat_dispatch_cron_secret'
  LIMIT 1;
  RETURN v_secret;
END;
$$;

REVOKE ALL ON FUNCTION public.get_csat_dispatch_cron_secret() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_csat_dispatch_cron_secret() TO service_role;

-- ---------------------------------------------------------------------------
-- 2) Enfileirar o convite no encerramento da conversa
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_enqueue_csat_on_closure()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cfg        public.csat_auto_config%ROWTYPE;
  v_contact    RECORD;
  v_agent_id   uuid;
  v_agent_name text;
  v_queue_name text;
  v_template   text;
  v_delay      integer;
BEGIN
  -- Encerramento em que o cliente não foi atendido não gera pesquisa.
  IF NEW.close_reason IN ('spam', 'duplicate', 'transferred', 'no_response', 'inactivity') THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_cfg
  FROM public.csat_auto_config
  ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST
  LIMIT 1;
  IF NOT FOUND OR COALESCE(v_cfg.is_enabled, false) IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  -- assigned_to ainda está preenchido: close_conversation_atomic insere o
  -- encerramento ANTES de atualizar o contato. Fallback: quem encerrou.
  SELECT c.name, c.assigned_to, c.queue_id
    INTO v_contact
  FROM public.contacts c
  WHERE c.id = NEW.contact_id AND c.deleted_at IS NULL;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  v_agent_id := COALESCE(v_contact.assigned_to, NEW.closed_by);
  IF v_agent_id IS NOT NULL THEN
    SELECT p.name INTO v_agent_name FROM public.profiles p WHERE p.id = v_agent_id;
  END IF;
  IF v_contact.queue_id IS NOT NULL THEN
    SELECT q.name INTO v_queue_name FROM public.queues q WHERE q.id = v_contact.queue_id;
  END IF;

  v_template := COALESCE(
    NULLIF(btrim(v_cfg.message_template), ''),
    E'Olá {name}! Como foi seu atendimento? Avalie de 1 a 5 ⭐\n\n1️⃣ Péssimo\n2️⃣ Ruim\n3️⃣ Regular\n4️⃣ Bom\n5️⃣ Excelente'
  );
  v_template := replace(v_template, '{name}',  COALESCE(NULLIF(btrim(v_contact.name), ''), 'cliente'));
  v_template := replace(v_template, '{agent}', COALESCE(NULLIF(btrim(v_agent_name), ''), 'nosso time'));
  v_template := replace(v_template, '{queue}', COALESCE(NULLIF(btrim(v_queue_name), ''), 'atendimento'));

  v_delay := LEAST(GREATEST(COALESCE(v_cfg.delay_minutes, 0), 0), 1440);

  INSERT INTO public.csat_surveys (
    contact_id, agent_id, conversation_id, conversation_resolved_at,
    status, send_at, message_text
  ) VALUES (
    NEW.contact_id, v_agent_id, NEW.id, NEW.created_at,
    'scheduled', NEW.created_at + make_interval(mins => v_delay), v_template
  )
  ON CONFLICT (conversation_id) WHERE conversation_id IS NOT NULL DO NOTHING;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- A pesquisa é acessória: jamais impede o encerramento da conversa.
  RAISE WARNING 'fn_enqueue_csat_on_closure: convite nao gravado (%): %', SQLSTATE, SQLERRM;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_enqueue_csat_on_closure() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_enqueue_csat_on_closure() TO service_role;

DROP TRIGGER IF EXISTS trg_enqueue_csat_on_closure ON public.conversation_closures;
CREATE TRIGGER trg_enqueue_csat_on_closure
  AFTER INSERT ON public.conversation_closures
  FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_csat_on_closure();

-- ---------------------------------------------------------------------------
-- 2b) O convite não conta como primeira resposta do atendente (SLA)
-- ---------------------------------------------------------------------------
-- A edge csat-dispatch grava o convite em messages com sender 'agent' (messages_sender_check
-- só aceita 'agent'/'contact'), status 'sent' e agent_id nulo: é exatamente o que dispara
-- trg_messages_sla_first_response. Se o cliente escreveu por último e o encerramento foi
-- sem resposta dele, register_first_response_internal gravaria uma "primeira resposta"
-- falsa em conversation_sla. Mesma função do gatilho (20261006211248), com um único
-- desvio: pula a mensagem sem agente cujo texto é o de um convite 'sent' do mesmo
-- contato. Atendente humano sempre tem agent_id, então nada legítimo é pulado.
-- rollback: recriar a função com o corpo de 20261006211248_sla_first_response_delivery_timestamp.sql.
CREATE OR REPLACE FUNCTION public.messages_sla_first_response_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.agent_id IS NULL AND EXISTS (
    SELECT 1
      FROM public.csat_surveys cs
     WHERE cs.contact_id = NEW.contact_id
       AND cs.status = 'sent'
       AND btrim(cs.message_text) = btrim(NEW.content)
  ) THEN
    RETURN NULL;
  END IF;

  -- Instante da resposta = quando a mensagem EFETIVAMENTE saiu (status sent),
  -- nao quando foi criada. O created_at segue como fronteira de ordenacao.
  PERFORM public.register_first_response_internal(
    NEW.contact_id,
    coalesce(NEW.status_updated_at, NEW.created_at),
    NEW.created_at
  );
  RETURN NULL;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3) Tick do envio (pg_cron -> edge csat-dispatch)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trigger_csat_dispatch()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cron_secret text;
  v_anon_key text;
BEGIN
  -- Convite parado além da janela de resposta (72 h) não faz mais sentido: encerra.
  UPDATE public.csat_surveys
     SET status = 'failed'
   WHERE status = 'scheduled'
     AND send_at < now() - interval '72 hours';

  -- Nada devido: não chama a edge (evita 1440 invocações/dia sem efeito).
  IF NOT EXISTS (
    SELECT 1 FROM public.csat_surveys WHERE status = 'scheduled' AND send_at <= now()
  ) THEN
    RETURN;
  END IF;

  SELECT decrypted_secret INTO v_cron_secret
  FROM vault.decrypted_secrets WHERE name = 'csat_dispatch_cron_secret' LIMIT 1;
  IF v_cron_secret IS NULL THEN
    RAISE EXCEPTION 'csat_dispatch: segredo dedicado ausente no Vault';
  END IF;

  SELECT decrypted_secret INTO v_anon_key
  FROM vault.decrypted_secrets WHERE name = 'zapp_anon_key' LIMIT 1;
  IF v_anon_key IS NULL THEN
    RAISE EXCEPTION 'csat_dispatch: zapp_anon_key ausente no Vault (gateway recusaria o POST)';
  END IF;

  PERFORM net.http_post(
    url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/csat-dispatch',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_anon_key,
      'Authorization', 'Bearer ' || v_anon_key,
      'x-cron-secret', v_cron_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
END;
$$;

REVOKE ALL ON FUNCTION public.trigger_csat_dispatch() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trigger_csat_dispatch() TO service_role;

DO $$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'csat-dispatch: pg_cron ausente - agendamento nao aplicado neste ambiente.';
    RETURN;
  END IF;
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'csat-dispatch-tick';
  PERFORM cron.schedule(
    'csat-dispatch-tick',
    '* * * * *',
    'SELECT public.trigger_csat_dispatch()'
  );
END
$$;
