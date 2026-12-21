-- Resgatado de volume Docker orfao (esquema 77ab2feb0999); NAO e migration.
-- Itens: FUNCTION:_med_claim, FUNCTION:_med_leitura
-- Bancos de origem (exemplos): ffdd8634d49b/postgres, 7dfe6c0055cb/postgres, fe18336f5da9/postgres (+0)

CREATE FUNCTION public._med_claim(p_contact uuid) RETURNS double precision
    LANGUAGE plpgsql
    AS $$
DECLARE t0 timestamptz; n bigint;
BEGIN
  t0 := clock_timestamp();
  SELECT count(*) INTO n FROM public.talk_me_claim(p_contact);
  RETURN round(extract(epoch FROM (clock_timestamp() - t0)) * 1000, 3);
END $$;
CREATE FUNCTION public._med_leitura(p_queue uuid) RETURNS double precision
    LANGUAGE plpgsql
    AS $$
DECLARE t0 timestamptz; n bigint;
BEGIN
  t0 := clock_timestamp();
  SELECT count(*) INTO n FROM public.talk_me_list_waiting(p_queue, NULL, 50, NULL, NULL);
  RETURN round(extract(epoch FROM (clock_timestamp() - t0)) * 1000, 3);
END $$;
