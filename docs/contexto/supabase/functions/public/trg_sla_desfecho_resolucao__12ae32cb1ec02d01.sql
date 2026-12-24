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
    -- Um ciclo so, o mais recente entre os fechados, com o mesmo criterio de
    -- record_sla_resolution_outcome: fechar e reabrir tem de ser simetricos.
    -- Sem isso um contato com N ciclos ja fechados voltava com os N abertos.
    UPDATE public.conversation_sla cs
       SET resolved_at = NULL,
           resolution_breached = NULL
     WHERE cs.id = (
       SELECT c2.id
         FROM public.conversation_sla c2
        WHERE c2.contact_id = NEW.id
          AND c2.resolved_at IS NOT NULL
        ORDER BY c2.created_at DESC, c2.id DESC
        LIMIT 1
     );
  END IF;

  RETURN NULL;
END;
$function$
