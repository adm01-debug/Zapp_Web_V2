-- I091 · Conversa sem resposta passa a existir no SLA
--
-- CAUSA: a única função que insere em public.conversation_sla é
-- register_first_response_internal, chamada quando o ATENDENTE responde. Cliente que escreveu e
-- nunca foi respondido não tem linha: some da conta, que por isso mostrava 100% respondidas
-- (medido em 26/12/2026: 4.826 ciclos, 0 com first_response_at nulo; 758 contatos escreveram
-- nos últimos 30 dias sem nenhuma resposta de atendente).
--
-- O QUE MUDA: a mensagem recebida do cliente abre o ciclo com first_response_at nulo quando o
-- contato não tem ciclo em aberto. A resposta fecha a espera no MESMO ciclo, pelo caminho que já
-- existe (20261219316000, passo 1). As telas já leem a tabela: painel de SLA ("pendentes"),
-- War Room, alertas e linha do tempo da conversa.
--
-- NÃO ABRE CICLO: grupo; mensagem apagada; contato na lixeira; conversa que continua encerrada
-- (ex.: nota de pesquisa, que não reabre); mensagem antiga trazida por importação (mais de 24 h,
-- a mesma janela de check_sla_alert_events); mensagem já respondida depois.
-- SEM carga do passado: vale das próximas mensagens em diante.
-- Falha aqui NUNCA derruba o recebimento da mensagem (vira WARNING).
--
-- Rollback:
--   DROP TRIGGER IF EXISTS trg_messages_sla_open_cycle ON public.messages;
--   DROP FUNCTION IF EXISTS public.messages_sla_open_cycle_trigger();

CREATE OR REPLACE FUNCTION public.messages_sla_open_cycle_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_phone text;
  v_status text;
  v_deleted timestamptz;
BEGIN
  IF NEW.created_at < now() - interval '24 hours' THEN
    RETURN NULL;
  END IF;

  -- Roda depois de trg_conversation_reopen_on_inbound (ordem alfabética): se a mensagem
  -- reabriu a conversa, o status lido aqui já é o novo.
  SELECT c.phone, c.conversation_status, c.deleted_at
    INTO v_phone, v_status, v_deleted
    FROM public.contacts c
   WHERE c.id = NEW.contact_id;

  IF NOT FOUND OR v_deleted IS NOT NULL OR v_status IN ('resolved', 'archived') THEN
    RETURN NULL;
  END IF;

  IF v_phone LIKE '%@g.us'
     OR EXISTS (SELECT 1 FROM public.whatsapp_groups g
                 WHERE replace(g.group_id, '@g.us', '') = v_phone) THEN
    RETURN NULL;
  END IF;

  -- Mesma trava de register_first_response_internal: pergunta e resposta quase
  -- simultâneas não abrem dois ciclos.
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.contact_id::text, 42));

  IF EXISTS (SELECT 1 FROM public.conversation_sla cs
              WHERE cs.contact_id = NEW.contact_id AND cs.resolved_at IS NULL)
     OR EXISTS (SELECT 1 FROM public.messages r
                 WHERE r.contact_id = NEW.contact_id
                   AND r.sender = 'agent'
                   AND r.status IN ('sent', 'delivered', 'read')
                   AND r.created_at > NEW.created_at) THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.conversation_sla (contact_id, first_message_at)
  VALUES (NEW.contact_id, NEW.created_at)
  ON CONFLICT (contact_id) WHERE first_response_at IS NULL DO NOTHING;

  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'messages_sla_open_cycle_trigger: ciclo nao aberto (%)', SQLSTATE;
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.messages_sla_open_cycle_trigger() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_messages_sla_open_cycle ON public.messages;
CREATE TRIGGER trg_messages_sla_open_cycle
  AFTER INSERT ON public.messages
  FOR EACH ROW
  WHEN (NEW.sender = 'contact'
        AND NEW.contact_id IS NOT NULL
        AND NEW.whatsapp_group_id IS NULL
        AND NEW.is_deleted IS NOT TRUE)
  EXECUTE FUNCTION public.messages_sla_open_cycle_trigger();

COMMENT ON FUNCTION public.messages_sla_open_cycle_trigger() IS
  'Abre o ciclo de SLA (first_response_at nulo) na mensagem do cliente quando não há ciclo em aberto, para a conversa sem resposta aparecer.';
