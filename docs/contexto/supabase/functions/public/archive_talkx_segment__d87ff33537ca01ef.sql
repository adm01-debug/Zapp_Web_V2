CREATE OR REPLACE FUNCTION public.archive_talkx_segment(p_segment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_profile_id uuid;
  v_is_admin   boolean;
  v_row        public.talkx_segments%rowtype;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  select p.id into v_profile_id from public.profiles p where p.user_id = auth.uid() limit 1;
  v_is_admin := public.is_admin_or_supervisor(auth.uid());

  select * into v_row from public.talkx_segments where id = p_segment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'segment_not_found');
  end if;

  if v_row.created_by is distinct from v_profile_id and not coalesce(v_is_admin, false) then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;

  begin
    update public.talkx_segments
       set archived_at = now(), status = 'inactive'
     where id = p_segment_id;
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'segment_in_use', 'detail', sqlerrm);
  end;

  return jsonb_build_object('ok', true, 'archived', true);
end;
$function$
