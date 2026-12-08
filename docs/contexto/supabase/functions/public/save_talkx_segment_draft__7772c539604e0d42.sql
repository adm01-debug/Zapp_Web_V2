CREATE OR REPLACE FUNCTION public.save_talkx_segment_draft(p_segment_id uuid, p_expected_revision integer, p_payload jsonb)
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
  v_name       text;
  v_description text;
  v_details    text;
  v_icon       text;
  v_color      text;
  v_tags       text[];
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'invalid_payload');
  end if;

  v_rules := p_payload -> 'rules';
  if v_rules is null or jsonb_typeof(v_rules) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'invalid_rules_payload');
  end if;

  -- O compilador e a autoridade sobre o que e uma regra valida (campo, operador,
  -- valor). Sem este passo o rascunho guardaria lixo que so explodiria na publicacao.
  begin
    perform public.talkx_compile_segment_rules(v_rules);
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'invalid_rules', 'detail', sqlerrm);
  end;

  if p_payload ? 'tags' then
    if jsonb_typeof(p_payload -> 'tags') <> 'array' then
      return jsonb_build_object('ok', false, 'error', 'invalid_tags');
    end if;
    select coalesce(array_agg(t), '{}'::text[])
      into v_tags
      from jsonb_array_elements_text(p_payload -> 'tags') as t;
  end if;

  select p.id into v_profile_id from public.profiles p where p.user_id = auth.uid() limit 1;
  if v_profile_id is null then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;
  v_is_admin := public.is_admin_or_supervisor(auth.uid());

  -- Segmento novo -----------------------------------------------------------------
  if p_segment_id is null then
    v_name := nullif(btrim(coalesce(p_payload ->> 'name', '')), '');
    if v_name is null then
      return jsonb_build_object('ok', false, 'error', 'invalid_name');
    end if;

    insert into public.talkx_segments (
      name, description, details, icon, color, tags,
      status, rules, draft_rules, draft_saved_at, revision, estimated_count, created_by
    ) values (
      v_name,
      nullif(btrim(coalesce(p_payload ->> 'description', '')), ''),
      nullif(btrim(coalesce(p_payload ->> 'details', '')), ''),
      nullif(btrim(coalesce(p_payload ->> 'icon', '')), ''),
      nullif(btrim(coalesce(p_payload ->> 'color', '')), ''),
      coalesce(v_tags, '{}'::text[]),
      'draft',
      '{"groups":[]}'::jsonb,
      v_rules,
      now(),
      0,
      0,
      v_profile_id
    )
    returning * into v_row;

    return jsonb_build_object(
      'ok', true, 'id', v_row.id, 'revision', v_row.revision,
      'draft_saved_at', v_row.draft_saved_at, 'status', v_row.status
    );
  end if;

  -- Segmento existente ------------------------------------------------------------
  select * into v_row from public.talkx_segments where id = p_segment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'segment_not_found');
  end if;

  if v_row.created_by is distinct from v_profile_id and not coalesce(v_is_admin, false) then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;

  if p_expected_revision is not null and p_expected_revision <> v_row.revision then
    return jsonb_build_object(
      'ok', false, 'error', 'stale_segment',
      'revision', v_row.revision
    );
  end if;

  if p_payload ? 'name' then
    v_name := nullif(btrim(coalesce(p_payload ->> 'name', '')), '');
    if v_name is null then
      return jsonb_build_object('ok', false, 'error', 'invalid_name');
    end if;
  end if;

  update public.talkx_segments s
     set draft_rules    = v_rules,
         draft_saved_at = now(),
         -- Metadados do cartao vao ao vivo: sao rotulo e cor, nao mudam publico.
         name           = coalesce(v_name, s.name),
         description    = case when p_payload ? 'description'
                               then nullif(btrim(coalesce(p_payload ->> 'description', '')), '')
                               else s.description end,
         details        = case when p_payload ? 'details'
                               then nullif(btrim(coalesce(p_payload ->> 'details', '')), '')
                               else s.details end,
         icon           = case when p_payload ? 'icon'
                               then nullif(btrim(coalesce(p_payload ->> 'icon', '')), '')
                               else s.icon end,
         color          = case when p_payload ? 'color'
                               then nullif(btrim(coalesce(p_payload ->> 'color', '')), '')
                               else s.color end,
         tags           = coalesce(v_tags, s.tags)
   where s.id = p_segment_id
  returning * into v_row;

  return jsonb_build_object(
    'ok', true, 'id', v_row.id, 'revision', v_row.revision,
    'draft_saved_at', v_row.draft_saved_at, 'status', v_row.status
  );
end;
$function$
