-- SLA-MON · o monitor de SLA passa a ter batida no SERVIDOR
--
-- PROBLEMA FECHADO AQUI
--   O detector de SLA violado vivia so no navegador (src/hooks/business/useWarRoomAlerts.ts,
--   setInterval de 60 s). Consequencias reais: (a) com nenhum atendente logado, ninguem
--   percebe a violacao; (b) cada aba disparava o proprio ciclo; (c) a trilha persistente
--   (public.sla_alert_events, migration 20261011180337) existia mas NINGUEM a alimentava —
--   o proprio arquivo dizia "cron futuro".
--
-- O QUE ESTA MIGRATION FAZ
--   1. public.sla_mon_run(p_window_hours int default 72) — varre as conversas com 1a resposta
--      estourada e grava UM evento por contato via public.record_sla_alert (idempotente pelo
--      UNIQUE parcial (contato, tipo, severidade) WHERE resolved_at IS NULL). O contato e o
--      campo NOT NULL de sla_alert_events; conversation_sla tem PK id e nao garante unicidade
--      por contato, entao o contato e agregado com max() do primeiro atraso.
--   2. public.sla_mon_resolve_answered() — fecha os eventos ativos cujo contato ja recebeu a
--      1a resposta depois do alerta (o alerta era "ninguem respondeu"; chegou resposta, acabou).
--   3. Agendamento pg_cron a cada 5 min, so quando a extensao existe (replay local nao a tem).
--
-- SEGURANCA
--   As duas funcoes sao SECURITY DEFINER com search_path fixo, nao recebem sessao de usuario e
--   sao REVOKE de public/anon/authenticated: so o pg_cron (que roda como dono) e service_role
--   executam. p_window_hours e limitado a 1..168 por greatest/least. Nenhum dado pessoal novo
--   e gravado: sla_alert_events guarda id de contato, tipo, severidade, fila e instantes.
--
-- ROLLBACK
--   SELECT cron.unschedule('sla-mon-servidor');
--   DROP FUNCTION IF EXISTS public.sla_mon_resolve_answered();
--   DROP FUNCTION IF EXISTS public.sla_mon_run(int);
--   (os eventos ja gravados permanecem — sao historico, nao configuracao.)

-- ============================================================================
-- 1) Varredura: grava o alerta de 1a resposta estourada
-- ============================================================================
CREATE OR REPLACE FUNCTION public.sla_mon_run(p_window_hours integer DEFAULT 72)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $fn$
DECLARE
  v_janela interval;
  v_total integer := 0;
  v_severidade text;
  r record;
BEGIN
  -- O pg_cron roda como dono, sem JWT: record_sla_alert exige sessao autenticada e
  -- aceita service_role. Mesmo padrao dos outros crons do repo (talkx_engine_tick,
  -- f58b_sweeper_itens_no_cron): marca o papel no request antes de chamar.
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);

  v_janela := make_interval(hours => greatest(1, least(coalesce(p_window_hours, 72), 168)));

  FOR r IN
    SELECT cs.contact_id,
           (now() - max(cs.first_message_at)) AS atraso
      FROM public.conversation_sla cs
     WHERE cs.contact_id IS NOT NULL
       AND cs.first_response_at IS NULL
       AND cs.resolved_at IS NULL
       AND cs.first_message_at >= now() - v_janela
       -- Prazo base: 5 min, o mesmo carimbado por register_first_response_internal.
       AND now() > cs.first_message_at + interval '5 minutes'
       -- Ja existe resposta efetiva do atendente depois da abertura? Nao e violacao.
       AND NOT EXISTS (
             SELECT 1 FROM public.messages m
              WHERE m.contact_id = cs.contact_id
                AND m.sender = 'agent'
                AND m.status IN ('sent', 'delivered', 'read')
                AND m.created_at > cs.first_message_at
           )
     GROUP BY cs.contact_id
  LOOP
    -- 'breached' acima de 2x o prazo base; 'warning' acima de 1x.
    v_severidade := CASE WHEN r.atraso > interval '10 minutes' THEN 'breached' ELSE 'warning' END;

    BEGIN
      PERFORM public.record_sla_alert(r.contact_id, 'first_response', v_severidade);
      v_total := v_total + 1;
    EXCEPTION WHEN OTHERS THEN
      -- Um contato problematico nao derruba a varredura dos demais.
      CONTINUE;
    END;
  END LOOP;

  RETURN v_total;
END;
$fn$;

COMMENT ON FUNCTION public.sla_mon_run(integer) IS
  'SLA-MON · grava sla_alert_events de 1a resposta estourada (janela em horas, 1..168). '
  'Idempotente: record_sla_alert nao duplica alerta ativo. Chamada pelo pg_cron a cada 5 min.';

REVOKE ALL ON FUNCTION public.sla_mon_run(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sla_mon_run(integer) TO service_role;

-- ============================================================================
-- 2) Fechamento: contato respondeu, o alerta de 1a resposta nao vale mais
-- ============================================================================
CREATE OR REPLACE FUNCTION public.sla_mon_resolve_answered()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $fn$
DECLARE
  v_total integer := 0;
BEGIN
  -- Sem JWT no pg_cron: mesma marca de papel da varredura (o UPDATE passa pelas RLS).
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);

  WITH respondidos AS (
    UPDATE public.sla_alert_events e
       SET resolved_at = now()
     WHERE e.alert_type = 'first_response'
       AND e.resolved_at IS NULL
       AND EXISTS (
             SELECT 1
               FROM public.conversation_sla cs
              WHERE cs.contact_id = e.contact_id
                AND cs.first_response_at IS NOT NULL
                AND cs.first_response_at > e.created_at - interval '1 minute'
           )
    RETURNING e.id
  )
  SELECT count(*) INTO v_total FROM respondidos;

  RETURN v_total;
END;
$fn$;

COMMENT ON FUNCTION public.sla_mon_resolve_answered() IS
  'SLA-MON · resolve os alertas ativos de 1a resposta cujo contato ja foi respondido. '
  'resolved_by fica NULL porque quem resolveu foi o relogio, nao um staff.';

REVOKE ALL ON FUNCTION public.sla_mon_resolve_answered() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sla_mon_resolve_answered() TO service_role;

-- ============================================================================
-- 3) Agendador (so quando pg_cron existe — replay local nao o tem)
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'sla-mon-servidor') THEN
      PERFORM cron.unschedule('sla-mon-servidor');
    END IF;
    PERFORM cron.schedule(
      'sla-mon-servidor',
      '*/5 * * * *',
      $cron$SELECT public.sla_mon_resolve_answered() + public.sla_mon_run(72);$cron$
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SLA-MON: agendamento pg_cron nao aplicado (%) — funcoes criadas, cron fica para o ambiente.', SQLERRM;
END
$$;
