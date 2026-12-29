-- Acompanhamento, pesquisa de satisfacao e automacao por etiqueta quando a acao e de uma pessoa.
--
-- CAUSA
--   1. A sequencia de acompanhamento "ticket_resolved" nunca comecava quando uma pessoa encerrava a conversa:
--      enroll_followup_sequence so aceitava o servidor, e o gatilho escondia a recusa.
--   2. A pesquisa de satisfacao saia tambem quando uma automacao encerrava a conversa.
--   3. Automacao por etiqueta nunca rodava quando uma pessoa punha a etiqueta: run_automations so aceita o
--      servidor, e o gatilho escondia a recusa.
--   4. A automacao por etiqueta nao comparava a etiqueta: qualquer uma disparava todas as automacoes do tipo.
--
-- O QUE MUDA (decisoes de negocio de 29/12/2026)
--   * A sequencia comeca quando quem encerra e a pessoa que atende o contato, uma rotina ou uma automacao.
--     Fica de fora encerramento por spam, duplicada, transferida, sem resposta e inatividade, a mesma lista da
--     pesquisa. Se falhar, a conversa fecha do mesmo jeito e quem encerrou recebe uma notificacao.
--   * A pesquisa so sai quando uma pessoa resolveu.
--   * Etiqueta posta por pessoa entra numa fila, e a rotina das automacoes (a cada 15 minutos, a mesma de hoje)
--     executa como servidor: sem autor e sem pesquisa. Falhou, quem pos a etiqueta recebe uma notificacao.
--     So dispara a automacao daquela etiqueta, uma vez por contato: tirar e por de novo nao repete.
--     A execucao nao acontece na sessao da pessoa porque resolve_contact_guard_actor, de proposito, nao aceita
--     sessao de pessoa como servidor.
--
-- O QUE NAO MUDA
-- enroll_followup_sequence e run_automations continuam sem EXECUTE para pessoa logada, e nenhuma rotina nova e
-- criada. Os corpos sao os que estao no banco, com
-- estas trocas. Nenhuma linha e tocada, e nada e retroativo.
--
-- Idempotente. Rollback: recriar as seis funcoes com o corpo anterior e remover run_automation_tag_events.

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
  -- Servidor, rotina do banco (sem pessoa logada) ou a pessoa que atende o contato. Ninguem logado chama
  -- esta funcao direto: ela segue sem EXECUTE para authenticated e so roda pelo gatilho do encerramento.
  IF COALESCE(auth.role(), '') = 'anon'
     OR (COALESCE(auth.role(), '') = 'authenticated'
         AND public.is_contact_visible_to_user(p_contact_id, auth.uid()) IS NOT TRUE) THEN
    RAISE EXCEPTION 'enroll_followup_sequence: contato fora do atendimento de quem pede' USING ERRCODE = '42501';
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

CREATE OR REPLACE FUNCTION public.trg_enroll_followup_on_close()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Mesma lista de fn_enqueue_csat_on_closure: quem nao foi atendido nao entra em acompanhamento.
  IF NEW.close_reason IN ('spam', 'duplicate', 'transferred', 'no_response', 'inactivity') THEN
    RETURN NEW;
  END IF;
  PERFORM public.enroll_followup_sequence(NEW.contact_id, 'ticket_resolved');
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- O acompanhamento nunca impede o encerramento, mas quem encerrou fica sabendo.
    RAISE WARNING 'trg_enroll_followup_on_close: %', SQLERRM;
    BEGIN
      INSERT INTO public.notifications (user_id, title, message, type, metadata, dedupe_key)
      SELECT p.user_id, 'Acompanhamento não começou',
             'A conversa foi encerrada, mas a sequência de acompanhamento não pôde começar. Avise o administrador.',
             'warning', jsonb_build_object('contact_id', NEW.contact_id, 'closure_id', NEW.id),
             'followup-falhou:' || NEW.id
        FROM public.profiles p WHERE p.id = NEW.closed_by
      ON CONFLICT DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'trg_enroll_followup_on_close: aviso nao gravado: %', SQLERRM;
    END;
    RETURN NEW;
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

  -- So pessoa que resolveu gera pesquisa. Rotina e automacao encerram como servidor e ficam sem autor.
  IF NEW.closed_by IS NULL THEN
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
      -- p_content traz a etiqueta posta; a tela guarda o texto dela em tag_id. Mesma comparacao de
      -- add_contact_tag: sem diferenciar maiusculas.
      RETURN COALESCE(btrim(p_trigger_config->>'tag_id'), '') <> ''
         AND COALESCE(lower(btrim(p_content)) = lower(btrim(p_trigger_config->>'tag_id')), false);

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

CREATE TABLE IF NOT EXISTS public.automation_tag_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id   uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  tag          text NOT NULL,
  requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  error        text
);
CREATE INDEX IF NOT EXISTS automation_tag_events_pendentes_idx
  ON public.automation_tag_events (created_at) WHERE processed_at IS NULL;
CREATE INDEX IF NOT EXISTS automation_tag_events_contact_id_idx ON public.automation_tag_events (contact_id);
CREATE INDEX IF NOT EXISTS automation_tag_events_requested_by_idx ON public.automation_tag_events (requested_by);

COMMENT ON TABLE public.automation_tag_events IS
  '[RLS-sem-policy: intencional] Etiqueta posta por pessoa a espera da automacao. So o gatilho de contacts e run_automation_tag_events.';

ALTER TABLE public.automation_tag_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.automation_tag_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.automation_tag_events TO service_role;
DROP POLICY IF EXISTS automation_tag_events_deny_clientes ON public.automation_tag_events;
CREATE POLICY automation_tag_events_deny_clientes ON public.automation_tag_events
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

-- Executa a fila como servidor: o que a automacao faz sai sem autor. Falha vira notificacao para quem pos a etiqueta.
CREATE OR REPLACE FUNCTION public.run_automation_tag_events(p_limit integer DEFAULT 200)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ev record;
  v_chave text;
  v_erro text;
  v_total integer := 0;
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

    v_chave := 'tag_added:' || v_ev.tag || ':' || v_ev.contact_id::text;
    v_erro := NULL;
    -- Etiqueta tirada e posta de novo: run_automations executa as acoes antes de ver se ja tratou o fato, e o
    -- cliente receberia a mesma mensagem outra vez.
    IF EXISTS (SELECT 1 FROM public.automation_executions x
                WHERE x.contact_id = v_ev.contact_id AND x.event_key = v_chave) THEN
      UPDATE public.automation_tag_events
         SET processed_at = now(), error = 'ja executada para este contato e esta etiqueta' WHERE id = v_ev.id;
      CONTINUE;
    END IF;
    BEGIN
      PERFORM public.run_automations('tag_added', v_ev.contact_id, v_ev.tag, v_chave,
                                     v_ev.whatsapp_connection_id, v_ev.assigned_to);
      -- run_automations nao para quando uma acao falha: guarda o motivo no historico.
      SELECT string_agg(s, '; ') INTO v_erro
        FROM public.automation_executions x
       CROSS JOIN LATERAL jsonb_array_elements_text(x.actions_skipped) AS s
       WHERE x.contact_id = v_ev.contact_id AND x.event_key = v_chave AND x.created_at = now()
         AND s NOT LIKE '%: ja aplicado';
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
REVOKE ALL ON FUNCTION public.run_automation_tag_events(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_automation_tag_events(integer) TO service_role;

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

CREATE OR REPLACE FUNCTION public.run_automation_time_inactive_tick()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM set_config('role', 'service_role', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  PERFORM public.run_automation_tag_events();
  RETURN public.run_automation_time_inactive();
END;
$function$;
