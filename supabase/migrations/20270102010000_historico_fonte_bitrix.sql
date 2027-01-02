-- Histórico de WhatsApp guardado no Bitrix24 (canal aberto: ChatApp, WhatsApp, whatcrm e Evolution, set/2021 a mar/2026).
-- Só amplia a lista de fontes aceitas nas cargas e nos complementos. Nenhuma linha muda; os dados entram depois, por carga própria.

SET lock_timeout = '3s';

ALTER TABLE public.historico_cargas DROP CONSTRAINT historico_cargas_origem_check;
ALTER TABLE public.historico_cargas ADD CONSTRAINT historico_cargas_origem_check
  CHECK (origem IN ('whaticket', 'poli', 'zappweb', 'evolution', 'bitrix'));

ALTER TABLE public.historico_complementos DROP CONSTRAINT historico_complementos_fonte_check;
ALTER TABLE public.historico_complementos ADD CONSTRAINT historico_complementos_fonte_check
  CHECK (fonte IN ('whaticket', 'poli', 'zappweb', 'evolution', 'bitrix'));
