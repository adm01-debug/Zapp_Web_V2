-- Desfaz a 20261231120000: tira só as duas funções de leitura. As conversas continuam guardadas.
BEGIN;
DROP FUNCTION public.historico_sem_contato(), public.historico_da_conversa_sem_contato(uuid, timestamptz, integer, uuid, integer);
COMMIT;
