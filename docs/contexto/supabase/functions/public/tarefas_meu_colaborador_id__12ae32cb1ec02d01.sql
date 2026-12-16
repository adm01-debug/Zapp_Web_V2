CREATE OR REPLACE FUNCTION public.tarefas_meu_colaborador_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select u.colaborador_id
    from public.acesso_usuario u
   where u.auth_user_id = auth.uid()
     and u.ativo
     and (u.valido_ate is null or u.valido_ate > now())
$function$
