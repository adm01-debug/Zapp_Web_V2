CREATE OR REPLACE FUNCTION public.sla_mon_run(p_window_hours integer DEFAULT 72)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_janela interval;
  v_total integer := 0;
  v_severidade text;
  r record;
BEGIN
  -- O pg_cron roda como dono, sem JWT: record_sla_alert exige sessao autenticada e
  -- aceita service_role. Mesmo padrao dos outros crons do repo (talkx_engine_tick,
  -- f58b_sweeper_itens_no_cron): marca o papel no request antes de chamar.
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);

  v_janela := make_interval(hours => greatest(1, least(coalesce(p_window_hours, 72), 168)));

  FOR r IN
    SELECT cs.contact_id,
           (now() - max(cs.first_message_at)) AS atraso
      FROM public.conversation_sla cs
     WHERE cs.contact_id IS NOT NULL
       AND cs.first_response_at IS NULL
       AND cs.resolved_at IS NULL
       AND cs.first_message_at >= now() - v_janela
       -- Prazo base: 5 min, o mesmo carimbado por register_first_response_internal.
       AND now() > cs.first_message_at + interval '5 minutes'
       -- Ja existe resposta efetiva do atendente depois da abertura? Nao e violacao.
       AND NOT EXISTS (
             SELECT 1 FROM public.messages m
              WHERE m.contact_id = cs.contact_id
                AND m.sender = 'agent'
                AND m.status IN ('sent', 'delivered', 'read')
                AND m.created_at > cs.first_message_at
           )
     GROUP BY cs.contact_id
  LOOP
    -- 'breached' acima de 2x o prazo base; 'warning' acima de 1x.
    v_severidade := CASE WHEN r.atraso > interval '10 minutes' THEN 'breached' ELSE 'warning' END;

    BEGIN
      PERFORM public.record_sla_alert(r.contact_id, 'first_response', v_severidade);
      v_total := v_total + 1;
    EXCEPTION WHEN OTHERS THEN
      -- Um contato problematico nao derruba a varredura dos demais.
      CONTINUE;
    END;
  END LOOP;

  RETURN v_total;
END;
$function$
