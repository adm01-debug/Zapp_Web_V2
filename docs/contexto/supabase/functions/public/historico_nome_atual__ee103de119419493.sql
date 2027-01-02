CREATE OR REPLACE FUNCTION public.historico_nome_atual(p_nome text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT coalesce((SELECT n.atual FROM public.historico_nomes n WHERE n.antigo = lower(btrim(regexp_replace(p_nome, '\s+', ' ', 'g')))), p_nome);
$function$
