-- RECONSTRUCAO RETROATIVA. Este arquivo nao e prova do SQL que rodou em
-- producao: o registro `20261209181000 | bot_pausa_quando_humano_responde` existe
-- no ledger com `statements` VAZIO (zero elementos) e nunca teve arquivo no Git.
-- O conteudo abaixo foi extraido do estado real do banco oficial
-- `tnnnlkbymytvtqngbbqh` por `pg_get_functiondef` e pelo catalogo (`pg_trigger`,
-- `pg_get_triggerdef`, `pg_proc.proacl`) em 20/12/2026, conforme a regra 10 de
-- `docs/agentes/banco.md` ("o ledger ao vivo e a verdade"). O drift foi acusado
-- pelo run do db-live-guard de 15/12.
--
-- Para que serve: quando um atendente humano responde de verdade a um contato, o
-- bot para de responder naquela conversa por 30 minutos (posse via
-- `public.hold_conversation`), para o cliente nao receber atendente e robo ao
-- mesmo tempo na mesma janela.
--
-- Como a regra distingue humano de automacao: so conta quando ha usuario na
-- sessao (`auth.uid()`) E a mensagem esta assinada pelo perfil desse mesmo
-- usuario (`NEW.agent_id`). Bot, webhook, ausencia e automacao entram sem
-- `auth.uid()` e passam direto. Falha ao registrar posse vira RAISE WARNING e
-- NAO derruba o INSERT da mensagem -- a mensagem do atendente vale mais que a
-- pausa do bot.

CREATE OR REPLACE FUNCTION public.messages_pausa_bot_quando_humano_responde()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

-- Grants medidos no banco oficial em 20/12/2026: `proacl` =
-- {postgres=X/postgres,service_role=X/postgres}. PUBLIC, anon e authenticated NAO
-- tem EXECUTE. Trigger em Postgres nao exige EXECUTE do usuario que dispara, por
-- isso `authenticated` nao precisa do grant.
REVOKE ALL ON FUNCTION public.messages_pausa_bot_quando_humano_responde() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.messages_pausa_bot_quando_humano_responde() TO postgres, service_role;

-- Trigger medido em producao em 20/12/2026 (`pg_get_triggerdef`). O WHEN filtra
-- antes de entrar na funcao: so mensagem de agente, com perfil e com contato.
DROP TRIGGER IF EXISTS trg_messages_pausa_bot_humano ON public.messages;

CREATE TRIGGER trg_messages_pausa_bot_humano AFTER INSERT ON public.messages FOR EACH ROW WHEN (((new.sender = 'agent'::text) AND (new.agent_id IS NOT NULL) AND (new.contact_id IS NOT NULL))) EXECUTE FUNCTION messages_pausa_bot_quando_humano_responde();
