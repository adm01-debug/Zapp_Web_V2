CREATE OR REPLACE FUNCTION public.talkx_segment_count_history(p_segment_id uuid, p_days integer DEFAULT 90)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid    uuid := auth.uid();
  v_days   integer := least(greatest(coalesce(p_days, 90), 2), 365);
  v_points jsonb := '[]'::jsonb;
  v_first  integer;
  v_last   integer;
begin
  if v_uid is null or coalesce(public.is_admin_or_supervisor(v_uid), false) is not true then
    raise exception 'talkx_segment_role_required' using errcode = '42501';
  end if;

  if p_segment_id is null then
    raise exception 'invalid_talkx_segment_id' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('counted_on', d.counted_on, 'contact_count', d.contact_count, 'revision', d.revision) order by d.counted_on), '[]'::jsonb)
    into v_points
    from (
      select h.counted_on, h.contact_count, h.revision
        from public.talkx_segment_count_history h
       where h.segment_id = p_segment_id
         and h.counted_on >= ((now() at time zone 'America/Sao_Paulo')::date - (v_days - 1))
       order by h.counted_on
    ) d;

  if jsonb_array_length(v_points) > 0 then
    v_first := (v_points -> 0 ->> 'contact_count')::int;
    v_last  := (v_points -> -1 ->> 'contact_count')::int;
  end if;

  return jsonb_build_object(
    'segment_id', p_segment_id,
    'window_days', v_days,
    'points', v_points,
    'first', v_first,
    'last', v_last,
    'delta', case when v_first is null then null else v_last - v_first end
  );
end;
$function$
