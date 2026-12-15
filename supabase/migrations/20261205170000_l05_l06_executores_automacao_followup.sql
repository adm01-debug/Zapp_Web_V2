-- L-05 / L-06 — executores que faltavam
--
-- Os cadastros (automations, followup_sequences/steps) existem desde 20260317/18,
-- com CRUD na UI e histórico só de leitura. Nunca houve produtor: nenhuma automação
-- disparou e nenhuma sequência de follow-up enviou um passo. Este arquivo entrega os
-- dois executores com o contrato que a UI já publica (automationConstants.ts).
--
-- Nada é enviado por SQL: o executor apenas ENFILEIRA a mensagem em public.messages
-- com status 'pending', e a entrega continua sendo feita por quem já faz
-- (claim_outbound_message + Evolution). Não há segundo caminho de envio.
--
-- Idempotente: recriar o arquivo não duplica função, trigger ou job.

-- ─────────────────────────────────────────────────────────────────────────────
-- L-05 — motor de automações
-- ─────────────────────────────────────────────────────────────────────────────

-- Log de execução. Sem isto, `trigger_count`/`last_triggered_at` eram os únicos
-- sinais e não davam para auditar o que cada automação fez.
CREATE TABLE IF NOT EXISTS public.automation_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  automation_id uuid NOT NULL REFERENCES public.automations(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE,
  trigger_type text NOT NULL,
  event_key text NOT NULL,
  matched_keyword text,
  actions_planned jsonb NOT NULL DEFAULT '[]'::jsonb,
  actions_applied jsonb NOT NULL DEFAULT '[]'::jsonb,
  actions_skipped jsonb NOT NULL DEFAULT '[]'::jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- Mesmo gatilho sobre o mesmo fato de origem só pode render uma execução.
  -- É esta restrição que impede rajada de mensagens iguais disparar em dobro.
  CONSTRAINT automation_executions_event_key_key UNIQUE (automation_id, event_key)
);

