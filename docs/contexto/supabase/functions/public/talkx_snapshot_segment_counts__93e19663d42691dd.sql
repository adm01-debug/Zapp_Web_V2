CREATE OR REPLACE FUNCTION public.talkx_snapshot_segment_counts(p_lookback_days integer DEFAULT 1)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_day    date := (now() at time zone 'America/Sao_Paulo')::date;
  v_points integer := 0;
  v_seg    record;
  v_count  bigint;
  v_uid    uuid;
  v_claims text;
begin
  -- Quem mede: um admin/supervisor real, porque talkx_audience_query exige esse papel.
  select ur.user_id
    into v_uid
    from public.user_roles ur
   where ur.role in ('admin', 'supervisor')
   order by ur.user_id
   limit 1;

  if v_uid is null then
    return 0;
  end if;

  v_claims := jsonb_build_object('sub', v_uid::text, 'role', 'authenticated')::text;
  perform set_config('request.jwt.claim.sub', v_uid::text, true);
  perform set_config('request.jwt.claims', v_claims, true);

  for v_seg in
    select s.id, s.rules, s.revision
      from public.talkx_segments s
     where s.archived_at is null
       and coalesce(s.status, 'active') = 'active'
       and s.rules is not null
  loop
    -- Conta do mesmo jeito que a campanha conta. rules ja e um objeto {groups: […]},
    -- que e o formato aceito por talkx_audience_query.
    begin
      select count(*)
        into v_count
        from public.talkx_audience_query(v_seg.rules, null, true) q
       where not q.legacy_or_deleted
         and not q.invalid_phone
         and not q.is_suppressed;
    exception when others then
      -- Regra que a funcao nao consegue resolver (ex.: condicao de campo que ainda nao
      -- existe no banco) nao pode derrubar a serie dos outros segmentos: pula o ponto.
      continue;
    end;

    insert into public.talkx_segment_count_history as h
      (segment_id, counted_on, contact_count, revision)
    values (v_seg.id, v_day, coalesce(v_count, 0)::int, v_seg.revision)
    on conflict (segment_id, counted_on) do update
      set contact_count = excluded.contact_count,
          revision      = excluded.revision,
          captured_at   = now();

    v_points := v_points + 1;
  end loop;

  return v_points;
end;
$function$
