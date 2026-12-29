-- 20261227061000_envio_agendadas_automacoes_pelo_servidor
--
-- Agendadas e automações enfileiravam em `messages` e nada no servidor entregava:
--   * dispatch_scheduled_messages gravava 'sending' e marcava a agendada como 'sent';
--     só o navegador chama message-delivery, então o texto não saía.
--   * run_automations gravava 'pending' sem agent_id (ninguém entrega 'pending') e, chamada
--     pelo gatilho de tag adicionada na tela (JWT 'authenticated'), recusava por não ser
--     service_role; o erro virava WARNING.
--
-- Medido em produção (tnnnlkbymytvtqngbbqh, leitura, 26/12/2026): scheduled_messages = 0,
-- automations = 0, automation_executions = 0, messages 'pending' = 0. Nada a reprocessar.
--
-- O que muda (a entrega é a edge followup-dispatch, a mesma do follow-up):
--   1. Agendada ganha o status 'sending' (enfileirada, aguardando o provedor). Só vira
--      'sent' quando a mensagem vira 'sent'; falha vira 'failed' (gatilho em messages).
--      Atendente não edita nem cancela linha em 'sending' (a máquina de estados só deixa
--      mexer em 'pending'). Regra de envio = a do envio manual (permissão send_messages,
--      contato visível, conexão, instância não pausada). Contato bloqueado (blocked_at) falha
--      com 'contato_bloqueado'. Consentimento revogado e lista de supressão não barram o
--      envio manual e, por isso, não barram a agendada.
--      Em imagem, vídeo e documento o texto vai como legenda, como no envio manual.
--   2. run_automations: aceita a chamada vinda de gatilho; 'tag_added' só dispara para a
--      tag configurada (antes qualquer tag nova disparava); registra a execução ANTES das
--      ações (o mesmo fato não reenvia); enfileira no contrato de saída ('sending',
--      agent_id = dono da conexão) só para contato apto (não apagado, não bloqueado, com
--      consentimento, fora da lista de supressão, não arquivado, telefone válido, conexão
--      conectada, com dono ativo e não pausada); o resto fica em actions_skipped.
--      'time_inactive' só dispara a automação cujo tempo já passou: a passagem pela de menor
--      janela não dispara as demais antes da hora.
--      'send_notification' passa a gravar o aviso: o ON CONFLICT não casava com o índice
--      único (parcial, user_id + dedupe_key) e o responsável entrava como profiles.id.
--   3. Mensagem de cliente com mais de 15 min (sincronização de histórico) não dispara
--      automação.
--   4. O job 'dispatch-scheduled-messages' passa a chamar run_outbound_dispatch_tick, que
--      aciona a edge quando há o que entregar. A varredura de 'sending' volta a cobrir as
--      agendadas. Envio ambíguo fica em 'sending' e nunca é reenviado.
--
-- Depende de 20261227060000 (segredo do cron e edge followup-dispatch). Aplicar somente
-- depois do merge e do deploy da edge (docs/agentes/banco.md).
--
-- rollback:
--   select cron.unschedule('dispatch-scheduled-messages');
--   select cron.schedule('dispatch-scheduled-messages','* * * * *','SELECT public.dispatch_scheduled_messages()');
--   DROP TRIGGER IF EXISTS trg_sync_scheduled_message_delivery ON public.messages;
--   DROP FUNCTION IF EXISTS public.sync_scheduled_message_delivery();
--   DROP FUNCTION IF EXISTS public.run_outbound_dispatch_tick();
--   DROP FUNCTION IF EXISTS public.list_pending_automation_sends(integer);
--   DROP FUNCTION public.dispatch_scheduled_messages(integer); recriar com o corpo de
--   20261113171600_agendadas_conexao_do_contato_caida.sql (só o CREATE, o REVOKE e o
--   GRANT: a pré-condição do arquivo aborta quando a função não existe);
--   recriar sweep_stuck_outbound_messages com o corpo de
--   20261113171400_varredura_mensagens_presas_em_enviando.sql;
--   recriar run_automations, trg_run_automations_on_inbound e
--   trg_run_automations_on_tag_added com o corpo de
--   20261205170000_l05_l06_executores_automacao_followup.sql;
--   recriar talkx_recipient_is_suppressed com o corpo de
--   20260912110000_harden_talkx_delivery_receipts.sql;
--   UPDATE public.scheduled_messages SET status = 'failed' WHERE status = 'sending';
--   recriar scheduled_messages_status_valid_check sem 'sending'.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1) Status 'sending' da agendada
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.scheduled_messages
  DROP CONSTRAINT IF EXISTS scheduled_messages_status_valid_check;
