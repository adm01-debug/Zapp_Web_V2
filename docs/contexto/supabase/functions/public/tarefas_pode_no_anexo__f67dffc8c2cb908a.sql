CREATE OR REPLACE FUNCTION public.tarefas_pode_no_anexo(p_acao text, p_caminho text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when p_caminho ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$'
              then public.tarefas_pode_na_tarefa(p_acao, split_part(p_caminho, '/', 1)::uuid)
              else false end
$function$
