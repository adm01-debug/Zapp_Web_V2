-- FILA-PER (docs/pendencias/alertas-de-fila-persistidos-filaper.md): a dispensa de alerta de
-- fila vivia so em `useState` na tela (QueuesView.tsx:31) -- voltava ao recarregar e nao deixava
-- historico de quem dispensou, quando e com qual valor medido.
--
-- A tabela guarda a dispensa COM o valor medido no momento (`dismissed_value`). E de proposito:
-- dispensar a chave sem o valor esconderia o alerta para sempre, inclusive quando a fila piora.
-- O front reexibe o alerta quando o valor atual piora em relacao ao dispensado.

CREATE TABLE IF NOT EXISTS public.queue_alert_dismissals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id uuid NOT NULL REFERENCES public.queues(id) ON DELETE CASCADE,
  alert_type text NOT NULL CHECK (alert_type IN ('waiting_contacts', 'wait_time', 'assignment_rate', 'messages_pending')),
  dismissed_value numeric NOT NULL,
  threshold_value numeric NOT NULL,
  severity text NOT NULL CHECK (severity IN ('warning', 'critical')),
  dismissed_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE
    CONSTRAINT queue_alert_dismissals_profile_fk,
  dismissed_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.queue_alert_dismissals IS
  'Historico de dispensas de alerta de fila (FILA-PER). Guarda o valor medido na dispensa para o alerta voltar quando a fila piorar.';

CREATE INDEX IF NOT EXISTS queue_alert_dismissals_queue_tipo_idx
  ON public.queue_alert_dismissals (queue_id, alert_type, dismissed_at DESC);

ALTER TABLE public.queue_alert_dismissals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.queue_alert_dismissals FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.queue_alert_dismissals FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON TABLE public.queue_alert_dismissals TO authenticated;

-- Quem enxerga a fila enxerga o historico: membro ativo da fila ou admin/supervisor.
DROP POLICY IF EXISTS "queue_alert_dismissals_select_visivel" ON public.queue_alert_dismissals;
CREATE POLICY "queue_alert_dismissals_select_visivel"
ON public.queue_alert_dismissals
FOR SELECT
TO authenticated
USING (
  public.is_admin_or_supervisor((SELECT auth.uid()))
  OR EXISTS (
    SELECT 1 FROM public.queue_members qm
    WHERE qm.queue_id = queue_alert_dismissals.queue_id
      AND qm.profile_id = public.current_profile_id()
      AND qm.is_active IS TRUE
  )
);

-- So o proprio perfil registra a dispensa, e so em fila que ele enxerga.
DROP POLICY IF EXISTS "queue_alert_dismissals_insert_proprio" ON public.queue_alert_dismissals;
CREATE POLICY "queue_alert_dismissals_insert_proprio"
ON public.queue_alert_dismissals
FOR INSERT
TO authenticated
WITH CHECK (
  dismissed_profile_id = public.current_profile_id()
  AND (
    public.is_admin_or_supervisor((SELECT auth.uid()))
    OR EXISTS (
      SELECT 1 FROM public.queue_members qm
      WHERE qm.queue_id = queue_alert_dismissals.queue_id
        AND qm.profile_id = public.current_profile_id()
        AND qm.is_active IS TRUE
    )
  )
);

-- Desfazer a dispensa (botao "Reexibir") apaga apenas a linha do proprio autor.
DROP POLICY IF EXISTS "queue_alert_dismissals_delete_proprio" ON public.queue_alert_dismissals;
CREATE POLICY "queue_alert_dismissals_delete_proprio"
ON public.queue_alert_dismissals
FOR DELETE
TO authenticated
USING (
  dismissed_profile_id = public.current_profile_id()
  OR public.is_admin_or_supervisor((SELECT auth.uid()))
);

COMMENT ON POLICY "queue_alert_dismissals_insert_proprio" ON public.queue_alert_dismissals IS
  'Authenticated registra dispensa somente com o proprio perfil e somente em fila de que participa (ou admin/supervisor).';