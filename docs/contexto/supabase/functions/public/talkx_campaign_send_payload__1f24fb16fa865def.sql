CREATE OR REPLACE FUNCTION public.talkx_campaign_send_payload(p_campaign_id uuid, p_recipient_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_campaign public.talkx_campaigns%ROWTYPE;
  v_personalized text;
BEGIN
  SELECT * INTO v_campaign FROM public.talkx_campaigns campaign WHERE campaign.id = p_campaign_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'talkx_campaign_not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT destinatario.personalized_message INTO v_personalized
    FROM public.talkx_recipients destinatario
   WHERE destinatario.id = p_recipient_id
     AND destinatario.campaign_id = p_campaign_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'talkx_recipient_not_found' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'interactive', v_campaign.interactive,
    -- Mensagem que o cliente le se o aparelho nao exibir botoes/enquete.
    'reserve_text', public.talkx_interactive_reserve_text(
      v_campaign.interactive,
      COALESCE(v_personalized, v_campaign.message_template)
    ),
    -- false = mensagem simples: a Edge segue o caminho de hoje, sem mudanca.
    'has_cta', v_campaign.interactive IS NOT NULL
  );
END;
$function$
