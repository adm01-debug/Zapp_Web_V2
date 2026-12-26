-- Resgatado de volume Docker orfao (esquema 9392ef9cd4f0); NAO e migration.
-- Itens: TRIGGER:trg_enforce_campaign_mutability
-- Bancos de origem (exemplos): be0c09ae2cc8/postgres, 8750dc17954a/postgres, 6eb7666cc452/postgres (+0)

CREATE TRIGGER trg_enforce_campaign_mutability BEFORE UPDATE ON public.talkx_campaigns FOR EACH ROW EXECUTE FUNCTION public.enforce_talkx_campaign_mutability();
