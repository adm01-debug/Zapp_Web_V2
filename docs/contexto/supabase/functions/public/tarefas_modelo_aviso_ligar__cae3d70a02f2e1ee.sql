CREATE OR REPLACE FUNCTION public.tarefas_modelo_aviso_ligar(p_id uuid, p_ativo boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.tarefas_pode_configurar_algum() then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  if not exists (select 1 from public.tarefa_modelos_aviso where id = p_id) then
    return jsonb_build_object('ok', false, 'error', 'modelo_nao_encontrado');
  end if;
  update public.tarefa_modelos_aviso set ativo = p_ativo where id = p_id;
  return jsonb_build_object('ok', true, 'ativo', p_ativo);
end;
$function$
