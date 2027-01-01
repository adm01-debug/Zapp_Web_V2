-- volta-20270101190000_E332_retorno_envio_externo.sql
-- Desfazer da 20270101190000 (E332). NAO apaga linha de envio: o que esta em
-- `external_message_log` continua la, com `status` como sempre foi. Sai o estado
-- observado (`delivery_status` e os carimbos), a trilha, o mapa de consumidores,
-- as RPCs e o gatilho do aviso.

DROP TRIGGER IF EXISTS external_message_events_notificar_trg ON public.external_message_events;
DROP FUNCTION IF EXISTS public.external_message_events_notificar();
DROP FUNCTION IF EXISTS public.external_message_marcar_falhas_pendentes(int);
DROP FUNCTION IF EXISTS public.external_message_status(text, text, text);
DROP FUNCTION IF EXISTS public.external_message_record_receipt(text, uuid, text);

DROP TABLE IF EXISTS public.external_message_events;
DROP TABLE IF EXISTS public.external_message_consumidores;

DROP INDEX IF EXISTS public.external_message_log_provider_idx;
DROP INDEX IF EXISTS public.external_message_log_project_status_idx;

ALTER TABLE public.external_message_log
  DROP CONSTRAINT IF EXISTS external_message_log_delivery_status_check;
ALTER TABLE public.external_message_log
  DROP COLUMN IF EXISTS delivery_status,
  DROP COLUMN IF EXISTS delivered_at,
  DROP COLUMN IF EXISTS read_at,
  DROP COLUMN IF EXISTS failed_at,
  DROP COLUMN IF EXISTS updated_at;