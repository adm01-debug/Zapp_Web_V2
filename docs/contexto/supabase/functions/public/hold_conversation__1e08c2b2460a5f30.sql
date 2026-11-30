CREATE OR REPLACE FUNCTION public.hold_conversation(p_contact_id uuid, p_minutes integer DEFAULT 30)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_profile uuid;
  v_conn uuid;
  v_until timestamptz;
begin
  if v_uid is null then
    raise exception 'hold_conversation: sem usuário autenticado' using errcode = '42501';
  end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 720 then
    raise exception 'hold_conversation: p_minutes fora de 1..720' using errcode = '22023';
  end if;
  if not public.is_contact_visible_to_user(p_contact_id, v_uid) then
    raise exception 'hold_conversation: contato fora do escopo do usuário' using errcode = '42501';
  end if;

  v_profile := public.get_profile_id_for_user(v_uid);
  if v_profile is null then
    raise exception 'hold_conversation: perfil não encontrado' using errcode = '42501';
  end if;

  select whatsapp_connection_id into v_conn from public.contacts where id = p_contact_id;
  if v_conn is null then
    return null;
  end if;

  v_until := now() + make_interval(mins => p_minutes);

  insert into public.conversation_ownership
    (contact_id, whatsapp_connection_id, owner_kind, owner_user_id, held_until, updated_at)
  values (p_contact_id, v_conn, 'agent', v_profile, v_until, now())
  on conflict (contact_id, whatsapp_connection_id) do update
    set owner_kind = 'agent',
        owner_user_id = excluded.owner_user_id,
        held_until = excluded.held_until,
        updated_at = now();

  return v_until;
end;
$function$
