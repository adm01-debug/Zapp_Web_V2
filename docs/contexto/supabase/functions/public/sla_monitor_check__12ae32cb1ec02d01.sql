CREATE OR REPLACE FUNCTION public.sla_monitor_check()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ids text[];
  v_total int;
  v_chave text;
BEGIN
  SELECT coalesce(array_agg(s.id::text), ARRAY[]::text[])
    INTO v_ids
    FROM public.conversation_sla s
   WHERE s.first_response_breached IS TRUE;

  v_total := coalesce(array_length(v_ids, 1), 0);
  IF v_total = 0 THEN
    RETURN 'sem-violacao';
  END IF;

  v_chave := public.sla_incident_key(v_ids);

  -- Precheck: alerta já existe (inclusive dispensado) = incidente representado.
  IF EXISTS (SELECT 1 FROM public.warroom_alerts w WHERE w.dedupe_key = v_chave) THEN
    RETURN 'existe';
  END IF;

  INSERT INTO public.warroom_alerts (alert_type, title, message, source, dedupe_key)
  VALUES (
    'critical',
    v_total || ' SLA(s) Violado(s)',
    'Existem ' || v_total || ' conversas com SLA violado que precisam de atenção imediata.',
    'sla-monitor',
    v_chave
  );

  RETURN 'criado';
EXCEPTION WHEN unique_violation THEN
  -- Corrida com o navegador ou com outro ciclo: a chave é a trava final.
  RETURN 'existe';
END
$function$
