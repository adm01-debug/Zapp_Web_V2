CREATE OR REPLACE FUNCTION public.sla_violation_upsert(p_contact_id uuid, p_queue_id uuid, p_assigned_to uuid, p_tipo text, p_faixa integer, p_target integer, p_elapsed integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_id uuid;
  v_faixa_atual integer;
BEGIN
  SELECT v.id, v.escalation_pct
  INTO v_id, v_faixa_atual
  FROM public.sla_violations v
  WHERE v.contact_id = p_contact_id
    AND v.violation_type = p_tipo
    AND v.resolved_at IS NULL
  FOR UPDATE;

  IF v_id IS NULL THEN
    INSERT INTO public.sla_violations
      (contact_id, queue_id, assigned_to, violation_type, escalation_pct, target_minutes, elapsed_minutes)
    VALUES (p_contact_id, p_queue_id, p_assigned_to, p_tipo, p_faixa, p_target, p_elapsed);
    RETURN 1;
  END IF;

  IF v_faixa_atual = p_faixa THEN
    -- Já registrado nesta faixa: só atualiza o tempo decorrido, não conta como nova.
    UPDATE public.sla_violations
    SET elapsed_minutes = p_elapsed
    WHERE id = v_id;
    RETURN 0;
  END IF;

  IF p_faixa > v_faixa_atual THEN
    -- Subiu de faixa: fecha a anterior e abre a nova (histórico preservado).
    UPDATE public.sla_violations
    SET resolved_at = now(), elapsed_minutes = p_elapsed
    WHERE id = v_id;
    INSERT INTO public.sla_violations
      (contact_id, queue_id, assigned_to, violation_type, escalation_pct, target_minutes, elapsed_minutes)
    VALUES (p_contact_id, p_queue_id, p_assigned_to, p_tipo, p_faixa, p_target, p_elapsed);
    RETURN 1;
  END IF;

  RETURN 0;
END;
$function$
