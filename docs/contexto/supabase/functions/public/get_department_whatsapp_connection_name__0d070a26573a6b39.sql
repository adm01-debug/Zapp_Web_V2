CREATE OR REPLACE FUNCTION public.get_department_whatsapp_connection_name(p_instance_id text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  IF p_instance_id IS NULL OR p_instance_id = '' THEN
    RETURN NULL;
  END IF;

  RETURN (SELECT wc.name FROM public.whatsapp_connections wc
           WHERE wc.instance_id = p_instance_id
           LIMIT 1);
END;
$function$
