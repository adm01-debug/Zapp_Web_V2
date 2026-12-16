CREATE OR REPLACE FUNCTION public.tarefas_robo_executar(p_execucao_id uuid, p_agora timestamp with time zone DEFAULT now())
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  e public.tarefa_robo_execucoes%rowtype;
  rb public.tarefa_robos%rowtype;
  t public.tarefas%rowtype;
  a jsonb;
  v_ordem int := 0;
  v_acao text;
  v_det jsonb;
  v_passos jsonb := '[]'::jsonb;
  v_erro text;
  v_hint text;
  v_codigo text;
  v_status text;
  v_prof_antes text := current_setting('promo_tarefas.robo_profundidade', true);
  v_quem jsonb;
  v_sla numeric;
  v_alerta uuid;
  v_espera interval[] := array[interval '30 seconds', interval '1 minute', interval '2 minutes', interval '4 minutes'];
begin
  select * into e from public.tarefa_robo_execucoes
   where id = p_execucao_id and status in ('pendente', 'erro') for update skip locked;
  if not found then
    return null;
  end if;
  select * into rb from public.tarefa_robos where id = e.robo_id;
  select * into t from public.tarefas where id = e.tarefa_id;
  if not rb.ativo then
    update public.tarefa_robo_execucoes set status = 'ignorada', ultimo_erro = 'robo_desligado', terminada_em = now()
     where id = e.id;
    return 'ignorada';
  end if;
  if not public.tarefas_avaliar_condicao(rb.condicao, to_jsonb(t) || e.dados) then
    update public.tarefa_robo_execucoes set status = 'ignorada', ultimo_erro = 'condicao_falsa', terminada_em = now()
     where id = e.id;
    return 'ignorada';
  end if;

  e.tentativas := e.tentativas + 1;
  perform set_config('promo_tarefas.robo_profundidade', e.profundidade::text, true);
  begin
    for a in select * from jsonb_array_elements(rb.acoes) loop
      v_ordem := v_ordem + 1;
      v_acao := a->>'acao';
      v_det := public.tarefas_robo_acao(e, rb, v_ordem, a);
      v_passos := v_passos || jsonb_build_object('ordem', v_ordem, 'acao', v_acao,
                                                 'status', coalesce(v_det->>'status', 'ok'), 'detalhe', v_det);
    end loop;
    v_status := 'ok';
  exception when others then
    -- Tudo o que esta execução fez é desfeito; a tarefa fica como estava antes do robô.
    get stacked diagnostics v_erro = message_text, v_hint = pg_exception_hint, v_codigo = returned_sqlstate;
    select coalesce(jsonb_agg(p || jsonb_build_object('status', 'desfeito')), '[]'::jsonb) into v_passos
      from jsonb_array_elements(v_passos) p;
    v_passos := v_passos || jsonb_build_object('ordem', v_ordem, 'acao', v_acao, 'status', 'erro',
      'erro', v_erro, 'detalhe', jsonb_strip_nulls(jsonb_build_object('hint', nullif(v_hint, ''), 'codigo', v_codigo)));
    v_status := 'erro';
  end;
  perform set_config('promo_tarefas.robo_profundidade', coalesce(v_prof_antes, ''), true);

  insert into public.tarefa_robo_passos (execucao_id, tentativa, ordem, acao, status, detalhe, erro)
  select e.id, e.tentativas, (p->>'ordem')::int, p->>'acao', p->>'status', coalesce(p->'detalhe', '{}'::jsonb), p->>'erro'
    from jsonb_array_elements(v_passos) p;

  if v_status = 'ok' then
    update public.tarefa_robo_execucoes
       set status = 'ok', tentativas = e.tentativas, ultimo_erro = null, terminada_em = now()
     where id = e.id;
    if e.tarefa_alerta_id is not null then
      update public.tarefas set status = 'done',
             resultado = coalesce(nullif(btrim(resultado), ''), 'O robô voltou a rodar e terminou em ' || now())
       where id = e.tarefa_alerta_id and status not in ('done', 'cancelled');
    end if;
    return 'ok';
  end if;

  if e.tentativas < 5 then
    update public.tarefa_robo_execucoes
       set status = 'erro', tentativas = e.tentativas, ultimo_erro = v_erro,
           proxima_em = p_agora + v_espera[e.tentativas]
     where id = e.id;
    return 'erro';
  end if;

  -- 5ª falha: morta. O coordenador do time recebe a tarefa de tratar (uma por execução).
  v_sla := (public.tarefas_config('robo_parado_sla_horas_uteis', '4'::jsonb) #>> '{}')::numeric;
  v_quem := public.tarefas_resolver_responsavel(
    jsonb_build_object('tipo', 'papel',
                       'papel', public.tarefas_config('papel_coordenador', '"coordenador"'::jsonb) #>> '{}',
                       'departamento_id', coalesce(t.time_id, (select q.time_id from public.tarefa_quadros q where q.id = rb.quadro_id))),
    '{}'::jsonb, t.time_id);
  insert into public.tarefas (
    sistema, tipo, titulo, descricao, responsavel_id, responsavel_origem, time_id, status, prioridade,
    prazo, sla_horas_uteis, ref_tipo, ref_id, chave_idempotencia
  ) values (
    rb.sistema, 'robo_parado',
    left('Tratar robô parado: ' || rb.nome, 200),
    'O robô "' || rb.nome || '" falhou 5 vezes na tarefa "' || t.titulo || '" (' || t.id || '). Último erro: '
      || coalesce(v_erro, '?') || '. A tarefa ficou onde estava. Corrija a causa e reprocesse a execução ' || e.id || '.',
    nullif(v_quem->>'colaborador_id', '')::uuid,
    case when v_quem->>'colaborador_id' is not null then 'papel' else 'fila' end,
    coalesce(t.time_id, (select q.time_id from public.tarefa_quadros q where q.id = rb.quadro_id)),
    'todo', 'high', public.tarefas_prazo_horas_uteis(now(), v_sla), v_sla, 'tarefa', t.id, 'robo_parado:' || e.id
  )
  on conflict (chave_idempotencia) where chave_idempotencia is not null do nothing
  returning id into v_alerta;
  update public.tarefa_robo_execucoes
     set status = 'morta', tentativas = e.tentativas, ultimo_erro = v_erro, terminada_em = now(),
         tarefa_alerta_id = coalesce(v_alerta, tarefa_alerta_id)
   where id = e.id;
  return 'morta';
end;
$function$
