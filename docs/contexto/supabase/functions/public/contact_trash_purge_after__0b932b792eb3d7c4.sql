CREATE OR REPLACE FUNCTION public.contact_trash_purge_after(p_deleted_at timestamp with time zone)
 RETURNS timestamp with time zone
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- Expurgo desligado: não existe prazo. A função continua existindo porque
  -- `contacts_trash` e telas antigas ainda a citam.
  SELECT NULL::timestamptz;
$function$
