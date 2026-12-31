-- Automacao: uma vez por conversa, sem repetir mensagem, e com a acao "enviar notificacao" funcionando.
--
-- CAUSA
--   1. Etiqueta posta por pessoa disparava a automacao uma vez por contato, para sempre: na conversa seguinte do mesmo
--      cliente ela nao rodava. Decisao de 29/12/2026: vale uma vez por conversa.
--   2. run_automations executava as acoes antes de ver se ja tinha tratado o fato. Quando o servidor tirava e punha a
--      etiqueta de novo, o cliente recebia a mesma mensagem outra vez.
--   3. A acao "enviar notificacao" nunca gravava: o ON CONFLICT nao correspondia ao indice unico da tabela, e o
--      destinatario era o perfil, nao o login.
--
-- O QUE MUDA
--   * contact_conversation_key: a conversa atual do contato, identificada pelo encerramento que veio antes dela.
--   * A conversa que comeca ja tem o seu encerramento gravado quando a automacao que encerra roda, porque
--     close_conversation_atomic grava o encerramento antes de marcar o contato como resolvido. Sem descartar esse
--     encerramento, a chave pulava de conversa a cada fechamento e a mesma mensagem saia de novo (p_depois_de).
--   * A conferencia e por automacao, antes das acoes. Automacao criada depois para a mesma etiqueta roda.
--   * A notificacao vai para o login de quem atende o contato; sem atendente, para administradores e supervisores.
--     Uma por automacao e por conversa.
--
-- O QUE NAO MUDA
-- As outras acoes, as permissoes e as rotinas. Nada e retroativo, e nenhuma linha e tocada.
-- Depende de 20261229113000. Idempotente. Rollback: recriar as tres funcoes com o corpo anterior e remover
-- contact_conversation_key.

DO $$
BEGIN
  IF to_regclass('public.automation_tag_events') IS NULL THEN
    RAISE EXCEPTION 'aplique antes a 20261229113000';
  END IF;
END $$;

-- Encerrada a conversa, o ultimo encerramento e o dela: a que ele fechou comecou depois do penultimo. Assim, etiqueta posta
-- de novo logo depois de encerrar ainda e da mesma conversa. Reaberta, comeca outra.
CREATE OR REPLACE FUNCTION public.contact_conversation_key(p_contact_id uuid, p_depois_de timestamptz DEFAULT NULL::timestamptz)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT COALESCE((
    SELECT x.id::text
      FROM public.conversation_closures x
     WHERE x.contact_id = p_contact_id
       AND x.created_at > COALESCE(p_depois_de, '-infinity'::timestamptz)
     ORDER BY x.created_at DESC, x.id DESC
    OFFSET (SELECT CASE WHEN c.conversation_status IN ('resolved', 'archived') THEN 1 ELSE 0 END
              FROM public.contacts c WHERE c.id = p_contact_id)
     LIMIT 1
  ), 'inicio');
$function$;
-- p_depois_de: a conversa que esta comecando ja tem o seu encerramento gravado, e close_conversation_atomic o grava
-- antes de marcar o contato como resolvido. So contam os encerramentos anteriores a essa marca.
COMMENT ON FUNCTION public.contact_conversation_key(uuid, timestamptz) IS
  'Conversa atual do contato, pelo encerramento que veio antes dela; p_depois_de descarta o encerramento da conversa nova.';
