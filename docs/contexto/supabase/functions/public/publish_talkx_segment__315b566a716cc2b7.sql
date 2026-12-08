CREATE OR REPLACE FUNCTION public.publish_talkx_segment(p_segment_id uuid, p_expected_revision integer, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_profile_id uuid;
  v_is_admin   boolean;
  v_row        public.talkx_segments%rowtype;
  v_rules      jsonb;
  v_revision   integer;
  v_estimated  integer;
  v_version_id uuid;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  select p.id into v_profile_id from public.profiles p where p.user_id = auth.uid() limit 1;
  if v_profile_id is null then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;
  v_is_admin := public.is_admin_or_supervisor(auth.uid());

  select * into v_row from public.talkx_segments where id = p_segment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'segment_not_found');
  end if;

  if v_row.created_by is distinct from v_profile_id and not coalesce(v_is_admin, false) then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;

  if p_expected_revision is not null and p_expected_revision <> v_row.revision then
    return jsonb_build_object('ok', false, 'error', 'stale_segment', 'revision', v_row.revision);
  end if;

  v_rules := v_row.draft_rules;
  if v_rules is null then
    return jsonb_build_object('ok', false, 'error', 'no_draft_to_publish');
  end if;

  begin
    perform public.talkx_compile_segment_rules(v_rules);
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'invalid_rules', 'detail', sqlerrm);
  end;

  -- Contagem do publico com o motor que a campanha usa (X100), respeitando supressao.
  select count(*)::integer into v_estimated
    from public.talkx_audience_query(v_rules, null, true);

  v_revision := v_row.revision + 1;

  update public.talkx_segments s
     set rules          = v_rules,
         draft_rules    = null,
         draft_saved_at = null,
         revision       = v_revision,
         status         = 'active',
         archived_at    = null,
         published_at   = now(),
         published_by   = v_profile_id,
         estimated_count = v_estimated
   where s.id = p_segment_id
  returning * into v_row;

  insert into public.talkx_segment_versions (
    segment_id, version_no, rules, estimated_count, note, created_by
  ) values (
    p_segment_id, v_revision, v_rules, v_estimated, nullif(btrim(coalesce(p_note, '')), ''), v_profile_id
  )
  returning id into v_version_id;

  return jsonb_build_object(
    'ok', true, 'id', v_row.id, 'revision', v_revision,
    'estimated_count', v_estimated, 'version_id', v_version_id,
    'published_at', v_row.published_at
  );
end;
$function$
