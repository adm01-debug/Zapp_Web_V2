CREATE OR REPLACE FUNCTION public.hold_conversation_from_device(p_contact_id uuid, p_connection_id uuid, p_owner_user_id uuid DEFAULT NULL::uuid, p_minutes integer DEFAULT 30)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_until timestamptz;
begin
  if p_contact_id is null or p_connection_id is null then
    raise exception 'hold_conversation_from_device: contato e conexao obrigatorios' using errcode = '22023';
  end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 720 then
    raise exception 'hold_conversation_from_device: p_minutes fora de 1..720' using errcode = '22023';
  end if;

  v_until := now() + make_interval(mins => p_minutes);

  insert into public.conversation_ownership
    (contact_id, whatsapp_connection_id, owner_kind, owner_user_id, held_until, updated_at)
  values (p_contact_id, p_connection_id, 'agent', p_owner_user_id, v_until, now())
  on conflict (contact_id, whatsapp_connection_id) do update
    set owner_kind = 'agent',
        -- Dono desconhecido no evento não apaga o dono que já estava gravado.
        owner_user_id = coalesce(excluded.owner_user_id, public.conversation_ownership.owner_user_id),
        -- Nunca encurta uma posse de atendente já mais longa.
        held_until = greatest(public.conversation_ownership.held_until, excluded.held_until),
        updated_at = now();

  return v_until;
end;
$function$
