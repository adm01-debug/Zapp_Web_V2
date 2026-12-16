CREATE OR REPLACE FUNCTION public.tarefas_resolver_responsavel(p_resp jsonb, p_dados jsonb, p_time_id text, p_quadro_id uuid DEFAULT NULL::uuid, p_base uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_tipo    text := coalesce(p_resp->>'tipo', 'fila');
  v_id      uuid;
  v_membros uuid[];
  v_dep     text;
  v_papel   text;
  v_base    uuid;
  v_empresa text;
  v_dist    text;
begin
  if v_tipo = 'fixo' then
    return jsonb_build_object('colaborador_id', nullif(p_resp->>'colaborador_id', '')::uuid, 'origem', 'fixo');
  elsif v_tipo = 'campo' then
    return jsonb_build_object('colaborador_id',
      nullif(public.tarefas_valor(p_dados, p_resp->>'campo') #>> '{}', '')::uuid, 'origem', 'campo');

  elsif v_tipo = 'papel' then
    v_papel := nullif(btrim(p_resp->>'papel'), '');
    v_dep := case when coalesce((p_resp->>'do_time')::boolean, false) then p_time_id
                  else nullif(p_resp->>'departamento_id', '') end;
    v_membros := public.tarefas_ocupantes(v_papel, v_dep, nullif(p_resp->>'sistema', ''));
    if v_papel is null or cardinality(v_membros) = 0 then
      return jsonb_strip_nulls(jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'papel_vago',
        'papel_vago', v_papel, 'escopo', coalesce(v_dep, '*'), 'sistema_papel', nullif(p_resp->>'sistema', '')));
    end if;
    v_id := case when cardinality(v_membros) = 1 then v_membros[1]
                 else public.tarefas_rodizio_escolher('papel:' || v_papel || ':' || coalesce(v_dep, '*'),
                                                       v_membros, p_resp->>'criterio', p_quadro_id, p_time_id) end;
    return jsonb_build_object('colaborador_id', v_id, 'origem', 'papel');

  elsif v_tipo = 'chefe_imediato' then
    v_base := coalesce(case when p_resp ? 'campo'
                            then nullif(public.tarefas_valor(p_dados, p_resp->>'campo') #>> '{}', '')::uuid end,
                       p_base);
    select u.chefe_id into v_id from public.acesso_usuario u where u.colaborador_id = v_base;
    if v_id is null or not public.tarefas_disponivel(v_id) then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'sem_chefe');
    end if;
    return jsonb_build_object('colaborador_id', v_id, 'origem', 'chefe_imediato');

  elsif v_tipo = 'rodizio' then
    v_dep := coalesce(nullif(p_resp->>'time_id', ''), p_time_id);
    v_papel := nullif(btrim(p_resp->>'papel'), '');
    if v_dep is null then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'rodizio_sem_time');
    end if;
    v_id := public.tarefas_rodizio_escolher('time:' || v_dep || coalesce(':' || v_papel, ''),
                                            public.tarefas_ocupantes(v_papel, v_dep, null),
                                            p_resp->>'criterio', p_quadro_id, v_dep);
    if v_id is null then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'time_sem_membro');
    end if;
    return jsonb_build_object('colaborador_id', v_id, 'origem', 'rodizio');

  elsif v_tipo = 'carteira' then
    v_empresa := nullif(public.tarefas_valor(p_dados, coalesce(nullif(p_resp->>'campo_empresa', ''), 'singu_empresa_id')) #>> '{}', '');
    select k.vendedor_colaborador_id into v_id from public.tarefa_carteira k where k.singu_empresa_id = v_empresa;
    if v_id is null then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'empresa_sem_dono');
    end if;
    if not public.tarefas_disponivel(v_id) then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'vendedor_indisponivel');
    end if;
    return jsonb_build_object('colaborador_id', v_id, 'origem', 'carteira');

  elsif v_tipo = 'fila' then
    select q.distribuicao into v_dist from public.tarefa_quadros q where q.id = p_quadro_id;
    if v_dist in ('rodizio', 'menor_carga') then
      return public.tarefas_resolver_responsavel(
        jsonb_build_object('tipo', 'rodizio', 'criterio', case when v_dist = 'menor_carga' then 'menor_carga' else 'vez' end),
        p_dados, p_time_id, p_quadro_id, p_base);
    end if;
    return jsonb_build_object('colaborador_id', null, 'origem', 'fila');
  end if;
  return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'tipo_desconhecido');
end;
$function$
