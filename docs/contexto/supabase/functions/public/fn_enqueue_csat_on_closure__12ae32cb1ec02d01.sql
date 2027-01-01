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
$function$
