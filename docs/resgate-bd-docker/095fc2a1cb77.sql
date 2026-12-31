-- Resgatado de volume Docker orfao (esquema 095fc2a1cb77); NAO e migration.
-- Itens: FUNCTION:__applier_exec_sql
-- Bancos de origem (exemplos): 63cd666fe7e7/postgres, e6bc0516f319/postgres, 98c788caa98f/postgres, e5c56c5a5b0b/postgres, 1d9b560fc4dc/postgres (+1)

CREATE FUNCTION public.__applier_exec_sql(p_sql text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
BEGIN
  EXECUTE p_sql;
END;
$$;
