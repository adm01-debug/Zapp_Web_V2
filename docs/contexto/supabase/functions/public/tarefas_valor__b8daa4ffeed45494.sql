CREATE OR REPLACE FUNCTION public.tarefas_valor(p_dados jsonb, p_campo text)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select p_dados #> string_to_array(p_campo, '.')
$function$