ALTER TABLE public.scheduled_messages
  ADD CONSTRAINT scheduled_messages_status_valid_check
  CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'cancelled', 'expired')) NOT VALID;
ALTER TABLE public.scheduled_messages
  VALIDATE CONSTRAINT scheduled_messages_status_valid_check;

CREATE INDEX IF NOT EXISTS idx_scheduled_messages_message_id
  ON public.scheduled_messages (message_id) WHERE message_id IS NOT NULL;

COMMENT ON COLUMN public.scheduled_messages.message_id IS
  'Id da mensagem enfileirada pelo despacho (dispatch_scheduled_messages); o status da agendada acompanha o dela.';

-- O desfecho da agendada é o da mensagem: conclusão da edge, recusa do provedor,
-- varredura, reconciliação e resolução manual passam todos por messages.status.
CREATE OR REPLACE FUNCTION public.sync_scheduled_message_delivery()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.status = 'failed' THEN
    UPDATE public.scheduled_messages
       SET status = 'failed', sent_at = NULL, error_message = 'envio_falhou', updated_at = now()
     WHERE message_id = NEW.id AND status IN ('sending', 'sent');
  ELSIF NEW.status IN ('sent', 'delivered', 'read') THEN
    UPDATE public.scheduled_messages
       SET status = 'sent', sent_at = now(), error_message = NULL, updated_at = now()
     WHERE message_id = NEW.id AND status IN ('sending', 'failed');
  END IF;
  RETURN NULL;
EXCEPTION
  WHEN OTHERS THEN
    -- Nunca desfazer o recibo da mensagem por causa do espelho.
    RAISE WARNING 'sync_scheduled_message_delivery %: %', NEW.id, SQLERRM;
    RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.sync_scheduled_message_delivery() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sync_scheduled_message_delivery ON public.messages;
CREATE TRIGGER trg_sync_scheduled_message_delivery
  AFTER UPDATE OF status ON public.messages
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.sync_scheduled_message_delivery();

-- A assinatura muda (passa a devolver agent_id, que o claim da edge exige).
DROP FUNCTION IF EXISTS public.dispatch_scheduled_messages(integer);
CREATE FUNCTION public.dispatch_scheduled_messages(p_limit integer DEFAULT 50)
RETURNS TABLE (
  scheduled_message_id uuid,
  outcome text,
  message_id uuid,
  failure_reason text,
  agent_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_row public.scheduled_messages%ROWTYPE;
  v_owner_user_id uuid;
  v_owner_name text;
  v_owner_job text;
  v_contact public.contacts%ROWTYPE;
  v_conn_live boolean;
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 500));
  v_message_id uuid;
  v_agent_id uuid;
  v_reason text;
  v_claims text;
  v_signed_content text;
  v_type text;
  v_content text;
  v_caption text;
