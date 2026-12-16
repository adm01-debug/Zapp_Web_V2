CREATE OR REPLACE FUNCTION public.tarefas_avaliar_condicao(p_condicao jsonb, p_dados jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_todos boolean := true;
  v_itens jsonb := coalesce(p_condicao, '[]'::jsonb);
  i jsonb;
  v_ok boolean;
begin
  if jsonb_typeof(v_itens) = 'object' then
    if v_itens ? 'algum' then
      v_todos := false;
      v_itens := v_itens->'algum';
    elsif v_itens ? 'todos' then
      v_itens := v_itens->'todos';
    else
      v_itens := jsonb_build_array(v_itens);          -- folha sozinha
    end if;
  end if;
  for i in select * from jsonb_array_elements(v_itens) loop
    v_ok := case when jsonb_typeof(i) = 'array' or i ? 'todos' or i ? 'algum'
                 then public.tarefas_avaliar_condicao(i, p_dados)
                 else public.tarefas_avaliar_folha(i, p_dados) end;
    if v_todos and not v_ok then
      return false;
    elsif not v_todos and v_ok then
      return true;
    end if;
  end loop;
  return v_todos;
end;
$function$
