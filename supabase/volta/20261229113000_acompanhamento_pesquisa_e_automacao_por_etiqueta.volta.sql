-- Desfazer de 20261229113000_acompanhamento_pesquisa_e_automacao_por_etiqueta.sql
-- Conferido contra a producao: aplica, repete e volta devolvendo a estrutura do original
-- (evidencia em scripts/db-audit/volta-migrations-113000-130000.test.sh).
\set ON_ERROR_STOP on
BEGIN;

-- Gatilhos: os tres que a migration pendurou.
DROP TRIGGER IF EXISTS trg_enroll_followup_on_close ON public.conversation_closures;
DROP TRIGGER IF EXISTS trg_enqueue_csat_on_closure ON public.conversation_closures;
DROP TRIGGER IF EXISTS trg_run_automations_on_tag_added ON public.contacts;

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
DROP FUNCTION IF EXISTS public.trg_run_automations_on_tag_added();
DROP FUNCTION IF EXISTS public.trg_enroll_followup_on_close();
DROP FUNCTION IF EXISTS public.fn_enqueue_csat_on_closure();
DROP FUNCTION IF EXISTS public.automation_trigger_matches(text, jsonb, text, uuid, uuid, timestamptz);

-- Funcoes que a migration substituiu: devolve a versao anterior, com o acesso que ela tinha.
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
