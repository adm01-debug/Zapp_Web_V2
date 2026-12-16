CREATE OR REPLACE FUNCTION public.tarefas_robos_reprocessar(p_execucao_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.tarefa_robo_execucoes
     set status = 'pendente', tentativas = 0, proxima_em = now(), terminada_em = null
   where id = p_execucao_id and status in ('morta', 'erro');
  return found;
end;
$function$
