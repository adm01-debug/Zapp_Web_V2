-- SLA-MON — o monitor de SLA deixa de depender do navegador.
-- Rollback (SQL executável, na ordem):
--   SELECT cron.unschedule('sla-monitor-alerts-2min') WHERE EXISTS
--     (SELECT 1 FROM cron.job WHERE jobname = 'sla-monitor-alerts-2min');
--   DROP FUNCTION IF EXISTS public.check_sla_alert_events();
--   DROP FUNCTION IF EXISTS public.sla_alert_severity(timestamptz, integer, integer);
--
-- O QUE ESTA MIGRATION CRIA (100% ADITIVO — nenhuma tabela, coluna, policy ou
-- grant existente muda; `record_sla_alert` continua com a MESMA assinatura e as
-- mesmas regras de autorização):
--
--   1. public.sla_alert_severity(início, prazo, pct) — PURO. Dado (início,
--      prazo em minutos) devolve 'warning' (>= 80% do prazo), 'breached'
--      (>= 100%) ou NULL (dentro do prazo). É a mesma régua que a tela usa hoje
--      em src/hooks/sla/useSLANotifications.ts (slaAlertSeverity).
--
--   2. public.check_sla_alert_events() — varredura do cron. Para cada conversa
--      ABERTA (mesmo predicado de check_sla_violations: linha de SLA sem
--      resolved_at, contato não resolvido) calcula o prazo aplicável por contato
--      com as funções já existentes (resolve_applicable_first_response_minutes /
--      resolve_applicable_resolution_minutes) e grava a trilha auditável em
--      sla_alert_events via public.record_sla_alert (...) — a MESMA porta da tela,
--      que é idempotente enquanto o alerta está aberto.
--
--      Consequência direta: o registro em `sla_alert_events` passa a existir com
--      a aba fechada. Antes, sem navegador, ninguém gravava — o "monitor de SLA no
--      servidor" simplesmente não existia. O aviso ao operador (toast/som/aba) e o
--      alerta do War Room continuam no cliente: eles dependem da sessão de quem
--      olha, não do fato.
--
--   3. cron.schedule('sla-monitor-alerts-2min', '*/2 * * * *') — agendador.
--      Envolvido em bloco que não quebra a migration onde pg_cron não existe
--      (replay local/CI): só a função é criada.
--
-- SEM DADO PESSOAL: a função não imprime nem grava telefone, texto de mensagem
-- ou payload — só ids e a faixa do prazo. search_path = pg_catalog, public.

CREATE OR REPLACE FUNCTION public.sla_alert_severity(
  p_inicio timestamptz,
  p_target_minutes integer,
  p_pct_para_risco integer DEFAULT 80
)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT CASE
    WHEN p_inicio IS NULL
      OR p_target_minutes IS NULL
      OR p_target_minutes <= 0 THEN NULL
    WHEN extract(epoch FROM (now() - p_inicio)) / 60.0 >= p_target_minutes THEN 'breached'
    WHEN extract(epoch FROM (now() - p_inicio)) / 60.0 * 100.0 / p_target_minutes >= p_pct_para_risco THEN 'warning'
    ELSE NULL
  END;
$$;

COMMENT ON FUNCTION public.sla_alert_severity(timestamptz, integer, integer) IS
  'SLA-MON: regua do monitor de SLA (80% = warning, 100% = breached, dentro do prazo = null).';

CREATE OR REPLACE FUNCTION public.check_sla_alert_events()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_agora timestamptz := now();
  v_novos integer := 0;
  v_sev text;
  v_target integer;
  r record;
