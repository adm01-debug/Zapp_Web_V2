CREATE OR REPLACE FUNCTION public.perfil_mantem_campos_protegidos(p_role text, p_access_level text, p_permissions jsonb, p_is_active boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
     WHERE p.user_id = auth.uid()
       AND p.role IS NOT DISTINCT FROM p_role
       AND p.access_level IS NOT DISTINCT FROM p_access_level
       AND p.permissions IS NOT DISTINCT FROM p_permissions
       AND p.is_active IS NOT DISTINCT FROM p_is_active
  );
$function$
