-- RASCUNHO gerado por conferir-entrega.py a partir da estrutura real. Leia, complete o que estiver em FALTA e rode a conferencia de novo.
\set ON_ERROR_STOP on
BEGIN;
DROP POLICY IF EXISTS "automation_tag_events_deny_clientes" ON public.automation_tag_events;
CREATE OR REPLACE FUNCTION public.automation_trigger_matches(p_trigger_type text, p_trigger_config jsonb, p_content text, p_contact_id uuid, p_connection_id uuid, p_at timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_keywords text[];
  v_horario record;
  v_local timestamp;
  v_aberto boolean;
BEGIN
  CASE p_trigger_type
    WHEN 'new_message' THEN
      RETURN true;

    WHEN 'keyword' THEN
      -- `keywords` é a chave que a UI grava (automationConstants.TRIGGER_CONFIG_FIELDS).
      -- Aceita string única por retrocompatibilidade.
      IF jsonb_typeof(p_trigger_config->'keywords') = 'array' THEN
        SELECT array_agg(lower(btrim(value)))
          INTO v_keywords
          FROM jsonb_array_elements_text(p_trigger_config->'keywords') AS value
         WHERE btrim(value) <> '';
      ELSIF jsonb_typeof(p_trigger_config->'keywords') = 'string' THEN
        SELECT array_agg(lower(btrim(part)))
          INTO v_keywords
          FROM unnest(string_to_array(p_trigger_config->>'keywords', ',')) AS part
         WHERE btrim(part) <> '';
      END IF;

      IF v_keywords IS NULL OR array_length(v_keywords, 1) IS NULL THEN
        RETURN false;
      END IF;
      IF p_content IS NULL OR btrim(p_content) = '' THEN
        RETURN false;
      END IF;
      RETURN EXISTS (
        SELECT 1 FROM unnest(v_keywords) AS k WHERE lower(p_content) LIKE '%' || k || '%'
      );

    WHEN 'time_inactive' THEN
      -- Depende de relógio e de última mensagem: o disparo real é feito pelo job
      -- public.run_automation_time_inactive(); aqui só validamos a configuração.
      RETURN COALESCE((p_trigger_config->>'minutes')::integer > 0, false);

    WHEN 'tag_added' THEN
      -- O chamador é o caminho que adicionou a tag; o executor confere a tag
      -- contra o contato no momento do disparo.
      RETURN COALESCE(btrim(p_trigger_config->>'tag_id'), '') <> '';

    WHEN 'business_hours' THEN
      IF p_connection_id IS NULL THEN
        RETURN false;
      END IF;
      SELECT * INTO v_horario
        FROM public.business_hours bh
       WHERE bh.whatsapp_connection_id = p_connection_id
         AND bh.day_of_week = EXTRACT(DOW FROM p_at)::integer
       LIMIT 1;
      IF NOT FOUND THEN
        RETURN false;  -- sem horário declarado não há como dizer que é fora do expediente
      END IF;
      IF NOT v_horario.is_open THEN
        RETURN true;
      END IF;
      v_local := p_at AT TIME ZONE 'America/Sao_Paulo';
      v_aberto := v_local::time >= v_horario.open_time AND v_local::time < v_horario.close_time;
      RETURN NOT v_aberto;

    ELSE
      RETURN false;
  END CASE;
EXCEPTION
  WHEN OTHERS THEN
    -- Configuração malformada nunca derruba o webhook: a automação apenas não casa.
    RETURN false;
END;
$function$;
CREATE OR REPLACE FUNCTION public.enroll_followup_sequence(p_contact_id uuid, p_trigger_event text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_seq record;
  v_primeiro record;
  v_inscritos integer := 0;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'enroll_followup_sequence: acesso restrito ao service_role' USING ERRCODE = '42501';
  END IF;

  IF p_contact_id IS NULL OR p_trigger_event IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'p_contact_id e p_trigger_event sao obrigatorios');
  END IF;

  FOR v_seq IN
    SELECT s.id, s.name
      FROM public.followup_sequences s
     WHERE s.is_active AND s.trigger_event = p_trigger_event
  LOOP
    -- Uma inscrição ativa por contato e sequência: reentrar não reinicia o envio
    -- nem duplica os passos já entregues.
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM public.followup_executions fe
       WHERE fe.sequence_id = v_seq.id
         AND fe.contact_id = p_contact_id
         AND fe.status IN ('pending', 'running')
    );

    SELECT st.step_order, st.delay_hours
      INTO v_primeiro
      FROM public.followup_steps st
     WHERE st.sequence_id = v_seq.id AND st.is_active
     ORDER BY st.step_order
     LIMIT 1;

    CONTINUE WHEN NOT FOUND;

    INSERT INTO public.followup_executions (
      sequence_id, contact_id, current_step, status, started_at, next_step_at
    ) VALUES (
      v_seq.id, p_contact_id, 0, 'pending', now(),
      now() + make_interval(hours => v_primeiro.delay_hours)
    );

    v_inscritos := v_inscritos + 1;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'inscritos', v_inscritos);
