CREATE OR REPLACE FUNCTION public.release_conversation_ownership(p_contact_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_conn uuid;
begin
  select whatsapp_connection_id into v_conn from public.contacts where id = p_contact_id;
  if v_conn is null then
    return false;
  end if;

  update public.conversation_ownership
     set held_until = now(), updated_at = now()
   where contact_id = p_contact_id
     and whatsapp_connection_id = v_conn;

  return found;
end;
$function$
