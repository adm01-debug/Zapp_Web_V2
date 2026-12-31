-- Resgatado de volume Docker orfao (esquema d7515443b5af); NAO e migration.
-- Itens: FUNCTION:pg_temp_falha_9b
-- Bancos de origem (exemplos): 7abcb2dae73a/postgres, 63393d43b7e7/postgres (+0)

CREATE FUNCTION public.pg_temp_falha_9b() RETURNS trigger
    LANGUAGE plpgsql
    AS $$ BEGIN
  IF NEW.id = '90000000-0000-4000-8000-00000000009b' THEN RAISE EXCEPTION 'falha simulada'; END IF; RETURN NEW; END $$;
CREATE TRIGGER trg_teste_falha_9b BEFORE UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.pg_temp_falha_9b();
