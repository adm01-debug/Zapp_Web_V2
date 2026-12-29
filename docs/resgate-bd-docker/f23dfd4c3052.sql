-- Resgatado de volume Docker orfao (esquema f23dfd4c3052); NAO e migration.
-- Itens: FUNCTION:yday_noon
-- Bancos de origem (exemplos): 1338b128142c/postgres, fe10abbcaacb/postgres, b054169c8d53/postgres, c052520c8434/postgres, 655a49981537/postgres (+4)

CREATE FUNCTION public.yday_noon() RETURNS timestamp with time zone
    LANGUAGE sql STABLE
    AS $$
  SELECT (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') - interval '12 hours')
         AT TIME ZONE 'America/Sao_Paulo'
$$;