BEGIN
  -- O pg_cron executa sem JWT: record_sla_alert exige sessao e devolve erro
  -- silencioso (o loop engolia e retornava 0). Mesmo remedio dos outros crons
  -- do repo (talkx_engine_tick, f58b_sweeper_itens_no_cron).
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);

  -- (a) Primeira resposta: o relógio corre desde a mensagem do contato.
  FOR r IN
    SELECT cs.contact_id, cs.first_response_at, cs.first_message_at
      FROM public.conversation_sla cs
      JOIN public.contacts c ON c.id = cs.contact_id
     WHERE cs.resolved_at IS NULL
       AND c.conversation_status IS DISTINCT FROM 'resolved'
       AND c.conversation_status IS DISTINCT FROM 'archived'
       -- Janela de frescor: no servidor não há tela para filtrar por período, e
       -- backlog antigo (conversa aberta há dias, muitas vezes por importação)
       -- registraria tudo de uma vez na primeira execução. A varredura olha 24h.
       AND cs.first_message_at >= v_agora - interval '24 hours'
       AND cs.first_response_at IS NULL
       AND cs.first_message_at IS NOT NULL
  LOOP
    v_target := public.resolve_applicable_first_response_minutes(r.contact_id);
    v_sev := public.sla_alert_severity(r.first_message_at, v_target);
    IF v_sev IS NOT NULL THEN
      PERFORM public.record_sla_alert(r.contact_id, 'first_response', v_sev);
      v_novos := v_novos + 1;
    END IF;
  END LOOP;

  -- (b) Resolução: da primeira resposta (ou da primeira mensagem, se ninguém respondeu ainda).
  FOR r IN
    SELECT cs.contact_id, cs.first_message_at, cs.first_response_at
      FROM public.conversation_sla cs
      JOIN public.contacts c ON c.id = cs.contact_id
     WHERE cs.resolved_at IS NULL
       AND c.conversation_status IS DISTINCT FROM 'resolved'
       AND c.conversation_status IS DISTINCT FROM 'archived'
       AND coalesce(cs.first_response_at, cs.first_message_at) >= v_agora - interval '24 hours'
  LOOP
    v_target := public.resolve_applicable_resolution_minutes(r.contact_id);
    v_sev := public.sla_alert_severity(coalesce(r.first_response_at, r.first_message_at), v_target);
    IF v_sev IS NOT NULL THEN
      PERFORM public.record_sla_alert(r.contact_id, 'resolution', v_sev);
      v_novos := v_novos + 1;
    END IF;
  END LOOP;

  -- Fecha o alerta ATIVO de quem já saiu da conversa aberta: alerta de SLA não
  -- pode ficar aberto para sempre (travaria o painel de histórico).
  UPDATE public.sla_alert_events e
     SET resolved_at = v_agora
   WHERE e.resolved_at IS NULL
     AND NOT EXISTS (
       SELECT 1
         FROM public.conversation_sla cs
         JOIN public.contacts c ON c.id = cs.contact_id
        WHERE cs.contact_id = e.contact_id
          AND cs.resolved_at IS NULL
          AND c.conversation_status IS DISTINCT FROM 'resolved'
          AND c.conversation_status IS DISTINCT FROM 'archived'
     );

  RETURN v_novos;
END;
$$;

COMMENT ON FUNCTION public.check_sla_alert_events() IS
  'SLA-MON: varredura do cron que grava risco/estouro de SLA em sla_alert_events via record_sla_alert (idempotente enquanto ativo). Nao emite aviso: aviso ao operador e do cliente.';

REVOKE ALL ON FUNCTION public.check_sla_alert_events() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sla_alert_severity(timestamptz, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_sla_alert_events() TO service_role;
GRANT EXECUTE ON FUNCTION public.sla_alert_severity(timestamptz, integer, integer)
  TO authenticated, service_role;

-- Agendador (só quando pg_cron existe — replay local não o tem).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'sla-monitor-alerts-2min') THEN
      PERFORM cron.schedule('sla-monitor-alerts-2min', '*/2 * * * *',
                            $cron$SELECT public.check_sla_alert_events();$cron$);
    END IF;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SLA-MON: agendamento pg_cron nao aplicado (%) — funcao criada, cron fica para o ambiente.', SQLERRM;
END
$$;