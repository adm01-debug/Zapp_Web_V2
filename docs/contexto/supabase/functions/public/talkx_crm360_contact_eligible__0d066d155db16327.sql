CREATE OR REPLACE FUNCTION public.talkx_crm360_contact_eligible(p_contact_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.crm_contact_links AS link
      JOIN public.contacts AS c ON c.id = link.zapp_contact_id
     WHERE link.zapp_contact_id = p_contact_id
       AND c.deleted_at IS NULL
       AND c.is_lid_legacy = false
       AND c.phone ~ '^[0-9]{10,15}$'
  );
$function$
