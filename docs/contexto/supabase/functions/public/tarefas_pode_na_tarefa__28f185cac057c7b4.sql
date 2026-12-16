CREATE OR REPLACE FUNCTION public.tarefas_pode_na_tarefa(p_acao text, p_tarefa_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((
    select public.tarefas_pode(p_acao, t.responsavel_id, t.criado_por_id, t.time_id)
      from public.tarefas t where t.id = p_tarefa_id), false)
$function$
