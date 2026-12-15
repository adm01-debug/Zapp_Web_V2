-- DASH-085 — a lista de relatórios agendados mostra o resultado do último envio.
--
-- Sintoma: `send-scheduled-report` já distinguia sent/partial/failed, mas só
-- respondia ao chamador (cron ou botão "Enviar agora"). A config não guardava
-- nada e a tela mostrava apenas a quantidade de destinatários — quem agenda um
-- relatório não tinha como saber se ele saiu, saiu pela metade ou falhou, nem
-- quando.
--
-- Correção: três colunas de estado na própria config (sem tabela nova e sem
-- histórico linha a linha, que continua no log da edge):
--   * `last_delivery_status` — `sent` | `partial` | `failed` | `forbidden`
--     (config negada por permissão do dono) — o último desfecho REAL.
--   * `last_delivery_at` — quando esse desfecho foi gravado.
--   * `last_delivery_error` — motivo legível, SEM endereço de destinatário
--     (dado pessoal; a contagem fica no log da edge).
--
-- CHECK garante que só esses valores entram; NULL = nunca houve tentativa.
-- Sem GRANT novo e sem policy nova: a config já é owner-only e a edge escreve
-- com service_role.

ALTER TABLE public.scheduled_report_configs
  ADD COLUMN IF NOT EXISTS last_delivery_status text,
  ADD COLUMN IF NOT EXISTS last_delivery_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_delivery_error text;

ALTER TABLE public.scheduled_report_configs
  DROP CONSTRAINT IF EXISTS scheduled_report_configs_last_delivery_status_check;

ALTER TABLE public.scheduled_report_configs
  ADD CONSTRAINT scheduled_report_configs_last_delivery_status_check
  CHECK (
    last_delivery_status IS NULL
    OR last_delivery_status IN ('sent', 'partial', 'failed', 'forbidden')
  );

COMMENT ON COLUMN public.scheduled_report_configs.last_delivery_status IS
  'DASH-085: desfecho do ultimo envio (sent/partial/failed/forbidden). NULL = nunca tentado.';
COMMENT ON COLUMN public.scheduled_report_configs.last_delivery_at IS
  'DASH-085: quando o desfecho acima foi gravado.';
COMMENT ON COLUMN public.scheduled_report_configs.last_delivery_error IS
  'DASH-085: motivo legivel da falha, sem endereco de destinatario.';