REVOKE ALL ON FUNCTION public.contact_conversation_key(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.contact_conversation_key(uuid, timestamptz) TO service_role;

-- Repeticoes (que nao sao falha) vao para actions_skipped junto com os erros; esta coluna diz quantas
-- do total sao so repeticao, para a fila avisar quem pos a etiqueta apenas quando algo quebrou de verdade.
ALTER TABLE public.automation_executions ADD COLUMN IF NOT EXISTS idempotentes integer NOT NULL DEFAULT 0;
-- A versao anterior (sem p_desde) ficaria lado a lado e receberia as chamadas de 6 argumentos: o aviso
-- sairia pela regra velha, sem a conversa na chave. Quem chama e a 130000, que ja passa p_desde.
DROP FUNCTION IF EXISTS public.run_automations(text, uuid, text, text, uuid, uuid);

CREATE OR REPLACE FUNCTION public.run_automations(p_event text, p_contact_id uuid, p_content text DEFAULT NULL::text, p_event_key text DEFAULT NULL::text, p_connection_id uuid DEFAULT NULL::uuid, p_agent_id uuid DEFAULT NULL::uuid, p_desde timestamptz DEFAULT NULL::timestamptz)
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

-- Funcao recriada nasce com EXECUTE para PUBLIC: o run_automations anterior
-- tinha esse acesso tirado em migration passada, e sem este par ele volta a
-- ser chamavel por visitante sem login.
REVOKE ALL ON FUNCTION public.run_automations(text, uuid, text, text, uuid, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_automations(text, uuid, text, text, uuid, uuid, timestamptz) TO service_role;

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

  -- Etiqueta posta por pessoa: quem executa a automacao e o servidor, na rotina das automacoes
  -- (run_automation_tag_events). Aqui so entra na fila, e so a etiqueta que tem automacao ligada.
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    INSERT INTO public.automation_tag_events (contact_id, tag, requested_by)
    SELECT DISTINCT NEW.id, t, auth.uid() FROM unnest(NEW.tags) AS t
     WHERE t <> ALL (COALESCE(OLD.tags, '{}'::text[]))
       AND EXISTS (SELECT 1 FROM public.automations a WHERE a.is_active AND a.trigger_type = 'tag_added'
                      AND public.automation_trigger_matches(a.trigger_type, a.trigger_config, t,
                            NEW.id, NEW.whatsapp_connection_id, now()));
    RETURN NEW;
  END IF;

  FOR v_nova IN
    SELECT DISTINCT t FROM unnest(NEW.tags) AS t
     WHERE t <> ALL (COALESCE(OLD.tags, '{}'::text[]))
  LOOP
    PERFORM public.run_automations(
      'tag_added', NEW.id, v_nova,
      'tag_added:' || lower(btrim(v_nova)) || ':' || NEW.id::text || ':' || public.contact_conversation_key(NEW.id, transaction_timestamp()),
      NEW.whatsapp_connection_id, NEW.assigned_to, transaction_timestamp()
    );
  END LOOP;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'trg_run_automations_on_tag_added: %', SQLERRM;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.run_automation_tag_events(p_limit integer DEFAULT 200)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ev record;
  v_chave text;
  v_de timestamptz;
  v_erro text;
  v_total integer := 0;
  v_rodou integer;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'run_automation_tag_events: acesso restrito ao service_role' USING ERRCODE = '42501';
  END IF;

  FOR v_ev IN
    SELECT e.id, e.contact_id, e.tag, e.requested_by, c.whatsapp_connection_id, c.assigned_to,
           e.tag = ANY (COALESCE(c.tags, '{}'::text[])) AS ainda_tem
      FROM public.automation_tag_events e
      JOIN public.contacts c ON c.id = e.contact_id
     WHERE e.processed_at IS NULL
     ORDER BY e.created_at
     LIMIT p_limit
       FOR UPDATE OF e SKIP LOCKED
  LOOP
    -- Etiqueta posta por engano e retirada antes da rotina: nao dispara nada.
    IF NOT v_ev.ainda_tem THEN
      UPDATE public.automation_tag_events
         SET processed_at = now(), error = 'etiqueta retirada antes da automacao' WHERE id = v_ev.id;
      CONTINUE;
    END IF;

    -- A conversa que a automacao esta encerrando ja tem o encerramento gravado: conta so o que veio antes.
    v_de := transaction_timestamp();
    v_chave := 'tag_added:' || lower(btrim(v_ev.tag)) || ':' || v_ev.contact_id::text || ':'
               || public.contact_conversation_key(v_ev.contact_id, v_de);
    v_erro := NULL;
    BEGIN
      v_rodou := (public.run_automations('tag_added', v_ev.contact_id, v_ev.tag, v_chave,
                                         v_ev.whatsapp_connection_id, v_ev.assigned_to,
                                         v_de)->>'executadas')::integer;
      IF v_rodou = 0 THEN
        UPDATE public.automation_tag_events
           SET processed_at = now(), error = 'ja executada nesta conversa' WHERE id = v_ev.id;
        CONTINUE;
      END IF;
      -- run_automations nao para quando uma acao falha: guarda o motivo no historico.
      -- actions_skipped tambem guarda o que so foi repetido; o que quebrou esta marcado em idempotentes.
      SELECT CASE WHEN jsonb_array_length(x.actions_skipped) > COALESCE(x.idempotentes, 0)
                  THEN (SELECT string_agg(s, '; ')
                          FROM jsonb_array_elements_text(x.actions_skipped) AS s
                         WHERE s NOT LIKE '%: ja aplicado')
             END
        INTO v_erro
        FROM public.automation_executions x
       WHERE x.contact_id = v_ev.contact_id AND x.event_key = v_chave AND x.created_at = now();
    EXCEPTION WHEN OTHERS THEN
      v_erro := SQLERRM;
    END;

    UPDATE public.automation_tag_events SET processed_at = now(), error = v_erro WHERE id = v_ev.id;
    v_total := v_total + 1;

    IF v_erro IS NOT NULL AND v_ev.requested_by IS NOT NULL THEN
      BEGIN
        INSERT INTO public.notifications (user_id, title, message, type, metadata, dedupe_key)
        VALUES (v_ev.requested_by, 'Automação não rodou por inteiro',
                'A etiqueta "' || v_ev.tag || '" foi salva, mas a automação ligada a ela falhou. Avise o administrador.',
                'warning', jsonb_build_object('contact_id', v_ev.contact_id, 'tag', v_ev.tag),
                'automacao-etiqueta-falhou:' || v_ev.id)
        ON CONFLICT DO NOTHING;
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'run_automation_tag_events: aviso nao gravado: %', SQLERRM;
      END;
    END IF;
  END LOOP;

  RETURN v_total;
END;
$function$;
