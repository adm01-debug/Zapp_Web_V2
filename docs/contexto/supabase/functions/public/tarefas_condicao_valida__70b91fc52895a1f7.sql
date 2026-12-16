CREATE OR REPLACE FUNCTION public.tarefas_condicao_valida(p_cond jsonb, p_nivel integer DEFAULT 1)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  v_itens jsonb;
  i jsonb;
begin
  if p_cond is null or p_nivel > 3 then
    return false;
  end if;
  if jsonb_typeof(p_cond) = 'array' then
    v_itens := p_cond;
  elsif jsonb_typeof(p_cond) = 'object' and (p_cond ? 'todos') <> (p_cond ? 'algum')
        and (select count(*) from jsonb_object_keys(p_cond)) = 1 then
    v_itens := coalesce(p_cond->'todos', p_cond->'algum');
    if jsonb_typeof(v_itens) <> 'array' then
      return false;
    end if;
  else
    return false;
  end if;
  for i in select * from jsonb_array_elements(v_itens) loop
    if jsonb_typeof(i) = 'array' or (jsonb_typeof(i) = 'object' and (i ? 'todos' or i ? 'algum')) then
      if not public.tarefas_condicao_valida(i, p_nivel + 1) then
        return false;
      end if;
    elsif jsonb_typeof(i) <> 'object'
          or length(btrim(coalesce(i->>'campo', ''))) = 0
          or coalesce(i->>'op', '') not in ('eq', 'neq', 'in', 'existe', 'gt', 'gte', 'lt', 'lte', 'contem',
                                            'comeca_com', 'vazio', 'antes_de', 'depois_de', 'entre')
          or (i->>'op' = 'entre' and not (jsonb_typeof(i->'valor') = 'array' and jsonb_array_length(i->'valor') = 2)) then
      return false;
    end if;
  end loop;
  return true;
end;
$function$
