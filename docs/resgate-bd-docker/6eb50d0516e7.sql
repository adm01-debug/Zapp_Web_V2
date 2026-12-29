-- Resgatado de volume Docker orfao (esquema 6eb50d0516e7); NAO e migration.
-- Itens: TRIGGER:trg_deals_sync_closed_at, FUNCTION:sync_deal_closed_at
-- Bancos de origem (exemplos): 42611cfa267f/postgres (+0)

CREATE FUNCTION public.sync_deal_closed_at() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_type text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.stage_id IS NOT DISTINCT FROM OLD.stage_id THEN
    RETURN NEW;
  END IF;
  SELECT type INTO v_type
    FROM public.deal_stages
   WHERE id = NEW.stage_id;
  IF v_type IN ('won', 'lost') THEN
    IF NEW.closed_at IS NULL THEN
      NEW.closed_at := now();
    END IF;
  ELSIF v_type = 'open' THEN
    NEW.closed_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION public.sync_deal_closed_at() IS 'Mantem deals.closed_at coerente com deal_stages.type (ganho/perda preenche, aberto limpa).';
CREATE TRIGGER trg_deals_sync_closed_at BEFORE INSERT OR UPDATE OF stage_id ON public.deals FOR EACH ROW EXECUTE FUNCTION public.sync_deal_closed_at();
