CREATE OR REPLACE FUNCTION public.tarefas_avaliar_folha(c jsonb, p_dados jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  op text := c->>'op';
  v jsonb := public.tarefas_valor(p_dados, c->>'campo');
  esperado jsonb := c->'valor';
  v_texto text;
  v_data timestamptz;
begin
  if op = 'existe' then
    return v is not null and v <> 'null'::jsonb;
  end if;
  if op = 'vazio' then
    return v is null or v = 'null'::jsonb
        or (jsonb_typeof(v) = 'string' and btrim(v #>> '{}') = '')
        or (jsonb_typeof(v) = 'array' and jsonb_array_length(v) = 0);
  end if;
  if v is null or v = 'null'::jsonb then
    return false;
  end if;
  v_texto := case jsonb_typeof(v) when 'string' then v #>> '{}' else v::text end;
  if op = 'eq' then
    return v = esperado;
  elsif op = 'neq' then
    return v <> esperado;
  elsif op = 'in' then
    return jsonb_typeof(esperado) = 'array' and esperado @> jsonb_build_array(v);
  elsif op in ('gt', 'gte', 'lt', 'lte') then
    if jsonb_typeof(v) <> 'number' or jsonb_typeof(esperado) <> 'number' then
      return false;
    end if;
    return case op when 'gt' then v::numeric > esperado::numeric when 'gte' then v::numeric >= esperado::numeric
                   when 'lt' then v::numeric < esperado::numeric else v::numeric <= esperado::numeric end;
  elsif op = 'contem' then
    if jsonb_typeof(v) = 'array' then
      return v @> jsonb_build_array(esperado);
    end if;
    return jsonb_typeof(esperado) = 'string' and position(lower(esperado #>> '{}') in lower(v_texto)) > 0;
  elsif op = 'comeca_com' then
    return jsonb_typeof(esperado) = 'string' and starts_with(lower(v_texto), lower(esperado #>> '{}'));
  elsif op in ('antes_de', 'depois_de') then
    v_data := public.tarefas_condicao_data(v);
    if v_data is null or public.tarefas_condicao_data(esperado) is null then
      return false;
    end if;
    return case op when 'antes_de' then v_data < public.tarefas_condicao_data(esperado)
                   else v_data > public.tarefas_condicao_data(esperado) end;
  elsif op = 'entre' then
    if jsonb_typeof(esperado) <> 'array' or jsonb_array_length(esperado) <> 2 then
      return false;
    end if;
    if jsonb_typeof(v) = 'number' and jsonb_typeof(esperado->0) = 'number' and jsonb_typeof(esperado->1) = 'number' then
      return v::numeric between (esperado->0)::numeric and (esperado->1)::numeric;
    end if;
    v_data := public.tarefas_condicao_data(v);
    return v_data is not null
       and v_data between public.tarefas_condicao_data(esperado->0) and public.tarefas_condicao_data(esperado->1);
  end if;
  raise exception 'operador de condição desconhecido: %', op using errcode = '22023';
end;
$function$
