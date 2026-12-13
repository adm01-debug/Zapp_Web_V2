CREATE OR REPLACE FUNCTION public.notify_sla_violations()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_agora timestamptz := now();
  v_avisadas integer := 0;
  v_severidade text;
  r record;
BEGIN
  FOR r IN
    SELECT v.id,
           v.contact_id,
           v.violation_type,
           v.escalation_pct,
           v.queue_id
      FROM public.sla_violations v
     WHERE v.notified_at IS NULL
       AND v.resolved_at IS NULL
     ORDER BY v.detected_at
       FOR UPDATE SKIP LOCKED
  LOOP
    -- 150% do prazo = aviso (warning); 200% e 300% = critico (breached).
    v_severidade := CASE WHEN r.escalation_pct >= 200 THEN 'breached' ELSE 'warning' END;

    INSERT INTO public.sla_alert_events (contact_id, alert_type, severity, queue_id)
    VALUES (r.contact_id, r.violation_type, v_severidade, r.queue_id)
    ON CONFLICT (contact_id, alert_type, severity) WHERE resolved_at IS NULL
    DO NOTHING;

    -- A escada de severidade acompanha a escada de faixas: quando a faixa sobe
    -- para 200/300%%, o 'warning' do mesmo contato+tipo fica obsoleto (a conversa
    -- ja esta no nivel critico). Fechar evita duas linhas ativas para o mesmo
    -- problema em paineis e historico. resolved_by NULL = fechado pelo sistema.
    IF v_severidade = 'breached' THEN
      UPDATE public.sla_alert_events
         SET resolved_at = v_agora
       WHERE contact_id = r.contact_id
         AND alert_type = r.violation_type
         AND severity = 'warning'
         AND resolved_at IS NULL;
    END IF;

    UPDATE public.sla_violations
       SET notified_at = v_agora
     WHERE id = r.id;

    v_avisadas := v_avisadas + 1;
  END LOOP;

  RETURN v_avisadas;
END;
$function$
