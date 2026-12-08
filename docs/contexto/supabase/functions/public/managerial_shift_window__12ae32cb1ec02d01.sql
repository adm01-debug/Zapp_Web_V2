CREATE OR REPLACE FUNCTION public.managerial_shift_window()
 RETURNS TABLE(opens_at timestamp with time zone, closes_at timestamp with time zone, is_open_now boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_today      date;
  v_dow        integer;
  v_now_tz     timestamptz;
  v_open       time;
  v_close      time;
  v_any_config boolean;
  v_any_open   boolean;
  v_opens_at   timestamptz;
  v_closes_at  timestamptz;
BEGIN
  IF NOT public.secd_caller_ok(NULL, false) THEN
    RAISE EXCEPTION 'managerial_shift_window: chamador sem sessao de usuario'
      USING ERRCODE = '42501';
  END IF;

  v_today := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_dow := EXTRACT(DOW FROM v_today)::integer;
  v_now_tz := now() AT TIME ZONE 'America/Sao_Paulo';

  SELECT
    bool_or(bh.open_time IS NOT NULL AND bh.close_time IS NOT NULL),
    bool_or(COALESCE(bh.is_open, false)),
    min(bh.open_time) FILTER (WHERE COALESCE(bh.is_open, false)),
    max(bh.close_time) FILTER (WHERE COALESCE(bh.is_open, false))
  INTO v_any_config, v_any_open, v_open, v_close
  FROM public.business_hours bh
  JOIN public.whatsapp_connections wc ON wc.id = bh.whatsapp_connection_id
  WHERE wc.status = 'connected'
    AND bh.day_of_week = v_dow;

  IF NOT COALESCE(v_any_config, false) THEN
    -- Sem configuração para hoje: a regra do sistema é "aberto" (is_within_business_hours).
    v_opens_at := (v_today + time '00:00') AT TIME ZONE 'America/Sao_Paulo';
    v_closes_at := ((v_today + 1) + time '00:00') AT TIME ZONE 'America/Sao_Paulo';
    RETURN QUERY SELECT v_opens_at, v_closes_at, true;
    RETURN;
  END IF;

  IF NOT COALESCE(v_any_open, false)
     OR v_open IS NULL OR v_close IS NULL
     -- fechamento igual à abertura com dia aberto não é uma janela; não inventa 24h
     OR v_open = v_close THEN
    RETURN;
  END IF;

  v_opens_at := (v_today + v_open) AT TIME ZONE 'America/Sao_Paulo';
  IF v_close < v_open THEN
    -- Janela que vira a noite (ex.: 18:00 -> 02:00): fecha no dia seguinte.
    v_closes_at := ((v_today + 1) + v_close) AT TIME ZONE 'America/Sao_Paulo';
  ELSE
    v_closes_at := (v_today + v_close) AT TIME ZONE 'America/Sao_Paulo';
  END IF;

  RETURN QUERY
  SELECT v_opens_at, v_closes_at, (v_now_tz >= v_opens_at AND v_now_tz < v_closes_at);
END;
$function$
