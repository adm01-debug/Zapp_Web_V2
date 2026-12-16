CREATE OR REPLACE FUNCTION public.tarefas_dia_util(p_data date, p_feriados date[])
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select extract(isodow from p_data) between 1 and 5
     and not (p_data = any (coalesce(p_feriados, '{}'::date[])));
$function$
