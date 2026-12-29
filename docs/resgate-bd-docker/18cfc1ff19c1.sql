-- Resgatado de volume Docker orfao (esquema 18cfc1ff19c1); NAO e migration.
-- Itens: TABLE:agent_visibility
-- Bancos de origem (exemplos): 2c946111d358/postgres, c97dbd2495b6/postgres, dc71894721d3/postgres (+0)

CREATE FUNCTION public.get_visible_agent_ids(_uid uuid) RETURNS SETOF uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT unnest(COALESCE((SELECT v.visible FROM public.agent_visibility v WHERE v.user_id=_uid),'{}'::uuid[])) $$;
CREATE TABLE public.agent_visibility (
    user_id uuid NOT NULL,
    visible uuid[] DEFAULT '{}'::uuid[] NOT NULL
);
ALTER TABLE ONLY public.agent_visibility
    ADD CONSTRAINT agent_visibility_pkey PRIMARY KEY (user_id);
