CREATE OR REPLACE FUNCTION public.scheduled_report_configs_set_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  SELECT p.user_id INTO NEW.owner_user_id
  FROM public.profiles p
  WHERE p.id = NEW.created_by
  LIMIT 1;
  RETURN NEW;
END;
$function$
