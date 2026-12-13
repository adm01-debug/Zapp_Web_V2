CREATE OR REPLACE FUNCTION public.contact_trash_purge_after(p_deleted_at timestamp with time zone)
 RETURNS timestamp with time zone
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT p_deleted_at + interval '30 days';
$function$