END;
$function$;
CREATE OR REPLACE FUNCTION public.fn_enqueue_csat_on_closure()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$;
CREATE OR REPLACE FUNCTION public.run_automation_time_inactive_tick()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM set_config('role', 'service_role', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  RETURN public.run_automation_time_inactive();
END;
$function$;
-- Trocar 7 args por 6 e trocar assinatura: o CREATE OR REPLACE sozinho deixaria as duas no ar.
DROP FUNCTION IF EXISTS public.run_automations(text, uuid, text, text, uuid, uuid, timestamptz);
CREATE OR REPLACE FUNCTION public.run_automations(p_event text, p_contact_id uuid, p_content text DEFAULT NULL::text, p_event_key text DEFAULT NULL::text, p_connection_id uuid DEFAULT NULL::uuid, p_agent_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_automation record;
  v_action jsonb;
  v_applied text[] := '{}';
  v_skipped text[] := '{}';
  v_execution_id uuid;
  v_message_id uuid;
  v_matched text;
  v_keywords text[];
  v_total integer := 0;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'run_automations: acesso restrito ao service_role' USING ERRCODE = '42501';
  END IF;

  IF p_event IS NULL OR p_contact_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'p_event e p_contact_id sao obrigatorios');
  END IF;

  FOR v_automation IN
    SELECT a.id, a.name, a.trigger_type, a.trigger_config, a.actions
      FROM public.automations a
     WHERE a.is_active
       AND a.trigger_type = p_event
     ORDER BY a.created_at
  LOOP
    CONTINUE WHEN NOT public.automation_trigger_matches(
      v_automation.trigger_type, v_automation.trigger_config, p_content,
      p_contact_id, p_connection_id, now()
    );

    -- Marca a palavra que casou (auditoria legível no histórico da UI).
    v_matched := NULL;
    IF v_automation.trigger_type = 'keyword' THEN
      IF jsonb_typeof(v_automation.trigger_config->'keywords') = 'array' THEN
        SELECT array_agg(lower(btrim(value))) INTO v_keywords
          FROM jsonb_array_elements_text(v_automation.trigger_config->'keywords') AS value;
      ELSE
        SELECT array_agg(lower(btrim(part))) INTO v_keywords
          FROM unnest(string_to_array(COALESCE(v_automation.trigger_config->>'keywords', ''), ',')) AS part;
      END IF;
      SELECT k INTO v_matched
        FROM unnest(COALESCE(v_keywords, '{}'::text[])) AS k
       WHERE p_content IS NOT NULL AND lower(p_content) LIKE '%' || k || '%'
       LIMIT 1;
    END IF;

    v_applied := '{}';
    v_skipped := '{}';

    FOR v_action IN SELECT jsonb_array_elements(COALESCE(v_automation.actions, '[]'::jsonb))
    LOOP
      BEGIN
        CASE v_action->>'type'
          WHEN 'send_message' THEN
            IF COALESCE(btrim(v_action->'config'->>'message'), '') = '' THEN
              v_skipped := array_append(v_skipped, 'send_message: mensagem vazia');
              CONTINUE;
            END IF;
            INSERT INTO public.messages (
              contact_id, whatsapp_connection_id, sender, content, message_type,
              status, client_message_id
            ) VALUES (
              p_contact_id,
              p_connection_id,
              'agent',
              v_action->'config'->>'message',
              'text',
              'pending',
              gen_random_uuid()
            )
            RETURNING id INTO v_message_id;
            v_applied := array_append(v_applied, 'send_message:' || v_message_id::text);

          WHEN 'assign_agent' THEN
            IF COALESCE(btrim(v_action->'config'->>'agent_id'), '') = '' THEN
              v_skipped := array_append(v_skipped, 'assign_agent: agente nao informado');
              CONTINUE;
            END IF;
            IF p_agent_id IS NOT NULL AND p_agent_id::text = v_action->'config'->>'agent_id' THEN
              SELECT assigned_to INTO v_matched FROM public.contacts WHERE id = p_contact_id;
            END IF;
            UPDATE public.contacts
               SET assigned_to = (v_action->'config'->>'agent_id')::uuid,
                   updated_at = now()
             WHERE id = p_contact_id;
            INSERT INTO public.conversation_events (contact_id, event_type, to_agent_id, metadata, performed_by)
            VALUES (
              p_contact_id, 'assignment_changed',
              (v_action->'config'->>'agent_id')::uuid,
              jsonb_build_object('source', 'automation', 'automation_id', v_automation.id),
              NULL
            );
            v_applied := array_append(v_applied, 'assign_agent:' || (v_action->'config'->>'agent_id'));

          WHEN 'add_tag' THEN
            IF COALESCE(btrim(v_action->'config'->>'tag_id'), '') = '' THEN
              v_skipped := array_append(v_skipped, 'add_tag: tag nao informada');
              CONTINUE;
            END IF;
            -- `contacts.tags` é text[]; append idempotente sem duplicar.
            UPDATE public.contacts
               SET tags = (
                     SELECT array_agg(DISTINCT t ORDER BY t)
                       FROM unnest(COALESCE(tags, '{}'::text[]) || (v_action->'config'->>'tag_id')::text) AS t
                   ),
                   updated_at = now()
             WHERE id = p_contact_id;
            v_applied := array_append(v_applied, 'add_tag:' || (v_action->'config'->>'tag_id'));

          WHEN 'send_notification' THEN
            IF COALESCE(btrim(v_action->'config'->>'message'), '') = '' THEN
              v_skipped := array_append(v_skipped, 'send_notification: mensagem vazia');
              CONTINUE;
            END IF;
            -- Notifica quem cuida do atendimento: responsável atual ou, na falta,
            -- todo admin/supervisor da equipe.
            INSERT INTO public.notifications (user_id, title, message, type, metadata, dedupe_key)
            SELECT destino, 'Automacao: ' || v_automation.name,
                   v_action->'config'->>'message',
                   COALESCE(v_action->'config'->>'priority', 'info'),
                   jsonb_build_object('source', 'automation', 'automation_id', v_automation.id,
                                      'contact_id', p_contact_id),
                   'automation:' || v_automation.id || ':' || p_contact_id || ':' || v_automation.trigger_type
              FROM (
                SELECT assigned_to AS destino FROM public.contacts WHERE id = p_contact_id AND assigned_to IS NOT NULL
                UNION
                SELECT ur.user_id AS destino FROM public.user_roles ur
                 WHERE ur.role IN ('admin', 'supervisor')
                   AND NOT EXISTS (SELECT 1 FROM public.contacts c WHERE c.id = p_contact_id AND c.assigned_to IS NOT NULL)
              ) alvo
            ON CONFLICT (dedupe_key) DO NOTHING;
            v_applied := array_append(v_applied, 'send_notification');

          WHEN 'close_conversation' THEN
            PERFORM public.close_conversation_atomic(
              p_contact_id,
              gen_random_uuid(),
              COALESCE(v_action->'config'->>'reason', 'automation'),
              NULL, NULL,
              'Encerrado pela automacao ' || v_automation.name
            );
            v_applied := array_append(v_applied, 'close_conversation');

          ELSE
            v_skipped := array_append(v_skipped, COALESCE(v_action->>'type', 'sem tipo') || ': acao desconhecida');
        END CASE;
      EXCEPTION
        WHEN unique_violation THEN
          -- Já aplicado neste mesmo fato: repetir não é erro, é idempotência.
          v_skipped := array_append(v_skipped, COALESCE(v_action->>'type', '?') || ': ja aplicado');
        WHEN OTHERS THEN
          -- Uma ação quebrada não impede as outras: registra e segue.
          v_skipped := array_append(v_skipped, COALESCE(v_action->>'type', '?') || ': ' || SQLERRM);
      END;
    END LOOP;

    -- Log com deduplicação por (automação, fato de origem). Conflito significa
    -- que esta automação já tratou este fato: nada é reaplicado.
    INSERT INTO public.automation_executions (
      automation_id, contact_id, trigger_type, event_key, matched_keyword,
      actions_planned, actions_applied, actions_skipped
    ) VALUES (
      v_automation.id, p_contact_id, v_automation.trigger_type,
      COALESCE(p_event_key, v_automation.id::text || ':' || p_contact_id::text || ':' || clock_timestamp()::text),
      v_matched, COALESCE(v_automation.actions, '[]'::jsonb),
      to_jsonb(v_applied), to_jsonb(v_skipped)
    )
    ON CONFLICT (automation_id, event_key) DO NOTHING
    RETURNING id INTO v_execution_id;

    CONTINUE WHEN v_execution_id IS NULL;

    UPDATE public.automations
       SET last_triggered_at = now(),
           trigger_count = trigger_count + 1
     WHERE id = v_automation.id;

    v_total := v_total + 1;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'executadas', v_total);
