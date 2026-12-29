-- Conversa transferida: a sessao do copiloto acompanha o novo atendente na hora.
--
-- Causa: a sessao so trocava de atendente na mensagem seguinte e guardava quem a abriu antes. No
-- mesmo dia, a analise dessa mensagem saia em nome de quem ja nao atendia o contato.
-- Mudanca: ao mudar o atendente do contato, a sessao passa para ele. A abertura so continua valendo
-- se foi dele (quem abre da fila e assume); senao, a analise espera ele abrir.
-- Rollback: DROP TRIGGER copilot_sessao_segue_atendente_trig ON public.contacts.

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
$function$;
REVOKE ALL ON FUNCTION public.copilot_sessao_segue_atendente() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER copilot_sessao_segue_atendente_trig
  AFTER UPDATE OF assigned_to ON public.contacts
  FOR EACH ROW WHEN (NEW.assigned_to IS DISTINCT FROM OLD.assigned_to)
  EXECUTE FUNCTION public.copilot_sessao_segue_atendente();
