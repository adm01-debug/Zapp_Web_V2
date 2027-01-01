CREATE OR REPLACE FUNCTION public.trg_enroll_followup_on_close()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Mesma lista de fn_enqueue_csat_on_closure: quem nao foi atendido nao entra em acompanhamento.
  IF NEW.close_reason IN ('spam', 'duplicate', 'transferred', 'no_response', 'inactivity') THEN
    RETURN NEW;
  END IF;
  PERFORM public.enroll_followup_sequence(NEW.contact_id, 'ticket_resolved');
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- O acompanhamento nunca impede o encerramento, mas quem encerrou fica sabendo.
    RAISE WARNING 'trg_enroll_followup_on_close: %', SQLERRM;
    BEGIN
      INSERT INTO public.notifications (user_id, title, message, type, metadata, dedupe_key)
      SELECT p.user_id, 'Acompanhamento não começou',
             'A conversa foi encerrada, mas a sequência de acompanhamento não pôde começar. Avise o administrador.',
             'warning', jsonb_build_object('contact_id', NEW.contact_id, 'closure_id', NEW.id),
             'followup-falhou:' || NEW.id
        FROM public.profiles p WHERE p.id = NEW.closed_by
      ON CONFLICT DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'trg_enroll_followup_on_close: aviso nao gravado: %', SQLERRM;
    END;
    RETURN NEW;
END;
$function$
