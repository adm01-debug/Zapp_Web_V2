CREATE OR REPLACE FUNCTION public.tarefas_processar_evento(p_evento_id uuid, p_tipo text, p_origem text, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.regras_tarefa%rowtype;
  v_chave text;
  v_id uuid;
  v_resp uuid;
  v_prazo timestamptz;
  v_criadas uuid[] := '{}';
  v_concluidas uuid[] := '{}';
  v_retidas jsonb := '[]'::jsonb;
  v_coluna uuid;
  v_retida uuid;
  v_hint text;
  v_resultado jsonb;
  v_quem jsonb;
  v_aplicado jsonb;
  v_vagas jsonb := '[]'::jsonb;
  v_vagas_fechadas uuid[] := '{}';
  rb record;                                           -- tarefa_robos (criada na seção 8)
  v_robos jsonb := '[]'::jsonb;
  v_exec uuid;
  v_achou boolean;
  v_fer_id text;                                       -- feriados.id no DP V3
  v_fer_data date;
  v_fer_uf text;
  v_fer_cidade text;
begin
  if p_evento_id is null or coalesce(btrim(p_tipo), '') = '' then
    raise exception 'evento sem evento_id ou tipo' using errcode = '22023';
  end if;

  -- Trava 1: o mesmo evento_id só entra uma vez (repetido = nada a fazer).
  insert into public.tarefa_inbox (evento_id, tipo, origem, dados)
  values (p_evento_id, p_tipo, p_origem, coalesce(p_dados, '{}'::jsonb))
  on conflict (evento_id) do nothing;
  if not found then
    return jsonb_build_object('repetido', true, 'criadas', '[]'::jsonb, 'concluidas', '[]'::jsonb);
  end if;

  -- Espelho do calendário do DP V3 (DD-89): o mesmo caminho assinado do inbox,
  -- com a trava 1 acima garantindo que o evento repetido não aplica duas vezes.
  if p_tipo in ('calendario.feriado.criado', 'calendario.feriado.alterado', 'calendario.feriado.removido') then
    if nullif(p_dados->>'data', '') is null then
      raise exception 'calendario_feriado_sem_data' using errcode = '22023';
    end if;
    -- Chave = id do feriado no DP: `ids.dp_feriado_id` do contrato (o inbox junta
    -- `ids` em `dados`); `feriado_id` é como o gatilho do DP manda hoje em `dados`.
    -- Sem id (evento antigo), a chave é a data + abrangência (uf, cidade).
    v_fer_id := coalesce(nullif(btrim(p_dados->>'dp_feriado_id'), ''), nullif(btrim(p_dados->>'feriado_id'), ''));
    v_fer_data := (p_dados->>'data')::date;
    v_fer_uf := nullif(btrim(p_dados->>'uf'), '');
    v_fer_cidade := nullif(btrim(p_dados->>'cidade'), '');
    if p_tipo = 'calendario.feriado.criado' then
      -- `criado` depois de `removido` do mesmo id reativa (removido_em volta a nulo).
      if v_fer_id is not null then
        update public.tarefa_feriados
           set data = v_fer_data, nome = nullif(p_dados->>'nome', ''), origem = nullif(p_dados->>'origem', ''),
               uf = v_fer_uf, cidade = v_fer_cidade, removido_em = null, atualizado_em = now()
         where dp_feriado_id = v_fer_id;
        if not found then
          -- Linha antiga (sem id) do mesmo dia e lugar: é este feriado, ganha o id.
          update public.tarefa_feriados
             set dp_feriado_id = v_fer_id, nome = nullif(p_dados->>'nome', ''), origem = nullif(p_dados->>'origem', ''),
                 removido_em = null, atualizado_em = now()
           where dp_feriado_id is null and data = v_fer_data
             and coalesce(lower(btrim(uf)), '') = coalesce(lower(v_fer_uf), '')
             and coalesce(lower(btrim(cidade)), '') = coalesce(lower(v_fer_cidade), '');
        end if;
        if not found then
          insert into public.tarefa_feriados (dp_feriado_id, data, nome, origem, uf, cidade)
          values (v_fer_id, v_fer_data, nullif(p_dados->>'nome', ''), nullif(p_dados->>'origem', ''), v_fer_uf, v_fer_cidade)
          on conflict (dp_feriado_id) where dp_feriado_id is not null do update
            set data = excluded.data, nome = excluded.nome, origem = excluded.origem,
                uf = excluded.uf, cidade = excluded.cidade, removido_em = null, atualizado_em = now();
        end if;
      else
        insert into public.tarefa_feriados (data, nome, origem, uf, cidade)
        values (v_fer_data, nullif(p_dados->>'nome', ''), nullif(p_dados->>'origem', ''), v_fer_uf, v_fer_cidade)
        on conflict (data, coalesce(lower(btrim(uf)), ''), coalesce(lower(btrim(cidade)), '')) where dp_feriado_id is null
        do update set nome = excluded.nome, origem = excluded.origem, removido_em = null, atualizado_em = now();
      end if;
    elsif p_tipo = 'calendario.feriado.alterado' then
      -- `alterado` regrava a linha daquele id (data, nome, origem, uf, cidade) e
      -- NÃO mexe em `removido_em`: feriado removido segue removido (só `criado`
      -- reativa). Sem id não há como saber qual linha mudou.
      if v_fer_id is null then
        raise exception 'calendario_feriado_alterado_sem_id' using errcode = '22023';
      end if;
      update public.tarefa_feriados
         set data = v_fer_data, nome = nullif(p_dados->>'nome', ''), origem = nullif(p_dados->>'origem', ''),
             uf = v_fer_uf, cidade = v_fer_cidade, atualizado_em = now()
       where dp_feriado_id = v_fer_id;
      if not found then
        -- Id que o espelho não conhece (evento fora de ordem): a linha antiga
        -- (sem id) do dia e lugar de destino é este feriado e ganha o id, no
        -- estado em que está; sem ela, entra uma linha nova.
        update public.tarefa_feriados
           set dp_feriado_id = v_fer_id, nome = nullif(p_dados->>'nome', ''), origem = nullif(p_dados->>'origem', ''),
               atualizado_em = now()
         where dp_feriado_id is null and data = v_fer_data
           and coalesce(lower(btrim(uf)), '') = coalesce(lower(v_fer_uf), '')
           and coalesce(lower(btrim(cidade)), '') = coalesce(lower(v_fer_cidade), '');
      end if;
      if not found then
        insert into public.tarefa_feriados (dp_feriado_id, data, nome, origem, uf, cidade)
        values (v_fer_id, v_fer_data, nullif(p_dados->>'nome', ''), nullif(p_dados->>'origem', ''), v_fer_uf, v_fer_cidade)
        on conflict (dp_feriado_id) where dp_feriado_id is not null do update
          set data = excluded.data, nome = excluded.nome, origem = excluded.origem,
              uf = excluded.uf, cidade = excluded.cidade, atualizado_em = now();
      end if;
      -- O feriado mudou para um dia e lugar onde já havia linha antiga (sem id):
      -- vale a linha com id; a antiga sai de cena por `removido_em`, nunca apagada.
      -- Só quando a linha com id está ativa — removida, ela não substitui ninguém.
      update public.tarefa_feriados set removido_em = now(), atualizado_em = now()
       where dp_feriado_id is null and removido_em is null and data = v_fer_data
         and coalesce(lower(btrim(uf)), '') = coalesce(lower(v_fer_uf), '')
         and coalesce(lower(btrim(cidade)), '') = coalesce(lower(v_fer_cidade), '')
         and exists (select 1 from public.tarefa_feriados f
                      where f.dp_feriado_id = v_fer_id and f.removido_em is null);
    else
      -- Remoção nunca apaga: marca `removido_em` só no feriado daquele id.
      if v_fer_id is not null then
        update public.tarefa_feriados set removido_em = now(), atualizado_em = now()
         where dp_feriado_id = v_fer_id and removido_em is null;
      end if;
      if v_fer_id is null
         or not exists (select 1 from public.tarefa_feriados f where f.dp_feriado_id = v_fer_id) then
        -- Id que o espelho não conhece (linha antiga, gravada sem id) ou evento
        -- antigo sem id: vale a linha sem id do mesmo dia e lugar. Evento sem id
        -- e sem lugar tira as linhas sem id do dia, como sempre foi.
        update public.tarefa_feriados set removido_em = now(), atualizado_em = now()
         where dp_feriado_id is null and removido_em is null and data = v_fer_data
           and ((v_fer_id is null and v_fer_uf is null and v_fer_cidade is null)
             or (coalesce(lower(btrim(uf)), '') = coalesce(lower(v_fer_uf), '')
                 and coalesce(lower(btrim(cidade)), '') = coalesce(lower(v_fer_cidade), '')));
      end if;
    end if;
  end if;

  -- Quem é quem (A-08..A-10), pelo mesmo caminho assinado e com a mesma trava 1:
  -- cargo, chefe e situação do DP; papéis do promo-acessos; dono da carteira do Singu.
  if p_tipo in ('colaborador.criado', 'colaborador.atualizado', 'colaborador.desligado') then
    v_aplicado := public.tarefas_aplicar_colaborador(p_tipo, p_dados);
  elsif p_tipo in ('acesso.provisionar', 'acesso.revogar') then
    v_aplicado := public.tarefas_aplicar_acesso(p_tipo, p_evento_id, p_dados);
  elsif p_tipo = 'singu.carteira.transferida' then
    v_aplicado := public.tarefas_aplicar_carteira(p_evento_id, p_dados);
  end if;
  if p_tipo like 'colaborador.%' or p_tipo like 'acesso.%' then
    v_vagas_fechadas := public.tarefas_fechar_papeis_preenchidos(p_tipo);
  end if;

  -- Pedido de outro sistema (A-20, robô "criar tarefa" de lá): tarefa.solicitada v1.
  -- O mesmo pedido (sistema_dono + solicitacao_id) vira uma tarefa só, mesmo com outro evento_id.
  if p_tipo = 'tarefa.solicitada' then
    if nullif(btrim(p_dados->>'sistema_destino'), '') is null or nullif(btrim(p_dados->>'titulo'), '') is null
       or nullif(btrim(p_dados->>'solicitacao_id'), '') is null then
      raise exception 'tarefa_solicitada_incompleta' using errcode = '22023';
    end if;
    v_chave := 'solicitada:' || coalesce(p_dados->>'sistema_dono', p_origem) || ':' || (p_dados->>'solicitacao_id');
    if not exists (select 1 from public.tarefas t where t.chave_idempotencia = v_chave) then
      v_quem := public.tarefas_resolver_responsavel(
        case when public.tarefas_responsavel_valido(p_dados->'responsavel') then p_dados->'responsavel'
             else '{"tipo":"fila"}'::jsonb end,
        p_dados, p_dados->>'time_id');
      insert into public.tarefas (
        sistema, tipo, titulo, descricao, responsavel_id, responsavel_origem, time_id, status, prioridade,
        prazo, sla_horas_uteis, origem_evento, origem_evento_id, pedido_id, tarefa_mae_sistema, tarefa_mae_id,
        chave_idempotencia
      ) values (
        p_dados->>'sistema_destino', coalesce(nullif(p_dados->>'tipo', ''), 'solicitada'),
        left(p_dados->>'titulo', 300), p_dados->>'descricao',
        nullif(v_quem->>'colaborador_id', '')::uuid, v_quem->>'origem', p_dados->>'time_id', 'todo',
        case when p_dados->>'prioridade' in ('low', 'medium', 'high', 'urgent') then p_dados->>'prioridade' else 'medium' end,
        case when jsonb_typeof(p_dados->'prazo_horas_uteis') = 'number'
             then public.tarefas_prazo_horas_uteis(now(), (p_dados->>'prazo_horas_uteis')::numeric) end,
        case when jsonb_typeof(p_dados->'prazo_horas_uteis') = 'number' then (p_dados->>'prazo_horas_uteis')::numeric end,
        p_tipo, p_evento_id, nullif(p_dados->>'pedido_id', '')::uuid,
        p_dados->>'sistema_dono', nullif(p_dados->>'tarefa_mae_id', '')::uuid, v_chave
      )
      on conflict (chave_idempotencia) where chave_idempotencia is not null do nothing
      returning id into v_id;
      if v_id is not null then
        v_criadas := v_criadas || v_id;
      end if;
    end if;
  end if;

  -- Criar
  for r in select * from public.regras_tarefa where ativa and evento = p_tipo order by criado_em, id loop
    continue when not public.tarefas_avaliar_condicao(r.condicao, p_dados);
    v_chave := r.id::text || ':' || coalesce(nullif(public.tarefas_preencher_modelo(r.chave_negocio, p_dados), ''), p_evento_id::text);
    -- Mesmo fato já virou tarefa: nem resolve o responsável (o rodízio não anda à toa).
    continue when exists (select 1 from public.tarefas t where t.chave_idempotencia = v_chave);
    -- A-08..A-10: fixo, campo, papel, chefe imediato, rodízio, carteira ou fila
    -- (e a distribuição do quadro, quando a regra manda para a fila).
    v_quem := public.tarefas_resolver_responsavel(r.responsavel, p_dados, r.time_id, r.quadro_id);
    v_resp := nullif(v_quem->>'colaborador_id', '')::uuid;
    -- Prazo: data pronta no evento vence; senão, SLA da regra em horas úteis
    -- (RB-005 · DD-89, §0.1). Antes desta linha a tarefa nascia sem prazo e sem SLA.
    v_prazo := case
                 when r.prazo_campo is not null
                   then nullif(public.tarefas_valor(p_dados, r.prazo_campo) #>> '{}', '')::timestamptz
                 when r.sla_horas_uteis is not null
                   then public.tarefas_prazo_horas_uteis(now(), r.sla_horas_uteis)
                 else null
               end;

    -- Trava 2: mesma chave de negócio por regra = mesma tarefa.
    -- A-05: coluna cheia não perde o fato nem trava o remetente: a tarefa nasce
    -- fora da coluna (coluna_id nulo, coluna_retida_id = a pedida) e entra em `retidas`.
    v_coluna := r.coluna_id;
    v_retida := null;
    loop
      begin
        insert into public.tarefas (
          sistema, tipo, titulo, descricao, responsavel_id, responsavel_origem, time_id, quadro_id, coluna_id, coluna_retida_id,
          status, prioridade, prazo, sla_horas_uteis, origem_evento, origem_evento_id,
          ref_tipo, ref_id, pedido_id, item_id, os_id, compra_id,
          regra_id, conclusao, evento_conclusao, campos_travados, chave_idempotencia
        ) values (
          r.sistema, r.tipo,
          public.tarefas_preencher_modelo(r.titulo_modelo, p_dados),
          public.tarefas_preencher_modelo(r.descricao_modelo, p_dados),
          v_resp, v_quem->>'origem', r.time_id, r.quadro_id, v_coluna, v_retida,
          coalesce((select c.status from public.tarefa_colunas c where c.id = r.coluna_id), 'todo'),
          r.prioridade, v_prazo, r.sla_horas_uteis, p_tipo, p_evento_id,
          p_dados->>'ref_tipo',
          nullif(p_dados->>'ref_id', '')::uuid, nullif(p_dados->>'pedido_id', '')::uuid,
          nullif(p_dados->>'item_id', '')::uuid, nullif(p_dados->>'os_id', '')::uuid,
          nullif(p_dados->>'compra_id', '')::uuid,
          r.id, r.conclusao, r.evento_conclusao, r.campos_travados, v_chave
        )
        on conflict (chave_idempotencia) where chave_idempotencia is not null do nothing
        returning id into v_id;
        exit;
      exception when sqlstate 'P0001' then
        get stacked diagnostics v_hint = pg_exception_hint;
        if v_hint is distinct from 'coluna_cheia' or v_coluna is null then
          raise;
        end if;
        v_retida := v_coluna;
        v_coluna := null;
      end;
    end loop;
    if v_id is not null and v_retida is not null then
      v_retidas := v_retidas || jsonb_build_object('tarefa_id', v_id, 'coluna_id', v_retida, 'motivo', 'coluna_cheia');
    end if;

    if v_id is not null then
      insert into public.tarefa_checklist (tarefa_id, item, obrigatorio, posicao)
      select v_id, i->>'item', coalesce((i->>'obrigatorio')::boolean, false), (ord - 1)::int
        from jsonb_array_elements(r.checklist_modelo) with ordinality as t(i, ord);
      v_criadas := v_criadas || v_id;
      -- Papel vago (A-08): a tarefa fica na fila e o coordenador recebe (uma) "definir responsável".
      if v_quem ? 'papel_vago' then
        v_vagas := v_vagas || jsonb_build_object('tarefa_id', v_id, 'papel', v_quem->>'papel_vago',
          'vaga_tarefa_id', public.tarefas_abrir_papel_vago(v_quem->>'papel_vago', v_quem->>'escopo',
                                                            v_quem->>'sistema_papel', r.sistema, r.time_id, p_evento_id));
      end if;
    end if;
  end loop;

  -- Concluir (trava 3: tarefa já concluída ignora o evento repetido do mesmo fato).
  perform set_config('promo_tarefas.via_evento', 'sim', true);
  for r in select * from public.regras_tarefa where ativa and evento_conclusao = p_tipo loop
    v_chave := nullif(public.tarefas_preencher_modelo(r.chave_negocio, p_dados), '');
    continue when v_chave is null;
    v_chave := r.id::text || ':' || v_chave;
    for v_id in
      update public.tarefas t
         set status = 'done',
             -- A-06: o fato que fechou a tarefa É o resultado (quem escreveu antes, fica).
             resultado = coalesce(nullif(btrim(t.resultado), ''), 'Concluída pelo evento ' || p_tipo)
       where t.regra_id = r.id
         and t.chave_idempotencia = v_chave
         and t.status not in ('done', 'cancelled')
      returning t.id
    loop
      v_concluidas := v_concluidas || v_id;
    end loop;
  end loop;
  perform set_config('promo_tarefas.via_evento', '', true);

  -- Mover por evento (A-22): robô com gatilho 'evento' acha a tarefa aberta da regra
  -- pela mesma chave de negócio e roda na hora (ex.: credito.decidido move o pedido
  -- para "Liberado"). O mesmo fato com outro evento_id não roda de novo (chave da
  -- execução); sem tarefa aberta, fica registrado "nada_a_mover" no resultado.
  for rb in select * from public.tarefa_robos x where x.ativo and x.gatilho = 'evento' and x.evento = p_tipo
             order by x.criado_em, x.id loop
    v_chave := nullif(public.tarefas_preencher_modelo(rb.chave_negocio, p_dados), '');
    v_achou := false;
    if v_chave is not null then
      for v_id in select t.id from public.tarefas t
                   where t.regra_id = rb.regra_id and t.chave_idempotencia = rb.regra_id::text || ':' || v_chave
                     and t.status not in ('done', 'cancelled') loop
        v_achou := true;
        v_exec := public.tarefas_robo_enfileirar(rb.id, rb.versao, v_id, 'evento',
          'robo:' || rb.id || ':' || v_id || ':evento:' || v_chave,
          jsonb_build_object('evento', p_dados, 'evento_id', p_evento_id, 'evento_tipo', p_tipo));
        v_robos := v_robos || case when v_exec is null
          then jsonb_build_object('robo_id', rb.id, 'tarefa_id', v_id, 'repetido', true)
          else jsonb_build_object('robo_id', rb.id, 'tarefa_id', v_id, 'execucao_id', v_exec,
                                  'status', public.tarefas_robo_executar(v_exec)) end;
      end loop;
    end if;
    if not v_achou then
      v_robos := v_robos || jsonb_build_object('robo_id', rb.id, 'nada_a_mover', true,
                                               'motivo', case when v_chave is null then 'sem_chave' else 'sem_tarefa_aberta' end);
    end if;
  end loop;

  v_resultado := jsonb_build_object('repetido', false,
                                    'criadas', to_jsonb(v_criadas),
                                    'concluidas', to_jsonb(v_concluidas));
  if jsonb_array_length(v_retidas) > 0 then
    v_resultado := v_resultado || jsonb_build_object('retidas', v_retidas);
  end if;
  if v_aplicado is not null then
    v_resultado := v_resultado || jsonb_build_object('aplicado', v_aplicado);
  end if;
  if jsonb_array_length(v_vagas) > 0 then
    v_resultado := v_resultado || jsonb_build_object('papeis_vagos', v_vagas);
  end if;
  if cardinality(v_vagas_fechadas) > 0 then
    v_resultado := v_resultado || jsonb_build_object('vagas_fechadas', to_jsonb(v_vagas_fechadas));
  end if;
  if jsonb_array_length(v_robos) > 0 then
    v_resultado := v_resultado || jsonb_build_object('robos', v_robos);
  end if;
  update public.tarefa_inbox set processado_em = now(), resultado = v_resultado where evento_id = p_evento_id;
  return v_resultado;
end;
$function$
