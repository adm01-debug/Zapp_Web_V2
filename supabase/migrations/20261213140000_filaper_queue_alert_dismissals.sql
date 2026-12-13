-- FILA-PER — alerta de fila dispensado deixa de ser estado de tela.
--
-- A tabela já existia em produção (criada por outro agente) mas não tinha
-- consumidor no front nem migration no repositório: qualquer ambiente novo
-- nasceria sem ela. Esta migration reproduz o schema real e idempotente, e o
-- hook `useQueueAlertDismissals` passa a usá-la.
--
-- Regra: cada dispensa é um REGISTRO com a métrica medida no momento (`kind =
-- 'dismiss'`), e o alerta volta por um registro `kind = 'restore'`. O que vale
-- é o registro mais recente de (queue_id, alert_type) do usuário — o histórico
-- fica na tabela, não se apaga linha.

CREATE TABLE IF NOT EXISTS public.queue_alert_dismissals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id uuid NOT NULL REFERENCES public.queues(id) ON DELETE CASCADE,
  alert_type text NOT NULL,
  kind text NOT NULL DEFAULT 'dismiss',
  severity text NOT NULL DEFAULT 'warning',
  metric_value numeric,
  threshold_value numeric,
  profile_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT queue_alert_dismissals_alert_type_check
    CHECK (alert_type = ANY (ARRAY['waiting_contacts'::text, 'wait_time'::text, 'messages_pending'::text, 'assignment_rate'::text])),
  CONSTRAINT queue_alert_dismissals_kind_check
    CHECK (kind = ANY (ARRAY['dismiss'::text, 'restore'::text])),
  CONSTRAINT queue_alert_dismissals_severity_check
    CHECK (severity = ANY (ARRAY['warning'::text, 'critical'::text]))
);

CREATE INDEX IF NOT EXISTS queue_alert_dismissals_latest_idx
  ON public.queue_alert_dismissals (queue_id, alert_type, profile_id, created_at DESC);

ALTER TABLE public.queue_alert_dismissals ENABLE ROW LEVEL SECURITY;

-- Ler só o próprio histórico: a dispensa é por atendente, não da equipe.
DROP POLICY IF EXISTS queue_alert_dismissals_own_read ON public.queue_alert_dismissals;
CREATE POLICY queue_alert_dismissals_own_read ON public.queue_alert_dismissals
  FOR SELECT TO authenticated
  USING (profile_id = (SELECT auth.uid()));

-- Dispensar exige ser da fila (membro ativo) ou admin/supervisor.
DROP POLICY IF EXISTS queue_alert_dismissals_own_insert ON public.queue_alert_dismissals;
CREATE POLICY queue_alert_dismissals_own_insert ON public.queue_alert_dismissals
  FOR INSERT TO authenticated
  WITH CHECK (
    profile_id = (SELECT auth.uid())
    AND (
      public.is_admin_or_supervisor((SELECT auth.uid()))
      OR EXISTS (
        SELECT 1 FROM public.queue_members m
         WHERE m.queue_id = queue_alert_dismissals.queue_id
           AND m.profile_id = (SELECT auth.uid())
           AND m.is_active
      )
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.queue_alert_dismissals TO authenticated;
GRANT SELECT ON public.queue_alert_dismissals TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zapp_agente_leitura') THEN
    GRANT SELECT ON public.queue_alert_dismissals TO zapp_agente_leitura;
  END IF;
END;
$$;

COMMENT ON TABLE public.queue_alert_dismissals IS
  'FILA-PER: historico de dispensa/restauracao dos alertas de meta de fila, por atendente. Vale o registro mais recente de (queue_id, alert_type).';
