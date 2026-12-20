CREATE OR REPLACE FUNCTION public.tarefas_modelo_aviso_aprovar(p_id uuid, p_aprovar boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
begin
  if not public.tarefas_pode_aprovar_aviso() then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao_aprovar');
  end if;
  if not exists (select 1 from public.tarefa_modelos_aviso where id = p_id) then
    return jsonb_build_object('ok', false, 'error', 'modelo_nao_encontrado');
  end if;
  update public.tarefa_modelos_aviso
     set aprovado_em     = case when p_aprovar then now() end,
         aprovado_por_id = case when p_aprovar then v_eu end
   where id = p_id;
  return jsonb_build_object('ok', true, 'aprovado', p_aprovar);
end;
$function$
