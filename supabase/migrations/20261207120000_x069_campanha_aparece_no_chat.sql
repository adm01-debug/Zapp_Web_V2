-- X069 (parte 1) — o disparo da campanha passa a aparecer no Chat do contato.
--
-- Antes: `record_talkx_recipient_sent` contabilizava a entrega em
-- `talkx_recipients`/`talkx_campaigns` e NADA era gravado em `messages`. O cliente
-- recebia a mensagem no WhatsApp, mas o agente abria a conversa no Chat e não via
-- o que foi disparado — o histórico ficava com um buraco entre a última mensagem
-- humana e a resposta do cliente.
--
-- Agora: a mesma RPC que consome a claim de entrega grava a mensagem em
-- `messages`, na mesma transação. A idempotência vem de graça: a UPDATE só vence
-- com `status = 'sending'` e o claim token da vez, então a linha é inserida uma
-- única vez por entrega confirmada. Reenvio manual gera nova claim e novo
-- `external_id` — logo, nova mensagem, como deve ser.
--
-- O INSERT é best-effort de propósito: se `messages` recusar a linha (CHECK novo,
-- coluna renomeada), a entrega já confirmada pelo provedor NÃO pode virar falha
-- contábil e mandar o destinatário para quarentena. O sub-bloco com EXCEPTION
-- cria um savepoint e engole só a trilha do Chat, preservando a contabilidade.
--
-- Rollback: reaplicar a versão anterior de `record_talkx_recipient_sent`
-- (20260912110000_harden_talkx_delivery_receipts.sql).

CREATE OR REPLACE FUNCTION public.record_talkx_recipient_sent(
  p_recipient_id uuid,
  p_claim_token uuid,
  p_external_id text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_campaign_id uuid;
  v_external_id text := NULLIF(btrim(p_external_id), '');
  v_message_text text;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF p_recipient_id IS NULL OR p_claim_token IS NULL
     OR v_external_id IS NULL OR length(v_external_id) > 512 THEN
    RAISE EXCEPTION 'invalid_talkx_delivery_receipt' USING ERRCODE = '22023';
  END IF;

  -- Serializes identical provider receipts without assuming that Evolution IDs
  -- are globally unique across every customer instance.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_external_id, 0));
  IF EXISTS (
    SELECT 1
    FROM public.talkx_recipients AS duplicate
    WHERE duplicate.external_id = v_external_id
      AND duplicate.id <> p_recipient_id
  ) THEN
    RAISE EXCEPTION 'talkx_provider_receipt_already_recorded' USING ERRCODE = '23505';
  END IF;

  UPDATE public.talkx_recipients AS recipient
     SET status = 'sent',
         sent_at = statement_timestamp(),
         external_id = v_external_id,
         error_message = NULL,
         delivery_claim_token = NULL,
         delivery_claimed_at = NULL,
         delivery_claim_expires_at = NULL,
         delivery_claimed_by = NULL,
         delivery_last_claim_token = p_claim_token,
         updated_at = statement_timestamp()
   WHERE recipient.id = p_recipient_id
     AND recipient.status = 'sending'
     AND recipient.delivery_claim_token = p_claim_token
     AND recipient.provider_dispatch_started_at IS NOT NULL
  RETURNING recipient.campaign_id INTO v_campaign_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'talkx_delivery_claim_conflict' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.talkx_campaigns AS campaign
     SET sent_count = campaign.sent_count + 1,
         updated_at = statement_timestamp()
   WHERE campaign.id = v_campaign_id;

  -- X069: espelha a mensagem entregue no Chat do contato.
  BEGIN
    SELECT COALESCE(
             NULLIF(btrim(recipient.personalized_message), ''),
             NULLIF(btrim(campaign.message_template), ''),
             '(mensagem da campanha)'
           )
      INTO v_message_text
      FROM public.talkx_recipients AS recipient
      JOIN public.talkx_campaigns AS campaign ON campaign.id = recipient.campaign_id
     WHERE recipient.id = p_recipient_id;

    INSERT INTO public.messages (
      contact_id,
      whatsapp_connection_id,
      sender,
      content,
      message_type,
      media_url,
      external_id,
      status,
      channel_type,
      is_read
    )
    SELECT recipient.contact_id,
           campaign.whatsapp_connection_id,
           'agent',
           v_message_text,
           CASE
             WHEN recipient.media_url_snapshot IS NOT NULL
               THEN COALESCE(NULLIF(btrim(recipient.media_type_snapshot), ''), 'image')
             ELSE 'text'
           END,
           recipient.media_url_snapshot,
           v_external_id,
           'sent',
           'whatsapp',
           true
      FROM public.talkx_recipients AS recipient
      JOIN public.talkx_campaigns AS campaign ON campaign.id = recipient.campaign_id
     WHERE recipient.id = p_recipient_id
       AND recipient.contact_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM public.messages AS existing
         WHERE existing.external_id = v_external_id
       );
  EXCEPTION WHEN OTHERS THEN
    -- Trilha do Chat é acessória: nunca derruba a contabilidade da entrega.
    NULL;
  END;
END;
$function$;

REVOKE ALL ON FUNCTION public.record_talkx_recipient_sent(uuid, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_talkx_recipient_sent(uuid, uuid, text)
  TO service_role;
