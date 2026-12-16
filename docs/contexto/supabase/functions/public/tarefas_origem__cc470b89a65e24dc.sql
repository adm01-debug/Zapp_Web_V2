CREATE OR REPLACE FUNCTION public.tarefas_origem(p_regra_id uuid, p_criado_por_id uuid, p_responsavel_id uuid)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case
    when p_regra_id is not null or p_criado_por_id is null then 'regra'
    when p_criado_por_id = p_responsavel_id then 'propria'
    else 'atribuida'
  end
$function$
