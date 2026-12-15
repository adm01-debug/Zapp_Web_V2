CREATE OR REPLACE FUNCTION public.get_cliente_respondeu_secret(p_nome text)
 RETURNS text
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select s.decrypted_secret
  from vault.decrypted_secrets s
  where s.name = p_nome
  limit 1
$function$
