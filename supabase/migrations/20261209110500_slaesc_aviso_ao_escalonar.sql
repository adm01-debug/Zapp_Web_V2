-- ============================================================================
-- SLA-ESC (parte 2): a faixa de escalonamento passa a AVISAR de verdade.
--
-- DEFEITO FECHADO: a migration 20261129120000 criou sla_violations e a varredura
-- que registra as faixas 150/200/300% do prazo — mas a violacao morria na tabela.
-- Ninguem era avisado: a unica superficie de aviso era useSLANotifications, um
-- canal Realtime de conversation_sla que so alcanca quem esta com a tela aberta,
-- e sla_violations nao alimentava nenhuma trilha de alerta.
--
-- O QUE ESTA MIGRATION FAZ
--
--   1. sla_violations.notified_at — marca quando a faixa virou aviso. E o que
--      torna a rotina idempotente: varredura repetida nao reavisa a mesma faixa.
--
--   2. public.notify_sla_violations() — le as faixas ATIVAS ainda nao avisadas e
--      grava o alerta persistente em public.sla_alert_events (a mesma trilha que
--      useSlaAlertEvents/SLAAlertHistory ja consomem, com Realtime) usando a
--      faixa como severidade: 150% = warning, 200%/300% = breached.
--      SECURITY DEFINER porque escreve em nome do sistema e precisa ver todos os
--      contatos; nao passa por record_sla_alert porque aquela RPC exige sessao
--      (auth.uid() ou service_role) e o cron roda sem nenhum dos dois. O INSERT
--      abaixo repete a mesma chave de idempotencia de record_sla_alert
--      (contato + tipo + severidade, apenas com resolved_at NULL).
--
--   3. cron.schedule('sla-escalation-notify', '2-59/5 * * * *') — roda 2 minutos
--      depois de cada ciclo de check_sla_violations (*/5), para o aviso sair no
--      mesmo ciclo que detectou a faixa. Envolvido em bloco que nao quebra a
--      migration onde pg_cron nao existe (replay local).
--
-- QUANDO A FAIXA SOBE, O AVISO SOBE JUNTO: sla_violation_upsert fecha a linha da
-- faixa anterior e insere uma linha nova para a faixa maior; a linha nova nasce
-- com notified_at NULL e gera um alerta de severidade maior (200/300 = breached).
-- Na subida para breached o 'warning' ativo do mesmo contato+tipo e' fechado,
-- para nao ficarem dois alertas ativos contando o mesmo problema.
--
-- RLS/ACL: nenhuma coluna nova exposta e' sensivel (SELECT ja e' filtrado por
-- is_contact_visible_to_user). A funcao e' de cron: EXECUTE fechado para PUBLIC,
-- anon e authenticated, aberto so para service_role.
--
-- search_path = pg_catalog, public (nomes publicos qualificados).
-- Sem BEGIN/COMMIT de topo: o gateway/replay controla a transacao.

-- ============================================================================
-- 1) Marca de aviso da faixa
-- ============================================================================

ALTER TABLE public.sla_violations
  ADD COLUMN IF NOT EXISTS notified_at timestamptz;

COMMENT ON COLUMN public.sla_violations.notified_at IS
  'SLA-ESC: quando a faixa virou alerta em sla_alert_events. NULL = ainda nao avisada.';

-- Apoio a varredura das nao avisadas (a tabela e' pequena, mas o cron roda a cada 5 min).
CREATE INDEX IF NOT EXISTS sla_violations_sem_aviso_idx
  ON public.sla_violations (detected_at)
  WHERE notified_at IS NULL AND resolved_at IS NULL;

-- ============================================================================
-- 2) Aviso das faixas ativas
-- ============================================================================

CREATE OR REPLACE FUNCTION public.notify_sla_violations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_agora timestamptz := now();
  v_avisadas integer := 0;
  v_severidade text;
  r record;
BEGIN
  FOR r IN
    SELECT v.id,
           v.contact_id,
           v.violation_type,
           v.escalation_pct,
           v.queue_id
      FROM public.sla_violations v
     WHERE v.notified_at IS NULL
       AND v.resolved_at IS NULL
     ORDER BY v.detected_at
       FOR UPDATE SKIP LOCKED
  LOOP
    -- 150% do prazo = aviso (warning); 200% e 300% = critico (breached).
    v_severidade := CASE WHEN r.escalation_pct >= 200 THEN 'breached' ELSE 'warning' END;

    INSERT INTO public.sla_alert_events (contact_id, alert_type, severity, queue_id)
    VALUES (r.contact_id, r.violation_type, v_severidade, r.queue_id)
    ON CONFLICT (contact_id, alert_type, severity) WHERE resolved_at IS NULL
    DO NOTHING;

    -- A escada de severidade acompanha a escada de faixas: quando a faixa sobe
    -- para 200/300%%, o 'warning' do mesmo contato+tipo fica obsoleto (a conversa
    -- ja esta no nivel critico). Fechar evita duas linhas ativas para o mesmo
    -- problema em paineis e historico. resolved_by NULL = fechado pelo sistema.
    IF v_severidade = 'breached' THEN
      UPDATE public.sla_alert_events
         SET resolved_at = v_agora
       WHERE contact_id = r.contact_id
         AND alert_type = r.violation_type
         AND severity = 'warning'
         AND resolved_at IS NULL;
    END IF;

    UPDATE public.sla_violations
       SET notified_at = v_agora
     WHERE id = r.id;

    v_avisadas := v_avisadas + 1;
  END LOOP;

  RETURN v_avisadas;
END;
$$;

COMMENT ON FUNCTION public.notify_sla_violations() IS
  'SLA-ESC: converte cada faixa ativa ainda nao avisada (150/200/300%%) em alerta persistente em sla_alert_events e marca notified_at. Idempotente.';

REVOKE ALL ON FUNCTION public.notify_sla_violations() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.notify_sla_violations() TO service_role;

-- ============================================================================
-- 3) Agendador (so quando pg_cron existe — replay local nao o tem)
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'sla-escalation-notify') THEN
      -- 2,7,12,... = 2 minutos depois de cada check_sla_violations (*/5).
      PERFORM cron.schedule('sla-escalation-notify', '2-59/5 * * * *',
                            $cron$SELECT public.notify_sla_violations();$cron$);
    END IF;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SLA-ESC: agendamento do aviso nao aplicado (%) — funcao criada, cron fica para o ambiente.', SQLERRM;
END
$$;
