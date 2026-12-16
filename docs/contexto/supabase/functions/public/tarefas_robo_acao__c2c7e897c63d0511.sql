CREATE OR REPLACE FUNCTION public.tarefas_robo_acao(p_exec tarefa_robo_execucoes, p_robo tarefa_robos, p_ordem integer, a jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  t public.tarefas%rowtype;
  c public.tarefa_colunas%rowtype;
  m public.tarefa_modelos_aviso%rowtype;
  v_hint text;
  v_quem jsonb;
  v_dest uuid;
  v_chave text := 'robo:' || p_exec.id || ':' || p_ordem;
  v_sis text;
  v_id uuid;
  v_base jsonb;
begin
  select * into t from public.tarefas where id = p_exec.tarefa_id for update;
  v_base := to_jsonb(t);

  if a->>'acao' = 'mover' then
    select * into c from public.tarefa_colunas where id = (a->>'coluna_id')::uuid and ativo;
    if not found then
      raise exception 'coluna % não existe ou está desligada', a->>'coluna_id' using errcode = 'P0001', hint = 'robo_coluna_inexistente';
    end if;
    if t.coluna_id = c.id then
      return jsonb_build_object('coluna_id', c.id, 'ja_estava', true);
    end if;
    begin
      update public.tarefas
         set coluna_id = c.id, status = c.status, quadro_id = coalesce(quadro_id, c.quadro_id),
             motivo_espera = case when c.status = 'waiting'
                                  then coalesce(nullif(btrim(motivo_espera), ''), 'Movida pelo robô ' || p_robo.nome) end,
             resultado = case when c.status = 'done' then coalesce(nullif(btrim(resultado), ''), a->>'resultado') else resultado end
       where id = t.id;
      return jsonb_build_object('coluna_id', c.id, 'status_tarefa', c.status);
    exception when sqlstate 'P0001' then
      get stacked diagnostics v_hint = pg_exception_hint;
      if v_hint is distinct from 'coluna_cheia' then
        raise;
      end if;
      -- Coluna cheia: o cartão não some nem trava o robô; fica bloqueado esperando vaga.
      update public.tarefas
         set coluna_id = null, status = 'waiting', motivo_espera = 'Bloqueado: coluna cheia', coluna_retida_id = c.id
       where id = t.id;
      return jsonb_build_object('bloqueado', 'coluna_cheia', 'coluna_retida_id', c.id);
    end;

  elsif a->>'acao' = 'avisar' then
    select * into m from public.tarefa_modelos_aviso where id = (a->>'modelo_id')::uuid;
    if not found or not m.ativo or m.aprovado_em is null then
      raise exception 'modelo de aviso % não aprovado', a->>'modelo_id' using errcode = 'P0001', hint = 'modelo_nao_aprovado';
    end if;
    v_dest := case coalesce(a->>'para', 'responsavel') when 'criador' then t.criado_por_id else t.responsavel_id end;
    if v_dest is null then
      return jsonb_build_object('status', 'pulado', 'motivo', 'sem_destinatario');
    end if;
    if to_regprocedure('public.eventos_publicar(text,text,jsonb,jsonb,text,integer)') is null then
      raise exception 'kit de eventos ausente: aviso não sai' using errcode = 'P0001', hint = 'sem_kit_eventos';
    end if;
    v_id := public.eventos_publicar('tarefa.aviso', t.sistema,
      jsonb_strip_nulls(jsonb_build_object(
        'sistema_dono', t.sistema, 'titulo', t.titulo, 'modelo_id', m.id, 'modelo_nome', m.nome, 'canal', m.canal,
        'texto', public.tarefas_preencher_modelo(m.texto, v_base), 'robo_id', p_robo.id, 'robo_nome', p_robo.nome)),
      jsonb_build_object('tarefa_dono_id', t.id, 'dp_colaborador_id', v_dest), v_chave, 1);
    return jsonb_strip_nulls(jsonb_build_object('status', case when v_id is null then 'sem_destino' end,
                                                'outbox_id', v_id, 'para', v_dest, 'canal', m.canal));

  elsif a->>'acao' = 'atribuir' then
    -- Trava K2: o vendedor da carteira só muda pelo Singu (singu.carteira.transferida).
    if t.responsavel_origem = 'carteira' then
      return jsonb_build_object('status', 'pulado', 'motivo', 'carteira_trava_k2');
    end if;
    v_quem := public.tarefas_resolver_responsavel(a->'responsavel', v_base, t.time_id, t.quadro_id);
    update public.tarefas set responsavel_id = nullif(v_quem->>'colaborador_id', '')::uuid,
                              responsavel_origem = v_quem->>'origem'
     where id = t.id;
    if v_quem ? 'papel_vago' then
      v_quem := v_quem || jsonb_build_object('vaga_tarefa_id', public.tarefas_abrir_papel_vago(
        v_quem->>'papel_vago', v_quem->>'escopo', v_quem->>'sistema_papel', t.sistema, t.time_id, p_exec.id));
    end if;
    return v_quem;

  elsif a->>'acao' = 'comentar' then
    insert into public.tarefa_comentarios (tarefa_id, autor_id, autor_tipo, robo_id, texto)
    values (t.id, null, 'robo', p_robo.id, public.tarefas_preencher_modelo(a->>'texto', v_base))
    returning id into v_id;
    return jsonb_build_object('comentario_id', v_id);

  elsif a->>'acao' = 'cancelar' then
    if t.status = 'cancelled' then
      return jsonb_build_object('ja_estava', true);
    end if;
    update public.tarefas set status = 'cancelled', motivo_cancelamento = a->>'motivo' where id = t.id;
    return jsonb_build_object('motivo', a->>'motivo');

  elsif a->>'acao' = 'criar_tarefa' then
    v_sis := coalesce(nullif(btrim(a->>'sistema'), ''), t.sistema);
    if v_sis = t.sistema then
      v_quem := public.tarefas_resolver_responsavel(coalesce(a->'responsavel', '{"tipo":"fila"}'::jsonb), v_base,
                                                    coalesce(a->>'time_id', t.time_id), nullif(a->>'quadro_id', '')::uuid);
      insert into public.tarefas (
        sistema, tipo, titulo, descricao, responsavel_id, responsavel_origem, time_id, quadro_id, coluna_id, status,
        prioridade, prazo, sla_horas_uteis, ref_tipo, ref_id, pedido_id, tarefa_mae_sistema, tarefa_mae_id, chave_idempotencia
      ) values (
        t.sistema, coalesce(nullif(a->>'tipo', ''), 'robo'),
        public.tarefas_preencher_modelo(a->>'titulo', v_base),
        public.tarefas_preencher_modelo(a->>'descricao', v_base),
        nullif(v_quem->>'colaborador_id', '')::uuid, v_quem->>'origem',
        coalesce(a->>'time_id', t.time_id), nullif(a->>'quadro_id', '')::uuid, nullif(a->>'coluna_id', '')::uuid,
        coalesce((select c2.status from public.tarefa_colunas c2 where c2.id = nullif(a->>'coluna_id', '')::uuid), 'todo'),
        coalesce(nullif(a->>'prioridade', ''), 'medium'),
        case when a ? 'prazo_horas_uteis' then public.tarefas_prazo_horas_uteis(now(), (a->>'prazo_horas_uteis')::numeric) end,
        (a->>'prazo_horas_uteis')::numeric,
        t.ref_tipo, t.ref_id, t.pedido_id, t.sistema, t.id, v_chave
      )
      on conflict (chave_idempotencia) where chave_idempotencia is not null do nothing
      returning id into v_id;
      return jsonb_build_object('tarefa_id', v_id, 'origem', v_quem->>'origem');
    end if;
    -- Outro sistema: pede pelo evento tarefa.solicitada (o dono de lá cria pelo inbox dele).
    if to_regprocedure('public.eventos_publicar(text,text,jsonb,jsonb,text,integer)') is null then
      raise exception 'kit de eventos ausente: pedido a % não sai', v_sis using errcode = 'P0001', hint = 'sem_kit_eventos';
    end if;
    v_id := public.eventos_publicar('tarefa.solicitada', t.sistema,
      jsonb_strip_nulls(jsonb_build_object(
        'sistema_destino', v_sis, 'sistema_dono', t.sistema, 'solicitacao_id', v_chave,
        'titulo', public.tarefas_preencher_modelo(a->>'titulo', v_base),
        'descricao', public.tarefas_preencher_modelo(a->>'descricao', v_base),
        'tipo', nullif(a->>'tipo', ''), 'time_id', nullif(a->>'time_id', ''), 'responsavel', a->'responsavel',
        'prioridade', nullif(a->>'prioridade', ''), 'prazo_horas_uteis', a->'prazo_horas_uteis',
        'robo_id', p_robo.id)),
      jsonb_strip_nulls(jsonb_build_object('tarefa_mae_id', t.id, 'pedido_id', t.pedido_id)), v_chave, 1);
    return jsonb_strip_nulls(jsonb_build_object('status', case when v_id is null then 'sem_destino' end,
                                                'outbox_id', v_id, 'sistema_destino', v_sis));
  end if;
  raise exception 'ação de robô desconhecida: %', a->>'acao' using errcode = '22023', hint = 'robo_acao_desconhecida';
end;
$function$
