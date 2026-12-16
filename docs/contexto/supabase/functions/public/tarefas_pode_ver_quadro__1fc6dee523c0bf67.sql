CREATE OR REPLACE FUNCTION public.tarefas_pode_ver_quadro(p_quadro_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((
    select case q.tipo
             when 'cargo'        then u.cargo_id is not null and u.cargo_id = q.cargo_id
             when 'departamento' then u.departamento_id is not null and u.departamento_id = q.departamento_id
             else u.departamento_id is not null and u.departamento_id = q.time_id
           end
      from public.tarefa_quadros q
      join public.acesso_usuario u on u.colaborador_id = public.tarefas_meu_colaborador_id()
     where q.id = p_quadro_id), false)
$function$
