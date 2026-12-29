-- Acompanhamento e pesquisa de satisfacao depois do encerramento.
--
-- CAUSA
--   1. A sequencia de acompanhamento "ticket_resolved" nunca comecava quando uma pessoa encerrava a conversa:
--      enroll_followup_sequence so aceitava o servidor, e o gatilho escondia a recusa.
--   2. A pesquisa de satisfacao saia tambem quando uma automacao encerrava a conversa.
--
-- O QUE MUDA (decisoes de negocio de 29/12/2026)
--   * A sequencia comeca quando quem encerra e a pessoa que atende o contato, uma rotina ou uma automacao.
--     Fica de fora encerramento por spam, duplicada, transferida, sem resposta e inatividade, a mesma lista da
--     pesquisa. Se falhar, a conversa fecha do mesmo jeito e quem encerrou recebe uma notificacao.
--   * A pesquisa so sai quando uma pessoa resolveu.
--
-- O QUE NAO MUDA
-- enroll_followup_sequence continua sem EXECUTE para pessoa logada. Os corpos sao os que estao no banco, com
-- estas trocas. Nenhuma linha e tocada, e nada e retroativo.
--
-- Idempotente. Rollback: recriar as tres funcoes com o corpo anterior.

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
