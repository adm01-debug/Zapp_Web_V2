CREATE OR REPLACE FUNCTION public.copilot_sessao_segue_atendente()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_novo uuid;
BEGIN
  BEGIN
    SELECT p.user_id INTO v_novo FROM public.profiles p WHERE p.id = NEW.assigned_to;
    UPDATE public.copilot_sessions s
       SET profile_id = coalesce(v_novo, s.profile_id),
           aberta_por = CASE WHEN s.aberta_por = v_novo THEN s.aberta_por END,
           aberta_em  = CASE WHEN s.aberta_por = v_novo THEN s.aberta_em END
     WHERE s.conversation_id = NEW.id;
  EXCEPTION WHEN OTHERS THEN
    -- O copiloto nunca impede uma transferencia.
    RAISE WARNING 'copiloto: sessao do contato % nao acompanhou a transferencia: %', NEW.id, SQLERRM;
  END;
  RETURN NULL;
END;
$function$