END;
$function$;
CREATE OR REPLACE FUNCTION public.trg_enroll_followup_on_close()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM public.enroll_followup_sequence(NEW.contact_id, 'ticket_resolved');
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'trg_enroll_followup_on_close: %', SQLERRM;
    RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.trg_run_automations_on_tag_added()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_nova text;
BEGIN
  IF NEW.tags IS NULL OR NEW.tags IS NOT DISTINCT FROM OLD.tags THEN
    RETURN NEW;
  END IF;

  FOR v_nova IN
    SELECT DISTINCT t FROM unnest(NEW.tags) AS t
     WHERE t <> ALL (COALESCE(OLD.tags, '{}'::text[]))
  LOOP
    PERFORM public.run_automations(
      'tag_added', NEW.id, NULL,
      'tag_added:' || v_nova || ':' || NEW.id::text,
      NEW.whatsapp_connection_id, NEW.assigned_to
    );
  END LOOP;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'trg_run_automations_on_tag_added: %', SQLERRM;
    RETURN NEW;
END;
$function$;
DROP FUNCTION IF EXISTS contact_conversation_key(uuid,timestamp with time zone);
DROP FUNCTION IF EXISTS run_automation_tag_events(integer);
-- run_automations com o timestamp no fim nunca existiu: na 20261229113000 a
-- p_at ficou antes de p_agent_id. DROP com assinatura errada nao faz nada e
-- a funcao de 7 args fica no lugar depois de desfeita.
DROP FUNCTION IF EXISTS run_automations(text,uuid,text,text,uuid,uuid,uuid,timestamp with time zone);

DO $g$ BEGIN IF EXISTS (SELECT 1 FROM automation_executions WHERE "idempotentes" IS NOT NULL) THEN RAISE EXCEPTION 'desfazer recusado: automation_executions.idempotentes tem dado'; END IF; ALTER TABLE automation_executions DROP COLUMN IF EXISTS "idempotentes"; END $g$;
-- A tabela automation_tag_events nasce na 20261229113000: quem a apaga e a
-- volta dela, nao esta. Aqui so o que esta migration acrescentou.
-- Devolve a 6 args com os acessos que ela tinha antes da 20261229130000.
REVOKE ALL ON FUNCTION run_automations(text,uuid,text,text,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION run_automations(text,uuid,text,text,uuid,uuid) TO service_role;

COMMIT;
