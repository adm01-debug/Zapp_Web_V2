CREATE OR REPLACE FUNCTION public.tarefas_robo_guardar_versao()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.tarefa_robo_versoes (robo_id, versao, dados)
  values (new.id, new.versao, to_jsonb(new))
  on conflict (robo_id, versao) do nothing;
  return null;
end;
$function$
