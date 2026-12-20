CREATE OR REPLACE FUNCTION public.tarefas_robo_ligar(p_id uuid, p_ativo boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_time text;
begin
  select q.time_id into v_time
    from public.tarefa_robos r join public.tarefa_quadros q on q.id = r.quadro_id
   where r.id = p_id;
  if v_time is null then
    return jsonb_build_object('ok', false, 'error', 'robo_nao_encontrado');
  end if;
  if not public.tarefas_pode_configurar(v_time) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  update public.tarefa_robos set ativo = p_ativo where id = p_id;
  return jsonb_build_object('ok', true, 'ativo', p_ativo);
end;
$function$
