CREATE OR REPLACE FUNCTION public.tarefas_abrir_papel_vago(p_papel text, p_escopo text, p_sistema_papel text, p_sistema text, p_time_id text, p_evento_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id     uuid;
  v_coord  text := public.tarefas_config('papel_coordenador', '"coordenador"'::jsonb) #>> '{}';
  v_sla    numeric := (public.tarefas_config('papel_vago_sla_horas_uteis', '4'::jsonb) #>> '{}')::numeric;
  v_resp   jsonb := '{}'::jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('promo_tarefas:papel_vago:' || p_escopo || ':' || p_papel, 0));
  -- Vaga cuja tarefa alguém já fechou (cancelou) não segura a próxima.
  update public.tarefa_papeis_vagos pv set fechada_em = now()
   where pv.papel = p_papel and pv.escopo = p_escopo and pv.fechada_em is null
     and exists (select 1 from public.tarefas t where t.id = pv.tarefa_id and t.status in ('done', 'cancelled'));
  select pv.tarefa_id into v_id from public.tarefa_papeis_vagos pv
   where pv.papel = p_papel and pv.escopo = p_escopo and pv.fechada_em is null;
  if v_id is not null then
    return v_id;
  end if;

  if v_coord is not null and v_coord <> p_papel then
    v_resp := public.tarefas_resolver_responsavel(
      jsonb_build_object('tipo', 'papel', 'papel', v_coord, 'departamento_id', p_time_id), '{}'::jsonb, p_time_id);
  end if;
  insert into public.tarefas (
    sistema, tipo, titulo, descricao, responsavel_id, responsavel_origem, time_id, status, prioridade,
    prazo, sla_horas_uteis, origem_evento_id, conclusao, evento_conclusao, chave_idempotencia
  ) values (
    p_sistema, 'papel_vago',
    'Papel ' || p_papel || ' sem ocupante: definir responsável',
    'Uma regra ou robô pediu o papel ' || p_papel
      || case when p_escopo <> '*' then ' do time ' || p_escopo else '' end
      || ' e ninguém disponível o ocupa. A tarefa ficou na fila do time. Esta fecha sozinha quando o papel'
      || ' ganhar ocupante (acesso.provisionar ou colaborador.atualizado).',
    nullif(v_resp->>'colaborador_id', '')::uuid,
    case when v_resp ? 'colaborador_id' and v_resp->>'colaborador_id' is not null then 'papel' else 'fila' end,
    p_time_id, 'todo', 'high',
    public.tarefas_prazo_horas_uteis(now(), v_sla), v_sla, p_evento_id,
    'por_evento', 'acesso.provisionar',
    'papel_vago:' || p_escopo || ':' || p_papel || ':' || coalesce(p_evento_id::text, gen_random_uuid()::text)
  )
  on conflict (chave_idempotencia) where chave_idempotencia is not null do nothing
  returning id into v_id;
  if v_id is not null then
    insert into public.tarefa_papeis_vagos (tarefa_id, papel, escopo, sistema) values (v_id, p_papel, p_escopo, p_sistema_papel);
  end if;
  return v_id;
end;
$function$
