-- Desfazer de 20261229113000_acompanhamento_pesquisa_e_automacao_por_etiqueta.sql
-- Conferido contra a producao: aplica, repete e volta devolvendo a estrutura do original
-- (evidencia em scripts/db-audit/volta-migrations-113000-130000.test.sh).
\set ON_ERROR_STOP on
BEGIN;


-- Tabela e politica: a fila da etiqueta nasce aqui.
DROP POLICY IF EXISTS "automation_tag_events_deny_clientes" ON public.automation_tag_events;
DO $g$ BEGIN
  IF to_regclass('automation_tag_events') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM automation_tag_events) THEN
      RAISE EXCEPTION 'desfazer recusado: automation_tag_events tem dado';
    END IF;
    DROP TABLE automation_tag_events;
  END IF;
END $g$;

-- Funcoes que a migration criou: somem, nao voltam.
DROP FUNCTION IF EXISTS public.run_automation_tag_events(integer);

-- Funcoes que a migration substituiu: devolve a versao anterior, com o acesso que ela tinha.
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
REVOKE ALL ON FUNCTION public.trg_enroll_followup_on_close() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trg_enroll_followup_on_close() TO authenticated;
REVOKE ALL ON FUNCTION public.automation_trigger_matches(text, jsonb, text, uuid, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.automation_trigger_matches(text, jsonb, text, uuid, uuid, timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.trg_run_automations_on_tag_added() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trg_run_automations_on_tag_added() TO authenticated;
REVOKE ALL ON FUNCTION public.fn_enqueue_csat_on_closure() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_enqueue_csat_on_closure() TO service_role;

-- Gatilhos: os originais, com o conteudo de antes da migration.
DROP TRIGGER IF EXISTS trg_enroll_followup_on_close ON public.conversation_closures;
CREATE TRIGGER trg_enroll_followup_on_close
  AFTER INSERT ON public.conversation_closures
  FOR EACH ROW EXECUTE FUNCTION public.trg_enroll_followup_on_close();
DROP TRIGGER IF EXISTS trg_enqueue_csat_on_closure ON public.conversation_closures;
CREATE TRIGGER trg_enqueue_csat_on_closure
  AFTER INSERT ON public.conversation_closures
  FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_csat_on_closure();
DROP TRIGGER IF EXISTS trg_run_automations_on_tag_added ON public.contacts;
CREATE TRIGGER trg_run_automations_on_tag_added
  AFTER UPDATE OF tags ON public.contacts
  FOR EACH ROW EXECUTE FUNCTION public.trg_run_automations_on_tag_added();

CREATE OR REPLACE FUNCTION public.run_automation_time_inactive_tick()
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $fn$
BEGIN
  PERFORM set_config('role', 'service_role', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  RETURN public.run_automation_time_inactive();
END;
$fn$;
REVOKE ALL ON FUNCTION public.run_automation_time_inactive_tick() FROM PUBLIC, anon, authenticated;

-- A migration trocou o argumento: o gatilho antigo so aponta para ela, entao some antes de voltar.
DROP FUNCTION IF EXISTS public.run_automations(text, uuid, text, text, uuid, uuid, uuid, timestamptz);
DROP FUNCTION IF EXISTS public.run_automations(text, uuid, text, text, uuid, uuid, timestamptz);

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

COMMIT;
