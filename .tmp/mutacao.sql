CREATE OR REPLACE FUNCTION public.sla_first_response_evaluate(
  p_contact_id uuid,
  p_open_id uuid,
  p_first_message_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_minutes integer;
  v_deadline timestamptz;
  v_warn_ante interval;
  v_acted boolean := false;
BEGIN
  IF p_contact_id IS NULL OR p_open_id IS NULL OR p_first_message_at IS NULL THEN
    RETURN false;
  END IF;

  -- Mesma trava por contato de register_first_response_internal: a varredura e o registro da
  -- resposta nao se atropelam (quem entra depois ve a linha ja fechada e nao age).
  PERFORM pg_advisory_xact_lock(hashtextextended(p_contact_id::text, 42));

  -- O job do pg_cron roda SEM JWT (auth.uid() e auth.role() nulos). record_sla_alert exige
  -- staff; marcamos a sessao como service_role de forma LOCAL a transacao para que o alerta
  -- do SISTEMA possa ser registrado pela mesma via (record_sla_alert), sem reimplementar a
  -- idempotencia dele. Efeito colateral contido: e transaction-local e so a varredura chama.
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  END IF;

  -- Prazo pela hierarquia unica; 5 min e o padrao de sistema (mesmo fallback do registro).
  SELECT r.first_response_minutes INTO v_minutes
    FROM public.resolve_applicable_sla(p_contact_id) r
   LIMIT 1;
  v_minutes := coalesce(v_minutes, 5);

  v_deadline := p_first_message_at + make_interval(mins => v_minutes);
  -- Limiar de aviso = falta <= 30% do prazo, com piso de 1 minuto (espelha useSLACalculation).
  v_warn_ante := greatest(
    make_interval(secs => ceil(v_minutes * 60 * 0.3)),
    interval '1 minute'
  );

  IF now() >= v_deadline THEN
    UPDATE public.conversation_sla
       SET first_response_breached = true
     WHERE id = p_open_id;
    PERFORM public.record_sla_alert(p_contact_id, 'first_response', 'breached');
    v_acted := true;
  ELSIF now() >= v_deadline - v_warn_ante THEN
    PERFORM public.record_sla_alert(p_contact_id, 'first_response', 'warning');
    v_acted := true;
  END IF;

  RETURN v_acted;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sla_first_response_sweep(
  p_limit integer DEFAULT 500,
  p_lookback interval DEFAULT interval '24 hours'
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_row record;
  v_open_id uuid;
  v_acted integer := 0;
BEGIN
  IF p_limit IS NULL OR p_limit < 1 THEN
    RAISE EXCEPTION 'invalid_sweep_limit' USING ERRCODE = '22023';
  END IF;
  p_limit := least(p_limit, 5000);

  IF p_lookback IS NULL OR p_lookback < interval '1 hour' OR p_lookback > interval '7 days' THEN
    p_lookback := interval '24 hours';
  END IF;

  -- (A) Linhas ABERTAS que ja venceram OU entraram no limiar de aviso. O filtro e a REGRA
  -- COMPLETA (aberta + vencida), nunca o dia: a mensagem que atravessou a meia-noite entra.
  -- O LATERAL resolve o prazo uma vez por linha e mantem o lote só com o que ha a fazer.
  FOR v_row IN
    SELECT s.id AS open_id, s.contact_id, s.first_message_at
      FROM public.conversation_sla s
      LEFT JOIN LATERAL (
        SELECT r.first_response_minutes
          FROM public.resolve_applicable_sla(s.contact_id) r
         LIMIT 1
      ) a ON true
     WHERE s.first_response_at IS NULL
       AND s.resolved_at IS NULL
       AND now() >= s.first_message_at
                  + make_interval(mins => coalesce(a.first_response_minutes, 5))
                  - greatest(
                      make_interval(secs => ceil(coalesce(a.first_response_minutes, 5) * 60 * 0.3)),
                      interval '1 minute'
                    )
     ORDER BY s.first_message_at ASC
     LIMIT p_limit
  LOOP
    IF public.sla_first_response_evaluate(v_row.contact_id, v_row.open_id, v_row.first_message_at) THEN
      v_acted := v_acted + 1;
    END IF;
  END LOOP;

  -- (B) CICLOS NOVOS: o cliente escreveu (dentro da janela recente) depois da ultima resposta
  -- EFETIVA do atendente (sent/delivered/read) e ninguem respondeu ainda. Restringir a janela
  -- usa o indice de mensagens recentes e evita varrer contatos parados há dias (sem backfill).
  FOR v_row IN
    WITH eff AS (
      SELECT m.contact_id, m.created_at, (m.sender = 'agent') AS is_out
        FROM public.messages m
       WHERE m.contact_id IS NOT NULL
         AND (m.sender = 'contact'
              OR (m.sender = 'agent' AND m.status IN ('sent', 'delivered', 'read')))
         AND m.created_at > now() - p_lookback
    ),
    last_out AS (
      SELECT e.contact_id, max(e.created_at) AS last_out_at
        FROM eff e
       WHERE e.is_out
       GROUP BY e.contact_id
    ),
    pending AS (
      SELECT e.contact_id, min(e.created_at) AS pending_since
        FROM eff e
        LEFT JOIN last_out lo ON lo.contact_id = e.contact_id
       WHERE NOT e.is_out
         AND e.created_at > coalesce(lo.last_out_at, '-infinity'::timestamptz)
       GROUP BY e.contact_id
    )
    SELECT p.contact_id, p.pending_since
      FROM pending p
     WHERE NOT EXISTS (
             SELECT 1 FROM public.conversation_sla s
              WHERE s.contact_id = p.contact_id
                AND s.first_response_at IS NULL
           )
     ORDER BY p.pending_since ASC
     LIMIT p_limit
  LOOP
    v_open_id := NULL;

    -- Mesma trava por contato de register_first_response_internal (o INSERT e o gatilho da
    -- resposta nao podem criar/escolher linhas abertas diferentes ao mesmo tempo).
    PERFORM pg_advisory_xact_lock(hashtextextended(v_row.contact_id::text, 42));

    -- Idempotente por contato: o indice parcial garante no maximo UMA linha aberta.
    INSERT INTO public.conversation_sla (contact_id, first_message_at, first_response_at)
    VALUES (v_row.contact_id, v_row.pending_since, NULL)
    ON CONFLICT (contact_id) WHERE first_response_at IS NULL DO NOTHING
    RETURNING id INTO v_open_id;

    -- Corrida com o gatilho de resposta / outro tick: assume a linha aberta que ja existe.
    IF v_open_id IS NULL THEN
      SELECT s.id INTO v_open_id
        FROM public.conversation_sla s
       WHERE s.contact_id = v_row.contact_id
         AND s.first_response_at IS NULL
       ORDER BY s.created_at DESC
       LIMIT 1;
    END IF;

    IF v_open_id IS NOT NULL
       AND public.sla_first_response_evaluate(v_row.contact_id, v_open_id, v_row.pending_since) THEN
      v_acted := v_acted + 1;
    END IF;
  END LOOP;

  RETURN v_acted;
END;
$function$;
