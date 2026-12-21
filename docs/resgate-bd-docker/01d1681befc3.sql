-- Resgatado de volume Docker orfao (esquema 01d1681befc3); NAO e migration.
-- Itens: TABLE:eventos_capturados
-- Bancos de origem (exemplos): be35babbbdb5/postgres, ffeeb4f9be69/postgres (+0)

CREATE FUNCTION public.eventos_publicar(p_tipo text, p_origem text, p_dados jsonb, p_ids jsonb, p_chave text, p_versao integer) RETURNS void
    LANGUAGE plpgsql
    AS $$
begin
  insert into public.eventos_capturados values (p_tipo, p_ids);
end $$;
CREATE TABLE public.eventos_capturados (
    tipo text,
    ids jsonb
);
