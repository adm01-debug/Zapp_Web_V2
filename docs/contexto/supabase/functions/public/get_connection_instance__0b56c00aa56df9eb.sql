CREATE OR REPLACE FUNCTION public.get_connection_instance(_connection_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT instance_id FROM public.whatsapp_connections
  WHERE id = _connection_id
    AND (
      created_by = public.get_profile_id_for_user(auth.uid())
      OR public.is_admin_or_supervisor(auth.uid())
    );
$function$
