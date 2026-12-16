CREATE OR REPLACE FUNCTION public.tarefas_somar_dias_uteis(p_inicio date, p_n integer, p_feriados date[])
 RETURNS date
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select public.tarefas_andar_dias_uteis(p_inicio, p_n, 1, p_feriados);
$function$
