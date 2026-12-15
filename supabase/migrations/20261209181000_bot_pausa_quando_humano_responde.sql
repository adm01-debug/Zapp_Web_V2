-- IA-108c — o bot pausa quando um atendente RESPONDE a conversa.
--
-- A posse (conversation_ownership, 20261129160000) só nascia de ação explícita:
-- assume_conversation, transfer_conversation ou "Pausar o robô". Atendente que
-- respondia numa conversa sem atribuição não registrava nada, e o chatbot-l1
-- (que consulta conversation_owner, fail-closed) continuava respondendo por cima.
-- Mesmo com atribuição a posse vence em 30 min e a conversa voltava ao bot no
-- meio do atendimento. Furo apontado em
-- docs/audits/funcionalidades-pendentes-2026-11-28/03-ia.md:104.
--
-- Gatilho AFTER INSERT em messages que reaproveita hold_conversation(contato, 30)
-- (20261129162000) — a MESMA função e a MESMA janela de 30 min das portas de
-- assunção; nenhuma regra de posse é duplicada. Cada resposta renova a janela.
--
-- O QUE DISTINGUE HUMANO DE AUTOMAÇÃO (lido no código, não suposto):
--   `sender = 'agent' AND agent_id IS NOT NULL` NÃO basta. O bot L1 e a mensagem
--   de ausência (evolution-webhook-messages.ts) gravam `agent_id` = dono da
--   conexão, igual a um humano. O que os separa é a sessão: o atendente grava
--   por enqueue_outbound_message (RPC chamada com o JWT dele; auth.uid() fica
--   válido dentro do SECURITY DEFINER), enquanto bot, ausência, automações,
--   follow-up e eco do celular (fromMe) gravam com a service key (auth.uid() é
--   NULL). hold_conversation já exige auth.uid() e visibilidade do contato, então
--   o gatilho só age quando há um usuário real — e só se a mensagem é DELE
--   (agent_id = perfil de auth.uid()).
--
-- Nunca barra a gravação da mensagem: qualquer erro da posse vira WARNING.
-- A função do gatilho é SECURITY DEFINER com search_path fixo e sem EXECUTE para
-- anon/authenticated (gatilho não precisa de EXECUTE do chamador).

CREATE OR REPLACE FUNCTION public.messages_pausa_bot_quando_humano_responde()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  -- Sem usuário na sessão = bot, ausência, automação ou webhook: não é humano.
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;
  -- Só vale a mensagem que o próprio usuário da sessão assina.
  IF NEW.agent_id IS DISTINCT FROM public.get_profile_id_for_user(v_uid) THEN
    RETURN NEW;
  END IF;

  PERFORM public.hold_conversation(NEW.contact_id, 30);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'messages_pausa_bot_quando_humano_responde: posse não registrada (%): %',
    SQLSTATE, SQLERRM;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.messages_pausa_bot_quando_humano_responde() IS
  'IA-108c: resposta de atendente (sessão com auth.uid()) registra posse de 30 min via hold_conversation. Nunca barra o INSERT.';

REVOKE ALL ON FUNCTION public.messages_pausa_bot_quando_humano_responde() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_messages_pausa_bot_humano ON public.messages;
CREATE TRIGGER trg_messages_pausa_bot_humano
  AFTER INSERT ON public.messages
  FOR EACH ROW
  WHEN (NEW.sender = 'agent' AND NEW.agent_id IS NOT NULL AND NEW.contact_id IS NOT NULL)
  EXECUTE FUNCTION public.messages_pausa_bot_quando_humano_responde();
