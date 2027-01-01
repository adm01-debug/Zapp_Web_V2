-- Desfaz a 20261231235900_rascunho_deep_link. Dado não se apaga: com qualquer
-- rascunho guardado, RECUSA sem exceção (o rascunho tem texto escrito por uma
-- pessoa para outra; desfazer não pode destruí-lo em silêncio).
BEGIN;
SET LOCAL lock_timeout = '3s';
LOCK TABLE public.rascunhos_deep_link IN ACCESS EXCLUSIVE MODE;
DO $$
DECLARE
  linhas bigint;
BEGIN
  SELECT count(*) INTO linhas FROM public.rascunhos_deep_link;
  IF linhas > 0 THEN
    RAISE EXCEPTION 'há % rascunho(s) guardado(s): desfazer recusado, rascunho não se apaga', linhas;
  END IF;
END
$$;
DROP FUNCTION public.abrir_rascunho_deep_link(uuid, text);
DROP FUNCTION public.criar_rascunho_deep_link(uuid, text, text, text, text);
DROP TABLE public.rascunhos_deep_link;
COMMIT;
