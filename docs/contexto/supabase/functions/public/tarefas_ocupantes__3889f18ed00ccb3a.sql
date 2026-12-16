CREATE OR REPLACE FUNCTION public.tarefas_ocupantes(p_papel text, p_departamento text DEFAULT NULL::text, p_sistema text DEFAULT NULL::text)
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(array_agg(u.colaborador_id order by u.colaborador_id), '{}'::uuid[])
    from public.acesso_usuario u
   where public.tarefas_disponivel(u.colaborador_id)
     and (p_departamento is null or u.departamento_id = p_departamento)
     and (p_papel is null
          or u.cargo_id = p_papel
          or exists (select 1 from public.acesso_papeis ap
                      where ap.colaborador_id = u.colaborador_id and ap.papel = p_papel and ap.ativo
                        and (ap.desde is null or ap.desde <= now())
                        and (ap.valido_ate is null or ap.valido_ate > now())
                        and (p_sistema is null or ap.sistema = p_sistema)))
$function$
