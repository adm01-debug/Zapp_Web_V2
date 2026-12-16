CREATE OR REPLACE FUNCTION public.tarefas_disponivel(p_colaborador_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((
    select u.ativo and (u.valido_ate is null or u.valido_ate > now())
           and coalesce(u.situacao, 'ativo') not in ('ferias', 'afastado', 'desligado')
      from public.acesso_usuario u where u.colaborador_id = p_colaborador_id), false)
$function$