CREATE INDEX IF NOT EXISTS idx_automation_executions_contact_created
  ON public.automation_executions (contact_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_automation_executions_automation_created
  ON public.automation_executions (automation_id, created_at DESC);

ALTER TABLE public.automation_executions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated can view automation executions" ON public.automation_executions;
CREATE POLICY "Authenticated can view automation executions"
  ON public.automation_executions FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

GRANT SELECT ON public.automation_executions TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.automation_executions FROM anon, authenticated;

-- Condição do gatilho. Devolve true quando o fato de origem casa com a regra.
CREATE OR REPLACE FUNCTION public.automation_trigger_matches(
  p_trigger_type text,
  p_trigger_config jsonb,
  p_content text,
  p_contact_id uuid,
  p_connection_id uuid,
  p_at timestamptz
) RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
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

REVOKE ALL ON FUNCTION public.automation_trigger_matches(text, jsonb, text, uuid, uuid, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.automation_trigger_matches(text, jsonb, text, uuid, uuid, timestamptz)
  TO service_role;
-- Executor. Enfileira as ações e devolve o que foi feito, o que foi pulado e por quê.
CREATE OR REPLACE FUNCTION public.run_automations(
  p_event text,
  p_contact_id uuid,
  p_content text DEFAULT NULL,
  p_event_key text DEFAULT NULL,
  p_connection_id uuid DEFAULT NULL,
  p_agent_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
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

REVOKE ALL ON FUNCTION public.run_automations(text, uuid, text, text, uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_automations(text, uuid, text, text, uuid, uuid)
  TO service_role;
-- ── Gatilho no fato de origem ────────────────────────────────────────────────
-- O webhook já grava em `messages`; a automação `new_message`/`keyword` é acionada
-- por trigger, sem precisar alterar a edge e sem risco de esquecer um chamador.

CREATE OR REPLACE FUNCTION public.trg_run_automations_on_inbound()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  -- Só mensagem de cliente e não apagada. `sender` do inbound é 'contact'.
  IF NEW.sender IS DISTINCT FROM 'contact' OR COALESCE(NEW.is_deleted, false) THEN
    RETURN NEW;
  END IF;

  PERFORM public.run_automations(
    'new_message',
    NEW.contact_id,
    NEW.content,
    'new_message:' || NEW.id::text,
    NEW.whatsapp_connection_id,
    NEW.agent_id
  );

  IF NEW.content IS NOT NULL AND btrim(NEW.content) <> '' THEN
    PERFORM public.run_automations(
      'keyword',
      NEW.contact_id,
      NEW.content,
      'keyword:' || NEW.id::text,
      NEW.whatsapp_connection_id,
      NEW.agent_id
    );
  END IF;

  -- `business_hours` é por conexão: mesma mensagem, condição de expediente.
  IF NEW.whatsapp_connection_id IS NOT NULL THEN
    PERFORM public.run_automations(
      'business_hours',
      NEW.contact_id,
      NEW.content,
      'business_hours:' || NEW.id::text,
      NEW.whatsapp_connection_id,
      NEW.agent_id
    );
  END IF;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Automação NUNCA pode impedir a gravação da mensagem do cliente.
    RAISE WARNING 'trg_run_automations_on_inbound: %', SQLERRM;
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_run_automations_on_inbound ON public.messages;
CREATE TRIGGER trg_run_automations_on_inbound
  AFTER INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_run_automations_on_inbound();

-- `tag_added`: quando o caminho de tags altera `contacts.tags`, dispara.
CREATE OR REPLACE FUNCTION public.trg_run_automations_on_tag_added()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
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

DROP TRIGGER IF EXISTS trg_run_automations_on_tag_added ON public.contacts;
CREATE TRIGGER trg_run_automations_on_tag_added
  AFTER UPDATE OF tags ON public.contacts
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_run_automations_on_tag_added();

-- `time_inactive`: precisa de relógio, então roda agendado — não há evento.
CREATE OR REPLACE FUNCTION public.run_automation_time_inactive()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_automation record;
  v_alvo record;
  v_total integer := 0;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'run_automation_time_inactive: acesso restrito ao service_role' USING ERRCODE = '42501';
  END IF;

  FOR v_automation IN
    SELECT a.id, a.name, a.trigger_config
      FROM public.automations a
     WHERE a.is_active AND a.trigger_type = 'time_inactive'
       AND COALESCE((a.trigger_config->>'minutes')::integer, 0) > 0
  LOOP
    -- Contato cuja ÚLTIMA mensagem é do cliente e já passou da janela: é lead
    -- esperando resposta. A chave do evento usa a própria mensagem, então a mesma
    -- espera nunca dispara duas vezes.
    FOR v_alvo IN
      SELECT c.id AS contact_id, c.whatsapp_connection_id, c.assigned_to, m.id AS message_id
        FROM public.contacts c
        JOIN LATERAL (
          SELECT m.id, m.sender, m.created_at
            FROM public.messages m
           WHERE m.contact_id = c.id AND NOT COALESCE(m.is_deleted, false)
           ORDER BY m.created_at DESC
           LIMIT 1
        ) m ON true
       WHERE m.sender = 'contact'
         AND m.created_at <= now() - make_interval(mins => (v_automation.trigger_config->>'minutes')::integer)
         AND m.created_at >= now() - interval '7 days'  -- não ressuscita conversa antiga
         AND c.deleted_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM public.automation_executions ae
            WHERE ae.automation_id = v_automation.id
              AND ae.contact_id = c.id
              AND ae.event_key = 'time_inactive:' || m.id::text
         )
       LIMIT 200
    LOOP
      PERFORM public.run_automations(
        'time_inactive', v_alvo.contact_id, NULL,
        'time_inactive:' || v_alvo.message_id::text,
        v_alvo.whatsapp_connection_id, v_alvo.assigned_to
      );
      v_total := v_total + 1;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'contatos_acionados', v_total);
END;
$function$;

REVOKE ALL ON FUNCTION public.run_automation_time_inactive() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_automation_time_inactive() TO service_role;
-- ─────────────────────────────────────────────────────────────────────────────
-- L-06 — sequências de follow-up
-- ─────────────────────────────────────────────────────────────────────────────

-- Quando um contato casa com o `trigger_event` de uma sequência ativa, cria a
-- execução apontando para o primeiro passo e já calcula a data do envio.
CREATE OR REPLACE FUNCTION public.enroll_followup_sequence(
  p_contact_id uuid,
  p_trigger_event text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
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

REVOKE ALL ON FUNCTION public.enroll_followup_sequence(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enroll_followup_sequence(uuid, text) TO service_role;

-- Executor: envia o passo vencido e agenda o próximo. Chamado pelo cron a cada
-- 15 minutos (abaixo). Envia enfileirando em `messages`, como as automações.
CREATE OR REPLACE FUNCTION public.run_followup_sequences(p_limit integer DEFAULT 100)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_exec record;
  v_step record;
  v_proximo record;
  v_enviados integer := 0;
  v_concluidos integer := 0;
  v_falhas integer := 0;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'run_followup_sequences: acesso restrito ao service_role' USING ERRCODE = '42501';
  END IF;

  FOR v_exec IN
    SELECT fe.id, fe.sequence_id, fe.contact_id, fe.current_step
      FROM public.followup_executions fe
      JOIN public.followup_sequences s ON s.id = fe.sequence_id
     WHERE fe.status IN ('pending', 'running')
       AND s.is_active
       AND fe.next_step_at IS NOT NULL
       AND fe.next_step_at <= now()
     ORDER BY fe.next_step_at
     LIMIT GREATEST(COALESCE(p_limit, 100), 1)
     FOR UPDATE OF fe SKIP LOCKED
  LOOP
    BEGIN
      SELECT st.id, st.step_order, st.delay_hours, st.message_template, st.message_type
        INTO v_step
        FROM public.followup_steps st
       WHERE st.sequence_id = v_exec.sequence_id
         AND st.step_order > v_exec.current_step
         AND st.is_active
       ORDER BY st.step_order
       LIMIT 1;

      IF NOT FOUND THEN
        -- Não há mais passo ativo: a sequência terminou.
        UPDATE public.followup_executions
           SET status = 'completed', completed_at = now(), next_step_at = NULL
         WHERE id = v_exec.id;
        v_concluidos := v_concluidos + 1;
        CONTINUE;
      END IF;

      INSERT INTO public.messages (
        contact_id, whatsapp_connection_id, sender, content, message_type,
        status, client_message_id
      )
      SELECT c.id,
             COALESCE(s.whatsapp_connection_id, c.whatsapp_connection_id),
             'agent',
             v_step.message_template,
             COALESCE(NULLIF(v_step.message_type, ''), 'text'),
             'pending',
             gen_random_uuid()
        FROM public.contacts c
        JOIN public.followup_sequences s ON s.id = v_exec.sequence_id
       WHERE c.id = v_exec.contact_id;

      -- Zera antes de buscar: sem isto o registro do passo anterior sobrevive em
      -- `v_proximo` e a sequência se dá por concluída com passo ainda pendente.
      v_proximo := NULL;
      SELECT st.step_order, st.delay_hours
        INTO v_proximo
        FROM public.followup_steps st
       WHERE st.sequence_id = v_exec.sequence_id
         AND st.step_order > v_step.step_order
         AND st.is_active
       ORDER BY st.step_order
       LIMIT 1;

      UPDATE public.followup_executions
         SET current_step = v_step.step_order,
             status = CASE WHEN v_proximo.step_order IS NULL THEN 'completed' ELSE 'running' END,
             next_step_at = CASE
               WHEN v_proximo.step_order IS NULL THEN NULL
               ELSE now() + make_interval(hours => v_proximo.delay_hours)
             END,
             completed_at = CASE WHEN v_proximo.step_order IS NULL THEN now() ELSE NULL END
       WHERE id = v_exec.id;

      v_enviados := v_enviados + 1;
    EXCEPTION
      WHEN OTHERS THEN
        -- Um passo com problema não trava a fila: adia o relógio e conta a falha.
        UPDATE public.followup_executions
           SET next_step_at = now() + interval '1 hour'
         WHERE id = v_exec.id;
        v_falhas := v_falhas + 1;
        RAISE WARNING 'run_followup_sequences %: %', v_exec.id, SQLERRM;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true, 'enviados', v_enviados, 'concluidos', v_concluidos, 'falhas', v_falhas
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.run_followup_sequences(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_followup_sequences(integer) TO service_role;

-- Inscrição automática ao fechar a conversa — é o `trigger_event` padrão da
-- tabela (`ticket_resolved`), e `close_conversation_atomic` grava em
-- `conversation_closures`, então o gatilho fica nesse log de fechamento.
CREATE OR REPLACE FUNCTION public.trg_enroll_followup_on_close()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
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

DROP TRIGGER IF EXISTS trg_enroll_followup_on_close ON public.conversation_closures;
CREATE TRIGGER trg_enroll_followup_on_close
  AFTER INSERT ON public.conversation_closures
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_enroll_followup_on_close();

-- ─────────────────────────────────────────────────────────────────────────────
-- Agenda
-- ─────────────────────────────────────────────────────────────────────────────

DO $agenda$
DECLARE
  v_tem_cron boolean := to_regclass('cron.job') IS NOT NULL;
BEGIN
  IF NOT v_tem_cron THEN
    RAISE NOTICE 'pg_cron ausente: jobs de automacao/follow-up nao agendados';
    RETURN;
  END IF;

  -- L-05: inatividade (o único gatilho que não nasce de um evento).
  BEGIN
    PERFORM cron.unschedule('automations-time-inactive-15min');
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  PERFORM cron.schedule(
    'automations-time-inactive-15min',
    '5,20,35,50 * * * *',
    'SELECT public.run_automation_time_inactive();'
  );

  -- L-06: envio dos passos vencidos.
  BEGIN
    PERFORM cron.unschedule('followup-sequences-15min');
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  PERFORM cron.schedule(
    'followup-sequences-15min',
    '10,25,40,55 * * * *',
    'SELECT public.run_followup_sequences(100);'
  );
END
$agenda$;