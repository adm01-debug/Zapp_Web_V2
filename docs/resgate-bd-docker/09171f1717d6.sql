-- Resgatado de volume Docker orfao (esquema 09171f1717d6); NAO e migration.
-- Itens: TABLE:talkx_admin_users
-- Bancos de origem (exemplos): 79d1eb711661/postgres, 06ce1884a500/postgres (+0)

CREATE FUNCTION public.is_admin_or_supervisor(_uid uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (SELECT 1 FROM public.talkx_admin_users WHERE user_id = _uid) $$;
CREATE TABLE public.talkx_admin_users (
    user_id uuid NOT NULL
);
ALTER TABLE ONLY public.talkx_admin_users
    ADD CONSTRAINT talkx_admin_users_pkey PRIMARY KEY (user_id);
