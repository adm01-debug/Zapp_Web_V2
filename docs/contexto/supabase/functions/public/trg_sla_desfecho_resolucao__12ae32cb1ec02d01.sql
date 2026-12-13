CREATE OR REPLACE FUNCTION public.trg_sla_desfecho_resolucao()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF NEW.conversation_status = 'resolved'
     AND OLD.conversation_status IS DISTINCT FROM 'resolved' THEN
    PERFORM public.record_sla_resolution_outcome(
      NEW.id,
      coalesce(NEW.conversation_status_changed_at, now())
    );
  ELSIF OLD.conversation_status = 'resolved'
        AND NEW.conversation_status IS DISTINCT FROM 'resolved' THEN
    -- Reabertura: o desfecho anterior deixa de ser o resultado vigente. O ciclo
    -- de primeira resposta NAO e' reescrito (o historico do que ja aconteceu
    -- fica); apenas resolved_at/resolution_breached sao liberados.
    UPDATE public.conversation_sla
       SET resolved_at = NULL,
           resolution_breached = NULL
     WHERE contact_id = NEW.id
       AND resolved_at IS NOT NULL;
  END IF;

  RETURN NULL;
END;
$function$
