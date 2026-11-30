CREATE OR REPLACE FUNCTION public.conversation_owner(p_contact_id uuid, p_connection_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT o.owner_kind
    FROM public.conversation_ownership o
   WHERE o.contact_id = p_contact_id
     AND o.whatsapp_connection_id = p_connection_id
     AND o.held_until > now()
$function$
