-- Resgatado de volume Docker orfao (esquema 4c8af10c06bf); NAO e migration.
-- Itens: TABLE:sla_settings
-- Bancos de origem (exemplos): 100e4853c25c/postgres (+0)

CREATE TABLE public.sla_settings (
    id integer DEFAULT 1 NOT NULL,
    first_response_minutes integer DEFAULT 15,
    resolution_minutes integer DEFAULT 60
);
ALTER TABLE ONLY public.sla_settings
    ADD CONSTRAINT sla_settings_pkey PRIMARY KEY (id);
