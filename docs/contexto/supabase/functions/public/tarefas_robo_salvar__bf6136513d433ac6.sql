CREATE OR REPLACE FUNCTION public.tarefas_robo_salvar(p_robo jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id        uuid  := nullif(btrim(coalesce(p_robo->>'id', '')), '')::uuid;
  v_quadro    uuid  := nullif(btrim(coalesce(p_robo->>'quadro_id', '')), '')::uuid;
  v_gatilho   text  := btrim(coalesce(p_robo->>'gatilho', ''));
  v_acoes     jsonb := coalesce(p_robo->'acoes', '[]'::jsonb);
  v_condicao  jsonb := coalesce(p_robo->'condicao', '[]'::jsonb);
  v_coluna    uuid  := nullif(btrim(coalesce(p_robo->>'coluna_id', '')), '')::uuid;
  v_campo     text  := nullif(btrim(coalesce(p_robo->>'campo', '')), '');
  v_evento    text  := nullif(btrim(coalesce(p_robo->>'evento', '')), '');
  v_regra     uuid  := nullif(btrim(coalesce(p_robo->>'regra_id', '')), '')::uuid;
  v_chave     text  := nullif(btrim(coalesce(p_robo->>'chave_negocio', '')), '');
  v_time      text;
  v_time_atual text;
  v_acao      jsonb;
  v_modelo    uuid;
begin
  if v_quadro is null then
    return jsonb_build_object('ok', false, 'error', 'quadro_obrigatorio');
  end if;
  select q.time_id into v_time from public.tarefa_quadros q where q.id = v_quadro;
  if v_time is null then
    return jsonb_build_object('ok', false, 'error', 'quadro_nao_encontrado');
  end if;

  -- Alterar confere o time ATUAL e o de destino: sem isso, quem manda num quadro
  -- puxaria para ele o robô de outro time só trocando o `quadro_id`.
  if v_id is not null then
    select q.time_id into v_time_atual
      from public.tarefa_robos r join public.tarefa_quadros q on q.id = r.quadro_id
     where r.id = v_id;
    if v_time_atual is null then
      return jsonb_build_object('ok', false, 'error', 'robo_nao_encontrado');
    end if;
    if not public.tarefas_pode_configurar(v_time_atual) then
      return jsonb_build_object('ok', false, 'error', 'sem_permissao');
    end if;
  end if;
  if not public.tarefas_pode_configurar(v_time) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;

  if length(btrim(coalesce(p_robo->>'sistema', ''))) = 0
     or length(btrim(coalesce(p_robo->>'nome', ''))) = 0 then
    return jsonb_build_object('ok', false, 'error', 'campo_obrigatorio_vazio');
  end if;
  if v_gatilho not in ('entrar_coluna', 'sair_coluna', 'criada', 'comentario',
                       'campo_mudou', 'prazo_vencido', 'evento') then
    return jsonb_build_object('ok', false, 'error', 'gatilho_invalido');
  end if;
  if v_gatilho in ('entrar_coluna', 'sair_coluna') and v_coluna is null then
    return jsonb_build_object('ok', false, 'error', 'coluna_obrigatoria');
  end if;
  if v_coluna is not null and not exists (
       select 1 from public.tarefa_colunas c where c.id = v_coluna and c.quadro_id = v_quadro) then
    return jsonb_build_object('ok', false, 'error', 'coluna_de_outro_quadro');
  end if;
  if v_gatilho = 'campo_mudou' and coalesce(v_campo, '') not in
       ('status', 'prioridade', 'responsavel_id', 'prazo', 'etiquetas',
        'titulo', 'descricao', 'coluna_id', 'motivo_espera', 'resultado') then
    return jsonb_build_object('ok', false, 'error', 'campo_invalido');
  end if;
  -- O gatilho `evento` exige a regra e a chave que casam o evento com a tarefa.
  if v_gatilho = 'evento' and (v_evento is null or v_regra is null or v_chave is null) then
    return jsonb_build_object('ok', false, 'error', 'evento_incompleto');
  end if;
  if v_regra is not null and not exists (select 1 from public.regras_tarefa g where g.id = v_regra) then
    return jsonb_build_object('ok', false, 'error', 'regra_nao_encontrada');
  end if;
  if not public.tarefas_condicao_valida(v_condicao) then
    return jsonb_build_object('ok', false, 'error', 'condicao_invalida');
  end if;
  if jsonb_typeof(v_acoes) <> 'array' or jsonb_array_length(v_acoes) < 1 then
    return jsonb_build_object('ok', false, 'error', 'sem_acao');
  end if;
  if jsonb_array_length(v_acoes) > 10 then
    return jsonb_build_object('ok', false, 'error', 'acoes_demais');
  end if;

  for v_acao in select * from jsonb_array_elements(v_acoes) loop
    if not public.tarefas_robo_acao_valida(v_acao) then
      return jsonb_build_object('ok', false, 'error', 'acao_invalida', 'acao', v_acao->>'acao');
    end if;
    -- "mover" para coluna de outro quadro passa no check da ação (que só olha o
    -- formato do id) e só quebraria ao rodar, com a tarefa já parada.
    if v_acao->>'acao' = 'mover' and not exists (
         select 1 from public.tarefa_colunas c
          where c.id = (v_acao->>'coluna_id')::uuid and c.quadro_id = v_quadro) then
      return jsonb_build_object('ok', false, 'error', 'coluna_de_outro_quadro');
    end if;
    -- "avisar" com modelo não aprovado monta um robô que nunca avisa: o motor
    -- exige modelo aprovado na hora de executar.
    if v_acao->>'acao' = 'avisar' then
      v_modelo := (v_acao->>'modelo_id')::uuid;
      if not exists (select 1 from public.tarefa_modelos_aviso m
                      where m.id = v_modelo and m.ativo and m.aprovado_em is not null) then
        return jsonb_build_object('ok', false, 'error', 'modelo_nao_aprovado');
      end if;
    end if;
  end loop;

  if v_id is null then
    insert into public.tarefa_robos
      (sistema, quadro_id, nome, gatilho, coluna_id, campo, evento, regra_id,
       chave_negocio, condicao, acoes, ativo)
    values
      (btrim(p_robo->>'sistema'), v_quadro, btrim(p_robo->>'nome'), v_gatilho, v_coluna,
       v_campo, v_evento, v_regra, v_chave, v_condicao, v_acoes,
       coalesce((p_robo->>'ativo')::boolean, true))
    returning id into v_id;
  else
    update public.tarefa_robos set
      sistema       = btrim(p_robo->>'sistema'),
      quadro_id     = v_quadro,
      nome          = btrim(p_robo->>'nome'),
      gatilho       = v_gatilho,
      coluna_id     = v_coluna,
      campo         = v_campo,
      evento        = v_evento,
      regra_id      = v_regra,
      chave_negocio = v_chave,
      condicao      = v_condicao,
      acoes         = v_acoes,
      ativo         = coalesce((p_robo->>'ativo')::boolean, ativo)
    where id = v_id;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$function$
