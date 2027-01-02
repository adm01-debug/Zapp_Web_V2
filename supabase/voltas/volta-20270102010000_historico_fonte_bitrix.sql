-- Desfaz a 20270102010000. Recusa se já houver carga ou complemento do Bitrix24: nesse caso a lista precisa continuar.
BEGIN;
SET LOCAL lock_timeout = '3s';
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.historico_cargas WHERE origem = 'bitrix')
    OR EXISTS (SELECT 1 FROM public.historico_complementos WHERE fonte = 'bitrix') THEN
    RAISE EXCEPTION 'há histórico do Bitrix24; a lista de fontes não pode ser desfeita por aqui';
  END IF;
END $$;
ALTER TABLE public.historico_cargas DROP CONSTRAINT historico_cargas_origem_check;
ALTER TABLE public.historico_cargas ADD CONSTRAINT historico_cargas_origem_check
  CHECK (origem IN ('whaticket', 'poli', 'zappweb', 'evolution'));
ALTER TABLE public.historico_complementos DROP CONSTRAINT historico_complementos_fonte_check;
ALTER TABLE public.historico_complementos ADD CONSTRAINT historico_complementos_fonte_check
  CHECK (fonte IN ('whaticket', 'poli', 'zappweb', 'evolution'));
COMMIT;
