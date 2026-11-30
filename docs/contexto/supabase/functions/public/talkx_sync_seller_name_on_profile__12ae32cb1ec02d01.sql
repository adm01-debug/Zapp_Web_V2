CREATE OR REPLACE FUNCTION public.talkx_sync_seller_name_on_profile()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.name IS DISTINCT FROM OLD.name THEN
    UPDATE public.talkx_contact_attributes
       SET seller_name = NEW.name, updated_at = now()
     WHERE owner_id = NEW.id
       AND seller_name IS DISTINCT FROM NEW.name;
  END IF;
  RETURN NEW;
END
$function$