BEGIN
  -- A infraestrutura é a única chamadora (cron/service_role). O GRANT já barra o resto;
  -- esta guarda é defesa em profundidade contra um grant acidental a um papel de JWT.
  IF coalesce(auth.role(), '') IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'permission denied for function dispatch_scheduled_messages'
      USING ERRCODE = '42501';
  END IF;

  -- Preserva o JWT de quem chamou para devolvê-lo ao fim (o laço troca o claim por item).
  v_claims := current_setting('request.jwt.claims', true);

  FOR v_row IN
    SELECT s.*
    FROM public.scheduled_messages AS s
    WHERE s.status = 'pending'
      AND s.scheduled_at <= now()
    ORDER BY s.scheduled_at, s.id
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  LOOP
    scheduled_message_id := v_row.id;
    outcome := NULL;
    message_id := NULL;
    failure_reason := NULL;
    agent_id := NULL;
    v_message_id := NULL;
    v_agent_id := NULL;
    v_reason := NULL;

    -- Atraso tolerado: até 15 min envia normal; acima disso expira sem enviar.
    IF now() - v_row.scheduled_at > interval '15 minutes' THEN
      UPDATE public.scheduled_messages
      SET status = 'expired',
          message_id = NULL,
          error_message = 'expirada: atraso acima de 15 min',
          updated_at = now()
      WHERE id = v_row.id;
      outcome := 'expired';
      failure_reason := 'expirada: atraso acima de 15 min';
      RETURN NEXT;
      CONTINUE;
    END IF;

    -- O remetente tem de existir e estar ativo: sem o dono não há como respeitar a
    -- permissão send_messages nem a visibilidade de contato dele.
    SELECT p.user_id, p.name, p.job_title
      INTO v_owner_user_id, v_owner_name, v_owner_job
    FROM public.profiles AS p
    WHERE p.id = v_row.created_by
      AND p.is_active = true
    LIMIT 1;

    IF v_owner_user_id IS NULL THEN
      outcome := 'failed';
      failure_reason := 'autor_inativo';
    ELSE
      -- Enfileira como o dono: auth.uid()/auth.role() passam a ser dele dentro do laço,
      -- para as checagens abaixo e o enqueue usarem a identidade do autor.
      PERFORM set_config(
        'request.jwt.claims',
        jsonb_build_object('sub', v_owner_user_id::text, 'role', 'authenticated')::text,
        true
      );

      -- Reautorização no momento do envio, com vocabulário curto e estável.
      IF public.user_has_permission(v_owner_user_id, 'send_messages') IS NOT TRUE THEN
        v_reason := 'sem_permissao';
      ELSE
        SELECT c.* INTO v_contact
        FROM public.contacts AS c
        WHERE c.id = v_row.contact_id
        LIMIT 1;

        IF NOT FOUND OR v_contact.deleted_at IS NOT NULL THEN
          v_reason := 'contato_invalido';
        ELSIF v_contact.blocked_at IS NOT NULL OR v_contact.conversation_status = 'archived' THEN
          v_reason := 'contato_bloqueado';
        ELSIF public.is_contact_visible_to_user(v_row.contact_id, v_owner_user_id) IS NOT TRUE THEN
          v_reason := 'contato_invalido';
        ELSIF v_row.whatsapp_connection_id IS NOT NULL THEN
          SELECT EXISTS (
            SELECT 1 FROM public.whatsapp_connections AS w
            WHERE w.id = v_row.whatsapp_connection_id
              AND w.status = 'connected'
              AND NULLIF(w.instance_id, '') IS NOT NULL
          ) INTO v_conn_live;
          IF v_conn_live IS NOT TRUE THEN
            v_reason := 'conexao_invalida';
          END IF;
        END IF;
      END IF;

      IF v_reason IS NOT NULL THEN
        outcome := 'failed';
        failure_reason := v_reason;
      ELSE
        -- Assinatura do atendente no momento do envio (regra de useMessageSignature).
        v_signed_content := v_row.content;
        IF v_owner_name IS NOT NULL AND v_owner_name <> '' THEN
          v_signed_content := '*' || split_part(v_owner_name, ' ', 1)
            || CASE WHEN v_owner_job IS NOT NULL AND v_owner_job <> ''
                    THEN ' - ' || v_owner_job ELSE '' END
            || ':*' || chr(10) || v_row.content;
        END IF;

        -- Mídia é montada como no envio manual: o texto vira legenda (o provedor não
        -- manda `content` de mídia; áudio e figurinha não têm legenda no WhatsApp).
        v_type := coalesce(nullif(v_row.message_type, ''), 'text');
        v_content := v_signed_content;
        v_caption := NULL;
        IF v_type = 'location' THEN
          v_content := v_row.content;  -- JSON: a assinatura o quebraria.
        ELSIF v_type IN ('image', 'video', 'audio', 'sticker') THEN
          v_content := CASE v_type
            WHEN 'image' THEN '[Imagem]' WHEN 'video' THEN '[Vídeo]'
            WHEN 'audio' THEN '[Áudio]' ELSE '[Sticker]' END;
          v_caption := v_signed_content;
        ELSIF v_type = 'document' THEN
          -- Nome do arquivo: último segmento do localizador, sem o id opaco da tela.
          v_content := coalesce(nullif(regexp_replace(
            regexp_replace(split_part(v_row.media_url, '?', 1), '^.*/', ''),
            '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}-', ''), ''), 'documento');
          v_caption := v_signed_content;
        END IF;

        BEGIN
          SELECT enqueued.id, enqueued.agent_id INTO v_message_id, v_agent_id
          FROM public.enqueue_outbound_message(
            p_contact_id             => v_row.contact_id,
            p_client_message_id      => v_row.id,
            p_content                => v_content,
            p_message_type           => v_type,
            p_media_url              => v_row.media_url,
            p_reply_to_id            => NULL,
            p_whatsapp_connection_id => v_row.whatsapp_connection_id,
            p_caption                => v_caption
          ) AS enqueued
          LIMIT 1;

          IF v_message_id IS NULL THEN
            outcome := 'failed';
            failure_reason := 'enqueue_returned_no_row';
          ELSE
            message_id := v_message_id;
            agent_id := v_agent_id;
            outcome := 'queued';
          END IF;
        EXCEPTION WHEN others THEN
          -- Motivo curto e estável (sem telefone nem conteúdo); preserva o
          -- vocabulário da reautorização quando o enqueue barra pelo mesmo motivo.
          v_message_id := NULL;
          message_id := NULL;
          outcome := 'failed';
          failure_reason := CASE
            WHEN sqlerrm LIKE '%send_messages_permission_required%' THEN 'sem_permissao'
            WHEN sqlerrm LIKE '%active_profile_not_found%' THEN 'autor_inativo'
            WHEN sqlerrm LIKE '%message_contact_not_authorized%' THEN 'contato_invalido'
            WHEN sqlerrm LIKE '%no_connected_whatsapp_connection%'
              OR sqlerrm LIKE '%contact_whatsapp_connection_disconnected%'
              OR sqlerrm LIKE '%selected_whatsapp_connection_unavailable%'
              OR sqlerrm LIKE '%whatsapp_connection_out_of_scope%' THEN 'conexao_invalida'
            ELSE 'enqueue_failed'
          END;
        END;
      END IF;
    END IF;

    IF outcome = 'queued' THEN
      UPDATE public.scheduled_messages
      SET status = 'sending',
          message_id = v_message_id,
          sent_at = NULL,
          error_message = NULL,
          updated_at = now()
      WHERE id = v_row.id;
    ELSE
      UPDATE public.scheduled_messages
      SET status = 'failed',
          message_id = NULL,
          error_message = failure_reason,
          updated_at = now()
      WHERE id = v_row.id;

      INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
      VALUES (
        v_owner_user_id,
        'scheduled_message_dispatch_failed',
        'scheduled_message',
        v_row.id,
        jsonb_build_object('reason', failure_reason)
      );
    END IF;

    RETURN NEXT;
  END LOOP;

  PERFORM set_config('request.jwt.claims', coalesce(v_claims, ''), true);
