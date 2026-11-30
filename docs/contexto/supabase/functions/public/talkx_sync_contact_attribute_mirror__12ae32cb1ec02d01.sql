CREATE OR REPLACE FUNCTION public.talkx_sync_contact_attribute_mirror()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_seller text;
BEGIN
  SELECT p.name INTO v_seller FROM public.profiles p WHERE p.id = NEW.assigned_to;

  INSERT INTO public.talkx_contact_attributes AS t (contact_id, company, city, state, owner_id, seller_name, lead_source)
  VALUES (NEW.id, NEW.company, NEW.city, NEW.state, NEW.assigned_to, v_seller, NEW.lead_origin)
  ON CONFLICT (contact_id) DO UPDATE
    SET company = EXCLUDED.company,
        city = EXCLUDED.city,
        state = EXCLUDED.state,
        owner_id = EXCLUDED.owner_id,
        seller_name = EXCLUDED.seller_name,
        lead_source = EXCLUDED.lead_source,
        updated_at = now()
    WHERE ROW(t.company, t.city, t.state, t.owner_id, t.seller_name, t.lead_source)
      IS DISTINCT FROM ROW(EXCLUDED.company, EXCLUDED.city, EXCLUDED.state,
                           EXCLUDED.owner_id, EXCLUDED.seller_name, EXCLUDED.lead_source);
  RETURN NEW;
END
$function$
