CREATE OR REPLACE FUNCTION public.tarefas_pode_configurar_algum()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
  v_papeis text[];
begin
  if v_eu is null then
    return false;
  end if;
  -- Coordenador de qualquer time: chefia ao menos uma pessoa lotada em algum.
  if exists (select 1 from public.acesso_usuario u
              where u.chefe_id = v_eu and u.departamento_id is not null) then
    return true;
  end if;
  select array(select jsonb_array_elements_text(
           public.tarefas_config('papeis_configuram_regra', '[]'::jsonb)))
    into v_papeis;
  if array_length(v_papeis, 1) is null then
    return false;
  end if;
  return exists (
    select 1 from public.acesso_papeis p
     where p.colaborador_id = v_eu
       and p.ativo
       and (p.valido_ate is null or p.valido_ate > now())
       and p.papel = any (v_papeis));
end;
$function$
