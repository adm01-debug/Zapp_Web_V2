CREATE OR REPLACE FUNCTION public.tarefas_robo_enfileirar(p_robo_id uuid, p_robo_versao integer, p_tarefa_id uuid, p_gatilho text, p_chave text, p_dados jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_prof int := coalesce(nullif(current_setting('promo_tarefas.robo_profundidade', true), '')::int, 0) + 1;
  v_id uuid;
begin
  insert into public.tarefa_robo_execucoes (robo_id, robo_versao, tarefa_id, gatilho, chave_unica, profundidade,
                                            status, ultimo_erro, dados, terminada_em)
  values (p_robo_id, p_robo_versao, p_tarefa_id, p_gatilho, p_chave, v_prof,
          case when v_prof > 3 then 'ignorada' else 'pendente' end,
          case when v_prof > 3 then 'profundidade_maxima' end,
          coalesce(p_dados, '{}'::jsonb),
          case when v_prof > 3 then now() end)
  on conflict (chave_unica) do nothing
  returning id into v_id;
  return v_id;
end;
$function$
