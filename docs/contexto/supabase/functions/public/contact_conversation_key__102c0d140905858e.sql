CREATE OR REPLACE FUNCTION public.contact_conversation_key(p_contact_id uuid, p_depois_de timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT COALESCE((
    SELECT x.id::text
      FROM public.conversation_closures x
     WHERE x.contact_id = p_contact_id
       AND x.created_at > COALESCE(p_depois_de, '-infinity'::timestamptz)
     ORDER BY x.created_at DESC, x.id DESC
    OFFSET (SELECT CASE WHEN c.conversation_status IN ('resolved', 'archived') THEN 1 ELSE 0 END
              FROM public.contacts c WHERE c.id = p_contact_id)
     LIMIT 1
  ), 'inicio');
$function$
