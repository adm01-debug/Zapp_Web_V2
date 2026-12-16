CREATE OR REPLACE FUNCTION public.tarefas_eh_dia_util(p_data date)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select extract(isodow from p_data) between 1 and 5
     and not exists (select 1 from public.tarefa_feriados f where f.data = p_data and f.removido_em is null);
$function$
