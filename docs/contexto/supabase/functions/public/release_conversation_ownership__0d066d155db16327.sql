CREATE OR REPLACE FUNCTION public.release_conversation_ownership(p_contact_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_conn uuid;
begin
  if v_uid is null then
    raise exception 'release_conversation_ownership: sem usuário autenticado' using errcode = '42501';
  end if;
  if not public.is_contact_visible_to_user(p_contact_id, v_uid) then
    raise exception 'release_conversation_ownership: contato fora do escopo do usuário' using errcode = '42501';
  end if;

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
