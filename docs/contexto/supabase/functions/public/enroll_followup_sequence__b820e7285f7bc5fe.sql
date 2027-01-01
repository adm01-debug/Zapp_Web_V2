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
$function$
