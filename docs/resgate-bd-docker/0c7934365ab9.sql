-- Resgatado de volume Docker orfao (esquema 0c7934365ab9); NAO e migration.
-- Itens: FUNCTION:reject_event, TRIGGER:reject_event
-- Bancos de origem (exemplos): 7f113c507ce9/postgres, 4387269f7c16/postgres, fc1b66e2aeec/postgres, 89685754be27/postgres (+0)

CREATE FUNCTION public.reject_event() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.metadata->>'close_reason'='spam' THEN RAISE EXCEPTION 'forced event failure'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER reject_event BEFORE INSERT ON public.conversation_events FOR EACH ROW EXECUTE FUNCTION public.reject_event();
