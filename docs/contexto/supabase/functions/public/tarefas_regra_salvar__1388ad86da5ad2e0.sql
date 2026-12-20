CREATE OR REPLACE FUNCTION public.tarefas_regra_salvar(p_regra jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid := nullif(p_regra->>'id', '')::uuid;
  v_time text := nullif(btrim(coalesce(p_regra->>'time_id', '')), '');
  v_time_atual text;
  v_cond jsonb := coalesce(p_regra->'condicao', '[]'::jsonb);
  v_resp jsonb := coalesce(p_regra->'responsavel', '{"tipo":"fila"}'::jsonb);
  v_check jsonb := coalesce(p_regra->'checklist_modelo', '[]'::jsonb);
  v_concl text := coalesce(nullif(p_regra->>'conclusao', ''), 'manual');
  v_evento_concl text := nullif(btrim(coalesce(p_regra->>'evento_conclusao', '')), '');
  v_chave text := nullif(btrim(coalesce(p_regra->>'chave_negocio', '')), '');
  v_sla numeric := nullif(p_regra->>'sla_horas_uteis', '')::numeric;
begin
  if v_time is null then
    return jsonb_build_object('ok', false, 'error', 'time_obrigatorio');
  end if;
  -- Alterar regra existente exige poder no time ATUAL dela e no time de destino:
  -- sem isso um coordenador moveria a regra de outro time para o seu.
  if v_id is not null then
    select r.time_id into v_time_atual from public.regras_tarefa r where r.id = v_id;
    if v_time_atual is null then
      return jsonb_build_object('ok', false, 'error', 'regra_nao_encontrada');
    end if;
    if not public.tarefas_pode_configurar(v_time_atual) then
      return jsonb_build_object('ok', false, 'error', 'sem_permissao');
    end if;
  end if;
  if not public.tarefas_pode_configurar(v_time) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;

  if length(btrim(coalesce(p_regra->>'sistema', ''))) = 0
     or length(btrim(coalesce(p_regra->>'nome', ''))) = 0
     or length(btrim(coalesce(p_regra->>'evento', ''))) = 0
     or length(btrim(coalesce(p_regra->>'tipo', ''))) = 0
     or length(btrim(coalesce(p_regra->>'titulo_modelo', ''))) = 0 then
    return jsonb_build_object('ok', false, 'error', 'campo_obrigatorio_vazio');
  end if;
  if not public.tarefas_condicao_valida(v_cond) then
    return jsonb_build_object('ok', false, 'error', 'condicao_invalida');
  end if;
  if not public.tarefas_responsavel_valido(v_resp) then
    return jsonb_build_object('ok', false, 'error', 'responsavel_invalido');
  end if;
  if jsonb_typeof(v_check) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'checklist_invalido');
  end if;
  if v_concl not in ('manual', 'por_evento', 'no_dono') then
    return jsonb_build_object('ok', false, 'error', 'conclusao_invalida');
  end if;
  if coalesce(nullif(p_regra->>'prioridade', ''), 'medium')
       not in ('low', 'medium', 'high', 'urgent') then
    return jsonb_build_object('ok', false, 'error', 'prioridade_invalida');
  end if;
  if v_sla is not null and v_sla <= 0 then
    return jsonb_build_object('ok', false, 'error', 'sla_invalido');
  end if;
  -- Os dois checks de coerência da tabela, antecipados com nome de erro legível.
  if v_concl = 'por_evento' and v_evento_concl is null then
    return jsonb_build_object('ok', false, 'error', 'evento_conclusao_obrigatorio');
  end if;
  if v_evento_concl is not null and v_chave is null then
    return jsonb_build_object('ok', false, 'error', 'chave_negocio_obrigatoria');
  end if;

  if v_id is null then
    insert into public.regras_tarefa (
      sistema, nome, evento, condicao, tipo, titulo_modelo, descricao_modelo, time_id,
      quadro_id, coluna_id, responsavel, sla_horas_uteis, prazo_campo, checklist_modelo,
      chave_negocio, conclusao, evento_conclusao, prioridade, campos_travados, ativa)
    values (
      btrim(p_regra->>'sistema'), btrim(p_regra->>'nome'), btrim(p_regra->>'evento'),
      v_cond, btrim(p_regra->>'tipo'), btrim(p_regra->>'titulo_modelo'),
      nullif(btrim(coalesce(p_regra->>'descricao_modelo', '')), ''), v_time,
      nullif(p_regra->>'quadro_id', '')::uuid, nullif(p_regra->>'coluna_id', '')::uuid,
      v_resp, v_sla, nullif(btrim(coalesce(p_regra->>'prazo_campo', '')), ''), v_check,
      v_chave, v_concl, v_evento_concl,
      coalesce(nullif(p_regra->>'prioridade', ''), 'medium'),
      coalesce((select array(select jsonb_array_elements_text(p_regra->'campos_travados'))), '{}'),
      coalesce((p_regra->>'ativa')::boolean, true))
    returning id into v_id;
  else
    update public.regras_tarefa set
      sistema = btrim(p_regra->>'sistema'),
      nome = btrim(p_regra->>'nome'),
      evento = btrim(p_regra->>'evento'),
      condicao = v_cond,
      tipo = btrim(p_regra->>'tipo'),
      titulo_modelo = btrim(p_regra->>'titulo_modelo'),
      descricao_modelo = nullif(btrim(coalesce(p_regra->>'descricao_modelo', '')), ''),
      time_id = v_time,
      quadro_id = nullif(p_regra->>'quadro_id', '')::uuid,
      coluna_id = nullif(p_regra->>'coluna_id', '')::uuid,
      responsavel = v_resp,
      sla_horas_uteis = v_sla,
      prazo_campo = nullif(btrim(coalesce(p_regra->>'prazo_campo', '')), ''),
      checklist_modelo = v_check,
      chave_negocio = v_chave,
      conclusao = v_concl,
      evento_conclusao = v_evento_concl,
      prioridade = coalesce(nullif(p_regra->>'prioridade', ''), 'medium'),
      campos_travados =
        coalesce((select array(select jsonb_array_elements_text(p_regra->'campos_travados'))), '{}'),
      ativa = coalesce((p_regra->>'ativa')::boolean, true),
      atualizado_em = now()
    where id = v_id;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$function$
