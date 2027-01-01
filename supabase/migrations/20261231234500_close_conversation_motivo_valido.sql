-- close_conversation da automacao encerrava com motivo invalido e nao encerrava.
--
-- CAUSA (ja existe na producao)
--   run_automations chamava close_conversation_atomic com
--   COALESCE(v_action->'config'->>'reason', 'automation'). 'automation' NAO esta
--   na lista de motivos que close_conversation_atomic aceita (resolved,
--   no_response, transferred, spam, duplicate, self_resolved, other, inactivity
--   -- 20260909220000:509): a funcao levanta invalid_conversation_closure (22023).
--   Resultado: automacao com a acao "encerrar conversa" sem motivo escolhido nao
--   encerrava nada. O erro era engolido pelo EXCEPTION WHEN OTHERS do laco e
--   aparecia em automation_executions.actions_skipped como
--   "close_conversation: invalid_conversation_closure". Como a conversa nunca
--   fechava, a automacao podia ser disparada de novo.
--
-- O QUE MUDA (so a acao close_conversation)
--   * Sem motivo: 'other'.
--   * Motivo fora da lista (inclusive o legado 'automation' ja gravado em
--     automacoes existentes): normalizado para 'other'. Nada quebra, e nenhuma
--     automacao precisa ser editada a mao.
--   * Motivo da lista: passa como esta.
--   O resto do corpo fica igual ao que esta na producao, inclusive a assinatura
--   de 7 argumentos com p_desde (20261229130000_automacao_uma_vez_por_conversa),
--   o ON CONFLICT DO NOTHING do historico e o idempotentes. Corpo base:
--   pg_get_functiondef de run_automations(text,uuid,text,text,uuid,uuid,timestamptz)
--   lido da producao em 31/12/2026.
--
-- O QUE NAO MUDA
--   close_conversation_atomic continua recusando motivo invalido -- a lista de
--   motivos e a mesma. Nada e retroativo: automation_executions antigas com
--   actions_skipped nao sao reescritas. Permissoes: so service_role executa.
--
-- Depende de 20261229130000. Idempotente.
-- Desfazer: supabase/voltas/volta-20261231234500_close_conversation_motivo_valido.sql
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

CREATE OR REPLACE FUNCTION public.run_automations(p_event text, p_contact_id uuid, p_content text DEFAULT NULL::text, p_event_key text DEFAULT NULL::text, p_connection_id uuid DEFAULT NULL::uuid, p_agent_id uuid DEFAULT NULL::uuid, p_desde timestamp with time zone DEFAULT NULL::timestamp with time zone)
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
  v_idem integer;
  -- Mesma lista de close_conversation_atomic (20260909220000). Motivo fora dela
  -- faria a RPC recusar e a conversa nao encerrar.
  v_motivos_validos constant text[] := ARRAY[
    'resolved', 'no_response', 'transferred', 'spam', 'duplicate',
    'self_resolved', 'other', 'inactivity'
  ];
  v_motivo text;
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
    -- Fato ja tratado por esta automacao: nada e reaplicado. O registro no fim so evitava a linha repetida; as
    -- acoes ja tinham rodado, e o cliente recebia a mensagem de novo.
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM public.automation_executions x
       WHERE x.automation_id = v_automation.id AND x.event_key = p_event_key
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
    v_idem := 0;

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
                     || ':' || public.contact_conversation_key(p_contact_id, p_desde)
              FROM (
                -- assigned_to e o perfil; a notificacao vai para o login dele.
                SELECT p.user_id AS destino FROM public.contacts c JOIN public.profiles p ON p.id = c.assigned_to
                 WHERE c.id = p_contact_id AND p.user_id IS NOT NULL
                UNION
                SELECT ur.user_id AS destino FROM public.user_roles ur
                 WHERE ur.role IN ('admin', 'supervisor')
                   AND NOT EXISTS (SELECT 1 FROM public.contacts c WHERE c.id = p_contact_id AND c.assigned_to IS NOT NULL)
              ) alvo
            ON CONFLICT DO NOTHING;
            v_applied := array_append(v_applied, 'send_notification');

          WHEN 'close_conversation' THEN
            -- 'automation' (o padrao antigo) nao esta na lista aceita pela RPC:
            -- sem motivo, ou com motivo fora da lista, a conversa ia para 'other'.
            v_motivo := NULLIF(btrim(COALESCE(v_action->'config'->>'reason', '')), '');
            IF v_motivo IS NULL OR NOT (v_motivo = ANY (v_motivos_validos)) THEN
              v_motivo := 'other';
            END IF;
            PERFORM public.close_conversation_atomic(
              p_contact_id,
              gen_random_uuid(),
              v_motivo,
              NULL, NULL,
              'Encerrado pela automacao ' || v_automation.name
            );
            v_applied := array_append(v_applied, 'close_conversation');

          ELSE
            v_skipped := array_append(v_skipped, COALESCE(v_action->>'type', 'sem tipo') || ': acao desconhecida');
        END CASE;
      EXCEPTION
        WHEN unique_violation THEN
          -- "Ja aplicado" e repeticao do mesmo fato, nao falha: fica no historico, mas nao
          -- faz a fila avisar quem pos a etiqueta. So o que quebrou de verdade gera aviso.
          v_skipped := array_append(v_skipped, COALESCE(v_action->>'type', '?') || ': ja aplicado');
          v_idem := v_idem + 1;
        WHEN OTHERS THEN
          -- Uma ação quebrada não impede as outras: registra e segue.
          v_skipped := array_append(v_skipped, COALESCE(v_action->>'type', '?') || ': ' || SQLERRM);
      END;
    END LOOP;

    -- Log com deduplicação por (automação, fato de origem). Conflito significa
    -- que esta automação já tratou este fato: nada é reaplicado.
    INSERT INTO public.automation_executions (
      automation_id, contact_id, trigger_type, event_key, matched_keyword,
      actions_planned, actions_applied, actions_skipped, idempotentes
    ) VALUES (
      v_automation.id, p_contact_id, v_automation.trigger_type,
      COALESCE(p_event_key, v_automation.id::text || ':' || p_contact_id::text || ':' || clock_timestamp()::text),
      v_matched, COALESCE(v_automation.actions, '[]'::jsonb),
      to_jsonb(v_applied), to_jsonb(v_skipped), v_idem
    )
    -- Sem alvo: o historico tem dois unicos (automation_id+event_key e
    -- user_id+dedupe_key no aviso, ambos parciais). Alvo fixo em um deles nao
    -- protege o outro. Com DO NOTHING o RETURNING fica vazio quando a linha ja
    -- existia -- e ai nada e reaplicado.
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_execution_id;

    -- A repeticao pode ter caido no aviso (unique_violation) e mesmo assim ter
    -- gravado o historico: ai RETURNING devolve id vazio. Gravar o contador
    -- antes de sair, senao a fila le idempotentes=0 e avisa quem pos a
    -- etiqueta de uma repeticao inofensiva.
    IF v_idem > 0 THEN
      UPDATE public.automation_executions x SET idempotentes = v_idem
       WHERE x.automation_id = v_automation.id
         AND x.event_key = COALESCE(p_event_key, v_automation.id::text || ':' || p_contact_id::text || ':' || clock_timestamp()::text);
    END IF;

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


-- Mesma ACL de producao: so service_role executa.
REVOKE ALL ON FUNCTION public.run_automations(text, uuid, text, text, uuid, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_automations(text, uuid, text, text, uuid, uuid, timestamptz) TO service_role;

COMMIT;
