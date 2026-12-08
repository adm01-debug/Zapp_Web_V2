CREATE OR REPLACE FUNCTION public.run_automation_time_inactive()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_automation record;
  v_alvo record;
  v_total integer := 0;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'run_automation_time_inactive: acesso restrito ao service_role' USING ERRCODE = '42501';
  END IF;

  FOR v_automation IN
    SELECT a.id, a.name, a.trigger_config
      FROM public.automations a
     WHERE a.is_active AND a.trigger_type = 'time_inactive'
       AND COALESCE((a.trigger_config->>'minutes')::integer, 0) > 0
  LOOP
    -- Contato cuja ÚLTIMA mensagem é do cliente e já passou da janela: é lead
    -- esperando resposta. A chave do evento usa a própria mensagem, então a mesma
    -- espera nunca dispara duas vezes.
    FOR v_alvo IN
      SELECT c.id AS contact_id, c.whatsapp_connection_id, c.assigned_to, m.id AS message_id
        FROM public.contacts c
        JOIN LATERAL (
          SELECT m.id, m.sender, m.created_at
            FROM public.messages m
           WHERE m.contact_id = c.id AND NOT COALESCE(m.is_deleted, false)
           ORDER BY m.created_at DESC
           LIMIT 1
        ) m ON true
       WHERE m.sender = 'contact'
         AND m.created_at <= now() - make_interval(mins => (v_automation.trigger_config->>'minutes')::integer)
         AND m.created_at >= now() - interval '7 days'  -- não ressuscita conversa antiga
         AND c.deleted_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM public.automation_executions ae
            WHERE ae.automation_id = v_automation.id
              AND ae.contact_id = c.id
              AND ae.event_key = 'time_inactive:' || m.id::text
         )
       LIMIT 200
    LOOP
      PERFORM public.run_automations(
        'time_inactive', v_alvo.contact_id, NULL,
        'time_inactive:' || v_alvo.message_id::text,
        v_alvo.whatsapp_connection_id, v_alvo.assigned_to
      );
      v_total := v_total + 1;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'contatos_acionados', v_total);
END;
$function$
