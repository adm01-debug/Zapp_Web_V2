CREATE OR REPLACE FUNCTION public.tarefas_regra_remover(p_id uuid, p_apagar boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_time text;
  v_usos integer;
begin
  select r.time_id into v_time from public.regras_tarefa r where r.id = p_id;
  if v_time is null then
    return jsonb_build_object('ok', false, 'error', 'regra_nao_encontrada');
  end if;
  if not public.tarefas_pode_configurar(v_time) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  if not p_apagar then
    update public.regras_tarefa set ativa = false, atualizado_em = now() where id = p_id;
    return jsonb_build_object('ok', true, 'desligada', true);
  end if;
  select count(*) into v_usos from public.tarefas t where t.regra_id = p_id;
  if v_usos > 0 then
    return jsonb_build_object('ok', false, 'error', 'regra_com_tarefas', 'tarefas', v_usos);
  end if;
  delete from public.regras_tarefa where id = p_id;
  return jsonb_build_object('ok', true, 'apagada', true);
end;
$function$
