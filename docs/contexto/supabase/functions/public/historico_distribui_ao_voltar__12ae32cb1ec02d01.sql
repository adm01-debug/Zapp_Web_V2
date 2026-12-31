CREATE OR REPLACE FUNCTION public.historico_distribui_ao_voltar()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_fila uuid;
  v_dono uuid;
BEGIN
  -- Roda junto com a gravação da mensagem: um erro aqui não pode recusar a mensagem do cliente.
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.contacts c WHERE c.id = NEW.contact_id AND c.lead_origin = 'whaticket_historico'
                   AND c.assigned_to IS NULL AND c.queue_id IS NULL) THEN
      RETURN NULL;
    END IF;
    SELECT r.agent_id INTO v_dono FROM public.client_wallet_rules r
    WHERE r.is_active AND (r.whatsapp_connection_id IS NULL OR r.whatsapp_connection_id = NEW.whatsapp_connection_id)
    ORDER BY r.priority DESC, r.created_at LIMIT 1;
    IF v_dono IS NULL THEN
      SELECT q.id INTO v_fila FROM public.queues q WHERE q.is_active AND NOT q.paused ORDER BY q.priority, q.created_at LIMIT 1;
      IF v_fila IS NULL THEN
        RETURN NULL;
      END IF;
      v_dono := public.queue_pick_agent(v_fila, NEW.contact_id);
    END IF;
    UPDATE public.contacts SET queue_id = v_fila, assigned_to = v_dono
    WHERE id = NEW.contact_id AND assigned_to IS NULL AND queue_id IS NULL;
    RETURN NULL;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'historico_distribui_ao_voltar: %', SQLERRM;
  END;
  RETURN NULL;
END;
$function$
