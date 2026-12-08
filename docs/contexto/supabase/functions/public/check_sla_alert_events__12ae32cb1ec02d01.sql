CREATE OR REPLACE FUNCTION public.check_sla_alert_events()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_agora timestamptz := now();
  v_novos integer := 0;
  v_sev text;
  v_target integer;
  r record;
BEGIN
  -- (a) Primeira resposta: o relógio corre desde a mensagem do contato.
  FOR r IN
    SELECT cs.contact_id, cs.first_response_at, cs.first_message_at
      FROM public.conversation_sla cs
      JOIN public.contacts c ON c.id = cs.contact_id
     WHERE cs.resolved_at IS NULL
       AND c.conversation_status IS DISTINCT FROM 'resolved'
       AND c.conversation_status IS DISTINCT FROM 'archived'
       -- Janela de frescor: no servidor não há tela para filtrar por período, e
       -- backlog antigo (conversa aberta há dias, muitas vezes por importação)
       -- registraria tudo de uma vez na primeira execução. A varredura olha 24h.
       AND cs.first_message_at >= v_agora - interval '24 hours'
       AND cs.first_response_at IS NULL
       AND cs.first_message_at IS NOT NULL
  LOOP
    v_target := public.resolve_applicable_first_response_minutes(r.contact_id);
    v_sev := public.sla_alert_severity(r.first_message_at, v_target);
    IF v_sev IS NOT NULL THEN
      PERFORM public.record_sla_alert(r.contact_id, 'first_response', v_sev);
      v_novos := v_novos + 1;
    END IF;
  END LOOP;

  -- (b) Resolução: da primeira resposta (ou da primeira mensagem, se ninguém respondeu ainda).
  FOR r IN
    SELECT cs.contact_id, cs.first_message_at, cs.first_response_at
      FROM public.conversation_sla cs
      JOIN public.contacts c ON c.id = cs.contact_id
     WHERE cs.resolved_at IS NULL
       AND c.conversation_status IS DISTINCT FROM 'resolved'
       AND c.conversation_status IS DISTINCT FROM 'archived'
       AND coalesce(cs.first_response_at, cs.first_message_at) >= v_agora - interval '24 hours'
  LOOP
    v_target := public.resolve_applicable_resolution_minutes(r.contact_id);
    v_sev := public.sla_alert_severity(coalesce(r.first_response_at, r.first_message_at), v_target);
    IF v_sev IS NOT NULL THEN
      PERFORM public.record_sla_alert(r.contact_id, 'resolution', v_sev);
      v_novos := v_novos + 1;
    END IF;
  END LOOP;

  -- Fecha o alerta ATIVO de quem já saiu da conversa aberta: alerta de SLA não
  -- pode ficar aberto para sempre (travaria o painel de histórico).
  UPDATE public.sla_alert_events e
     SET resolved_at = v_agora
   WHERE e.resolved_at IS NULL
     AND NOT EXISTS (
       SELECT 1
         FROM public.conversation_sla cs
         JOIN public.contacts c ON c.id = cs.contact_id
        WHERE cs.contact_id = e.contact_id
          AND cs.resolved_at IS NULL
          AND c.conversation_status IS DISTINCT FROM 'resolved'
          AND c.conversation_status IS DISTINCT FROM 'archived'
     );

  RETURN v_novos;
END;
$function$
