CREATE OR REPLACE FUNCTION public.record_sla_resolution_outcome(p_contact_id uuid, p_resolved_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_agora timestamptz := coalesce(p_resolved_at, now());
  v_sla public.conversation_sla%ROWTYPE;
  v_target integer;
  v_inicio timestamptz;
BEGIN
  IF p_contact_id IS NULL THEN
    RETURN false;
  END IF;

  -- Ciclo mais recente do contato (conversation_sla pode ter mais de uma linha
  -- quando a conversa e' reaberta e volta a ser atendida).
  SELECT *
    INTO v_sla
    FROM public.conversation_sla cs
   WHERE cs.contact_id = p_contact_id
   ORDER BY cs.created_at DESC, cs.id DESC
   LIMIT 1
     FOR UPDATE;

  IF NOT FOUND OR v_sla.resolved_at IS NOT NULL THEN
    RETURN false;
  END IF;

  v_target := public.resolve_applicable_resolution_minutes(p_contact_id);
  v_inicio := coalesce(v_sla.first_response_at, v_sla.first_message_at);

  UPDATE public.conversation_sla
     SET resolved_at = v_agora,
         resolution_breached = CASE
           WHEN v_target IS NULL OR v_inicio IS NULL THEN false
           ELSE v_agora > v_inicio + make_interval(mins => v_target)
         END
   WHERE id = v_sla.id;

  RETURN true;
END;
$function$
