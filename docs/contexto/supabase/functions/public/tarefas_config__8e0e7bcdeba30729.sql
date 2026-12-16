CREATE OR REPLACE FUNCTION public.tarefas_config(p_chave text, p_padrao jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select c.valor from public.tarefa_config c where c.chave = p_chave), p_padrao)
$function$