END;
$function$;

REVOKE ALL ON FUNCTION public.dispatch_scheduled_messages(integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_scheduled_messages(integer)
  TO service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2) Automações
-- ─────────────────────────────────────────────────────────────────────────────

-- Em gatilho o auth.role() é o de quem mexeu na tela. A chamada direta continua fechada
-- pelo GRANT (só postgres e service_role).
CREATE OR REPLACE FUNCTION public.talkx_recipient_is_suppressed(
  p_contact_id uuid,
  p_phone text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF pg_trigger_depth() = 0 AND COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.talkx_blacklist AS blacklist
    WHERE blacklist.removed_at IS NULL
      AND (blacklist.expires_at IS NULL OR blacklist.expires_at > statement_timestamp())
      AND (
        blacklist.contact_id = p_contact_id
        OR (
          NULLIF(regexp_replace(COALESCE(blacklist.phone, ''), '\D', '', 'g'), '') IS NOT NULL
          AND regexp_replace(COALESCE(blacklist.phone, ''), '\D', '', 'g') = regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g')
        )
      )
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.talkx_recipient_is_suppressed(uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.talkx_recipient_is_suppressed(uuid, text)
  TO service_role;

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
  v_connection_id uuid;
  v_owner_id uuid;
  v_instance text;
BEGIN
  -- Em trigger o auth.role() é o de quem adicionou a tag, não o do servidor.
  IF pg_trigger_depth() = 0 AND COALESCE(auth.role(), '') <> 'service_role' THEN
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
    -- Só a tag configurada: sem isto qualquer tag nova dispararia o envio.
    CONTINUE WHEN v_automation.trigger_type = 'tag_added'
      AND lower(btrim(v_automation.trigger_config->>'tag_id')) IS DISTINCT FROM lower(btrim(p_content));
    -- O tick chama este executor uma vez por fato e ele percorre todas as automações de
    -- inatividade: cada uma só dispara quando a própria janela já passou.
    CONTINUE WHEN v_automation.trigger_type = 'time_inactive' AND NOT EXISTS (
      SELECT 1 FROM public.messages AS m
       WHERE m.contact_id = p_contact_id
         AND 'time_inactive:' || m.id::text = p_event_key
         AND m.created_at <= now() - make_interval(mins => (v_automation.trigger_config->>'minutes')::integer)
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

    -- A execução é registrada antes das ações: conflito em (automação, fato de origem)
    -- significa que este fato já foi tratado e nada é reaplicado nem reenviado.
    v_execution_id := NULL;
    INSERT INTO public.automation_executions (
      automation_id, contact_id, trigger_type, event_key, matched_keyword, actions_planned
    ) VALUES (
      v_automation.id, p_contact_id, v_automation.trigger_type,
      COALESCE(p_event_key, v_automation.id::text || ':' || p_contact_id::text || ':' || clock_timestamp()::text),
      v_matched, COALESCE(v_automation.actions, '[]'::jsonb)
    )
    ON CONFLICT (automation_id, event_key) DO NOTHING
    RETURNING id INTO v_execution_id;

    CONTINUE WHEN v_execution_id IS NULL;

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

            v_connection_id := NULL;
            SELECT COALESCE(p_connection_id, c.whatsapp_connection_id)
              INTO v_connection_id
              FROM public.contacts c
             WHERE c.id = p_contact_id
               AND c.deleted_at IS NULL
               AND c.blocked_at IS NULL
               AND COALESCE(c.consent_status, 'unknown') <> 'revoked'
               AND NOT public.talkx_recipient_is_suppressed(c.id, c.phone)
               AND c.conversation_status IS DISTINCT FROM 'archived'
               AND regexp_replace(COALESCE(c.phone, ''), '\D', '', 'g') ~ '^[0-9]{8,15}$';
            IF NOT FOUND THEN
              v_skipped := array_append(v_skipped,
                'send_message: contato nao pode receber envio automatico');
              CONTINUE;
            END IF;

            v_owner_id := NULL;
            v_instance := NULL;
            SELECT p.id, w.instance_id
              INTO v_owner_id, v_instance
              FROM public.whatsapp_connections w
              JOIN public.profiles p ON p.id = w.created_by AND p.is_active
             WHERE w.id = v_connection_id
               AND w.status = 'connected'
               AND NULLIF(w.instance_id, '') IS NOT NULL;
            IF v_owner_id IS NULL OR public.is_instance_paused(v_instance) THEN
              v_skipped := array_append(v_skipped, 'send_message: conexao indisponivel');
              CONTINUE;
            END IF;

            INSERT INTO public.messages (
              contact_id, whatsapp_connection_id, agent_id, sender, content, message_type,
              is_read, status, status_updated_at, client_message_id
            ) VALUES (
              p_contact_id,
              v_connection_id,
              v_owner_id,
              'agent',
              v_action->'config'->>'message',
              'text',
              true,
              'sending',
              now(),
              gen_random_uuid()
            )
            RETURNING id INTO v_message_id;
            v_applied := array_append(v_applied, 'send_message:' || v_message_id::text);

          WHEN 'assign_agent' THEN
            IF COALESCE(btrim(v_action->'config'->>'agent_id'), '') = '' THEN
              v_skipped := array_append(v_skipped, 'assign_agent: agente nao informado');
              CONTINUE;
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
                -- assigned_to é profiles.id; notifications.user_id é auth.users.id.
                SELECT p.user_id AS destino
                  FROM public.contacts c JOIN public.profiles p ON p.id = c.assigned_to
                 WHERE c.id = p_contact_id
                UNION
                SELECT ur.user_id AS destino FROM public.user_roles ur
                 WHERE ur.role IN ('admin', 'supervisor')
                   AND NOT EXISTS (SELECT 1 FROM public.contacts c WHERE c.id = p_contact_id AND c.assigned_to IS NOT NULL)
              ) alvo
            ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
            v_applied := array_append(v_applied, 'send_notification');

          WHEN 'close_conversation' THEN
            PERFORM public.close_conversation_atomic(
              p_contact_id,
              gen_random_uuid(),
              COALESCE(v_action->'config'->>'reason',
                       CASE WHEN v_automation.trigger_type = 'time_inactive' THEN 'inactivity' ELSE 'resolved' END),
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

    UPDATE public.automation_executions
       SET actions_applied = to_jsonb(v_applied),
           actions_skipped = to_jsonb(v_skipped)
     WHERE id = v_execution_id;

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

  -- Sincronização de histórico grava mensagem com a data original: responder agora a
  -- uma conversa velha seria disparar acumulado antigo.
  IF NEW.created_at < now() - interval '15 minutes' THEN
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

-- A tag adicionada vai em p_content, para o executor conferir com a configurada.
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
      'tag_added', NEW.id, v_nova,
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

-- Mensagens de automação ainda não reivindicadas. Quem foi reivindicada uma vez nunca
-- volta: sem reenvio. Depois de 10 min a varredura a marca 'failed'.
CREATE OR REPLACE FUNCTION public.list_pending_automation_sends(p_limit integer DEFAULT 40)
RETURNS TABLE (message_id uuid, agent_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT m.id, m.agent_id
    FROM public.messages AS m
   WHERE m.sender = 'agent'
     AND m.status = 'sending'
     AND m.external_id IS NULL
     AND m.delivery_attempt_count = 0
     AND m.created_at > statement_timestamp() - interval '10 minutes'
     AND EXISTS (
       SELECT 1 FROM public.automation_executions AS ae
        WHERE ae.contact_id = m.contact_id
          AND ae.created_at > statement_timestamp() - interval '10 minutes'
          AND ae.actions_applied ? ('send_message:' || m.id::text)
     )
   ORDER BY m.created_at, m.id
   LIMIT greatest(coalesce(p_limit, 40), 1);
$function$;

REVOKE ALL ON FUNCTION public.list_pending_automation_sends(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_pending_automation_sends(integer) TO service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3) Cron e varredura
-- ─────────────────────────────────────────────────────────────────────────────

-- O job só aciona a edge quando há o que entregar. A expiração acontece aqui também para
-- não depender da edge estar no ar.
CREATE OR REPLACE FUNCTION public.run_outbound_dispatch_tick()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_cron_secret text;
  v_anon_key text;
BEGIN
  UPDATE public.scheduled_messages
     SET status = 'expired', error_message = 'expirada: atraso acima de 15 min', updated_at = now()
   WHERE status = 'pending'
     AND scheduled_at < now() - interval '15 minutes';

  IF NOT EXISTS (
       SELECT 1 FROM public.scheduled_messages WHERE status = 'pending' AND scheduled_at <= now()
     )
     AND NOT EXISTS (SELECT 1 FROM public.list_pending_automation_sends(1)) THEN
    RETURN jsonb_build_object('ok', true, 'despachado', false);
  END IF;

  SELECT decrypted_secret INTO v_cron_secret
  FROM vault.decrypted_secrets WHERE name = 'followup_dispatch_cron_secret' LIMIT 1;
  SELECT decrypted_secret INTO v_anon_key
  FROM vault.decrypted_secrets WHERE name = 'zapp_anon_key' LIMIT 1;
  IF v_cron_secret IS NULL OR v_anon_key IS NULL THEN
    -- Sem RAISE: a expiração acima precisa ficar gravada.
    RAISE WARNING 'run_outbound_dispatch_tick: segredo ausente no Vault';
    RETURN jsonb_build_object('ok', false, 'despachado', false);
  END IF;

  PERFORM net.http_post(
    url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/followup-dispatch',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_anon_key,
      'Authorization', 'Bearer ' || v_anon_key,
      'x-cron-secret', v_cron_secret
    ),
    body := jsonb_build_object('fila', 'envios'),
    timeout_milliseconds := 30000
  );
  RETURN jsonb_build_object('ok', true, 'despachado', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.run_outbound_dispatch_tick() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_outbound_dispatch_tick() TO service_role;

DO $cron$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente: job dispatch-scheduled-messages nao alterado';
    RETURN;
  END IF;
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'dispatch-scheduled-messages';
  PERFORM cron.schedule(
    'dispatch-scheduled-messages',
    '* * * * *',
    'SELECT public.run_outbound_dispatch_tick()'
  );
END
$cron$;

-- Varredura: as agendadas agora têm entrega, então voltam a ser cobertas; a
-- followup-dispatch carimba antes do POST, como a message-delivery.
CREATE OR REPLACE FUNCTION public.sweep_stuck_outbound_messages(
  p_min_age interval DEFAULT interval '10 minutes',
  p_limit   integer  DEFAULT 200
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_marker   timestamptz;
  v_row      record;
  v_reason   text;
  v_failed   integer := 0;
  v_legacy   integer := 0;
  v_ambig    integer := 0;
  v_errors   integer := 0;
BEGIN
  IF p_min_age IS NULL OR p_min_age < interval '2 minutes'
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'invalid_sweep_arguments' USING ERRCODE = '22023';
  END IF;

  SELECT NULLIF(value, '')::timestamptz INTO v_marker
    FROM public.global_settings WHERE key = 'outbound_sweeper_marker_epoch';
  -- Sem marcador: todo claim sem carimbo é tratado como ambíguo (o mais seguro).
  v_marker := COALESCE(v_marker, 'infinity'::timestamptz);

  FOR v_row IN
    SELECT m.id, m.delivery_attempt_count, m.delivery_claimed_at, m.delivery_claimed_by,
           m.delivery_post_started_at, m.status_updated_at, m.created_at,
           c.instance_id
      FROM public.messages AS m
      LEFT JOIN public.whatsapp_connections AS c ON c.id = m.whatsapp_connection_id
     WHERE m.status = 'sending'
       AND m.sender = 'agent'
       AND m.external_id IS NULL
       AND m.manually_resolved_at IS NULL
       AND COALESCE(m.status_updated_at, m.created_at) < statement_timestamp() - p_min_age
       AND (m.delivery_claim_token IS NULL OR m.delivery_claim_expires_at <= statement_timestamp())
       -- (b) ambíguas já carimbadas ficam para o painel manual; só as da fixture saem.
       AND (m.delivery_post_started_at IS NULL OR c.instance_id = 'E2E_FIXTURE')
     ORDER BY COALESCE(m.status_updated_at, m.created_at)
     LIMIT p_limit
     FOR UPDATE OF m SKIP LOCKED
  LOOP
    BEGIN
      v_reason := CASE
        WHEN v_row.instance_id = 'E2E_FIXTURE' THEN 'conexao_de_teste'
        WHEN COALESCE(v_row.delivery_attempt_count, 0) = 0 THEN 'nunca_despachada'
        WHEN v_row.delivery_claimed_by IN ('edge:message-delivery', 'edge:followup-dispatch')
             AND v_row.delivery_claimed_at IS NOT NULL
             AND v_row.delivery_claimed_at >= v_marker THEN 'lease_vencido_sem_post'
        ELSE NULL
      END;

      IF v_reason IS NULL THEN
        -- (e) não dá para provar que o POST não saiu: vai para a resolução manual.
        UPDATE public.messages
           SET delivery_post_started_at = COALESCE(v_row.delivery_claimed_at, v_row.status_updated_at, v_row.created_at),
               delivery_last_claim_token = COALESCE(delivery_claim_token, delivery_last_claim_token),
               delivery_claim_token = NULL, delivery_claimed_at = NULL,
               delivery_claim_expires_at = NULL, delivery_claimed_by = NULL,
               updated_at = statement_timestamp()
         WHERE id = v_row.id;
        PERFORM public.log_message_attempt(
          v_row.id, GREATEST(COALESCE(v_row.delivery_attempt_count, 0), 1), 'failed_retryable',
          'ambiguo_sem_carimbo', 'Envio sem confirmação de saída: aguardando resolução manual.',
          NULL, NULL, NULL);
        v_legacy := v_legacy + 1;
      ELSE
        UPDATE public.messages
           SET status = 'failed',
               status_updated_at = statement_timestamp(),
               delivery_last_claim_token = COALESCE(delivery_claim_token, delivery_last_claim_token),
               delivery_claim_token = NULL, delivery_claimed_at = NULL,
               delivery_claim_expires_at = NULL, delivery_claimed_by = NULL,
               updated_at = statement_timestamp()
         WHERE id = v_row.id;
        PERFORM public.log_message_attempt(
          v_row.id, GREATEST(COALESCE(v_row.delivery_attempt_count, 0), 1), 'failed_final',
          v_reason,
          CASE v_reason
            WHEN 'conexao_de_teste' THEN 'Mensagem gravada na conexão de teste (E2E); nunca saiu para o cliente.'
            WHEN 'nunca_despachada' THEN 'A entrega nunca foi iniciada; nada saiu para o WhatsApp.'
            ELSE 'O envio parou antes de sair para o WhatsApp.'
          END,
          NULL, NULL, NULL);
        v_failed := v_failed + 1;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      -- Uma linha ruim não derruba a varredura inteira (o bloco desfaz só esta linha).
      RAISE WARNING 'sweep_stuck_outbound_messages: mensagem % ignorada (%: %)', v_row.id, SQLSTATE, SQLERRM;
      v_errors := v_errors + 1;
    END;
  END LOOP;

  SELECT count(*) INTO v_ambig
    FROM public.messages AS m
   WHERE m.status = 'sending' AND m.sender = 'agent' AND m.external_id IS NULL
     AND m.manually_resolved_at IS NULL AND m.delivery_post_started_at IS NOT NULL
     AND COALESCE(m.status_updated_at, m.created_at) < statement_timestamp() - p_min_age;

  RETURN jsonb_build_object(
    'failed', v_failed,
    'moved_to_manual', v_legacy,
    'awaiting_manual', v_ambig,
    'errors', v_errors
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.sweep_stuck_outbound_messages(interval, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sweep_stuck_outbound_messages(interval, integer) TO service_role;
