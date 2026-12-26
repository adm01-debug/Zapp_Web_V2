-- Resgatado de volume Docker orfao (esquema 7dae6116786d); NAO e migration.
-- Itens: TYPE:contact_status
-- Bancos de origem (exemplos): ee5cca23bce8/postgres (+0)

CREATE TYPE public.contact_status AS ENUM (
    'open',
    'pending',
    'resolved',
    'archived',
    'closed'
);
CREATE TABLE public.contacts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    queue_id uuid,
    assigned_to uuid,
    conversation_status public.contact_status DEFAULT 'open'::public.contact_status,
    deleted_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now()
);
