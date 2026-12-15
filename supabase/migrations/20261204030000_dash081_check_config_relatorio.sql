-- DASH-081 — CHECK no banco para a configuração de relatório agendado.
--
-- O form passou a validar tipo/frequência, mas a tabela aceitava qualquer
-- texto: linha gravada por script, RPC ou versão antiga do front com
-- `frequency = 'hourly'` nunca casa com o cron (`frequency IN ('daily',
-- 'weekly', 'biweekly', 'monthly')`) e a config fica muda para sempre, sem
-- erro nenhum. O relatório com `report_type` fora do mapa da edge também não
-- gera nada. O CHECK fecha as duas portas.
--
-- Idempotente: NOT VALID + VALIDATE, e só depois de conferir que nenhuma linha
-- existente viola a regra (se violar, a migration falha e nada é alterado).

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.scheduled_report_configs'::regclass
      AND conname = 'scheduled_report_configs_frequency_check'
  ) THEN
    ALTER TABLE public.scheduled_report_configs
      ADD CONSTRAINT scheduled_report_configs_frequency_check
      CHECK (frequency IN ('daily', 'weekly', 'biweekly', 'monthly', 'custom'))
      NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.scheduled_report_configs'::regclass
      AND conname = 'scheduled_report_configs_report_type_check'
  ) THEN
    ALTER TABLE public.scheduled_report_configs
      ADD CONSTRAINT scheduled_report_configs_report_type_check
      CHECK (report_type IN ('performance', 'satisfaction', 'sla', 'conversations', 'agents', 'full', 'dashboard'))
      NOT VALID;
  END IF;
END;
$$;

-- `dashboard` continua aceito: é o default antigo da coluna e o mapa da edge já
-- o trata como resumo executivo.
ALTER TABLE public.scheduled_report_configs
  VALIDATE CONSTRAINT scheduled_report_configs_frequency_check;
ALTER TABLE public.scheduled_report_configs
  VALIDATE CONSTRAINT scheduled_report_configs_report_type_check;

COMMENT ON CONSTRAINT scheduled_report_configs_frequency_check ON public.scheduled_report_configs IS
  'DASH-081: frequência desconhecida deixava a config muda (o cron só olha daily/weekly/biweekly/monthly).';
COMMENT ON CONSTRAINT scheduled_report_configs_report_type_check ON public.scheduled_report_configs IS
  'DASH-081: tipo fora do mapa da edge nunca gera relatório.';
