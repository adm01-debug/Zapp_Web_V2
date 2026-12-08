CREATE OR REPLACE FUNCTION public.run_followup_sequences(p_limit integer DEFAULT 100)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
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
$function$
