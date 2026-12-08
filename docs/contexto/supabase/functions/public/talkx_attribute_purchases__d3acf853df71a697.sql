CREATE OR REPLACE FUNCTION public.talkx_attribute_purchases(p_since timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 5000)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_window_days integer;
  v_since       timestamptz;
  v_scanned     integer := 0;
  v_attributed  integer := 0;
  v_no_touch    integer := 0;
  v_duplicate   integer := 0;
  v_rejected    integer := 0;
  v_sale        record;
  v_recipient   record;
  v_result      jsonb;
BEGIN
  v_window_days := COALESCE(
    (SELECT NULLIF(value #>> '{}', '')::integer
       FROM public.talkx_settings WHERE key = 'attribution_window_days'),
    30
  );
  IF v_window_days < 0 THEN
    RAISE EXCEPTION 'talkx_attribution_window_invalid' USING ERRCODE = '22023';
  END IF;

  IF p_limit IS NULL OR p_limit <= 0 THEN
    RAISE EXCEPTION 'talkx_attribution_limit_invalid' USING ERRCODE = '22023';
  END IF;

  v_since := COALESCE(p_since, now() - (v_window_days || ' days')::interval);

  FOR v_sale IN
    SELECT c.id, c.occurred_at, c.value, c.currency,
           r.contact_id
      FROM public.talkx_conversions c
      JOIN public.talkx_recipients r ON r.id = c.recipient_id
     WHERE COALESCE(c.source, '') <> 'deal'
       AND COALESCE(c.value, 0) > 0
       AND r.contact_id IS NOT NULL
       AND c.occurred_at >= v_since
       AND NOT EXISTS (
             SELECT 1
               FROM public.talkx_conversions d
              WHERE d.source = 'deal'
                AND d.external_ref = 'conv:' || c.id::text
           )
     ORDER BY c.occurred_at, c.id
     LIMIT p_limit
  LOOP
    v_scanned := v_scanned + 1;

    -- Ultimo toque: o envio mais recente ao MESMO contato, anterior a venda e dentro da
    -- janela. Uma venda conta para uma unica campanha.
    SELECT r.id, r.campaign_id
      INTO v_recipient
      FROM public.talkx_recipients r
     WHERE r.contact_id = v_sale.contact_id
       AND r.sent_at IS NOT NULL
       AND r.sent_at <= v_sale.occurred_at
       AND r.sent_at >= v_sale.occurred_at - (v_window_days || ' days')::interval
     ORDER BY r.sent_at DESC, r.id
     LIMIT 1;

    IF NOT FOUND THEN
      v_no_touch := v_no_touch + 1;
      CONTINUE;
    END IF;

    BEGIN
      v_result := public.record_talkx_conversion(
        v_recipient.campaign_id,
        'conv:' || v_sale.id::text,
        COALESCE(v_sale.value, 0),
        'deal',
        COALESCE(v_sale.currency, 'BRL'),
        NULL,
        v_recipient.id,
        v_sale.occurred_at,
        jsonb_build_object(
          'conversion_id', v_sale.id,
          'recipient_id',  v_recipient.id,
          'window_days',   v_window_days,
          'model',         'last_touch'
        )
      );
    EXCEPTION
      WHEN invalid_parameter_value OR check_violation THEN
        -- Uma venda invalida nao pode travar o lote inteiro de atribuicao.
        -- record_talkx_conversion usa SQLSTATE 22023 para valor negativo, valor acima de
        -- conversion_max_value e occurred_at no futuro.
        v_rejected := v_rejected + 1;
        CONTINUE;
    END;

    IF v_result ->> 'status' = 'recorded' THEN
      v_attributed := v_attributed + 1;
    ELSE
      v_duplicate := v_duplicate + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'scanned',          v_scanned,
    'attributed',       v_attributed,
    'skipped_no_touch', v_no_touch,
    'duplicates',       v_duplicate,
    'rejected',         v_rejected,
    'since',            v_since,
    'window_days',      v_window_days
  );
END;
$function$
