CREATE OR REPLACE FUNCTION public.tarefas_pode_configurar(p_time_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
  v_papeis text[];
begin
  if v_eu is null or p_time_id is null then
    return false;                                   -- sem login, inativo, vencido ou sem time
  end if;
  -- Coordenador do time: chefia ao menos uma pessoa lotada nesse departamento.
  if exists (
       select 1
         from public.acesso_usuario u
        where u.chefe_id = v_eu
          and u.departamento_id = p_time_id) then
    return true;
  end if;
  -- Papel administrativo, se o dono tiver ligado algum.
  select array(select jsonb_array_elements_text(
           public.tarefas_config('papeis_configuram_regra', '[]'::jsonb)))
    into v_papeis;
  if array_length(v_papeis, 1) is null then
    return false;
  end if;
  return exists (
    select 1
      from public.acesso_papeis p
     where p.colaborador_id = v_eu
       and p.ativo
       and (p.valido_ate is null or p.valido_ate > now())
       and p.papel = any (v_papeis));
end;
$function$
