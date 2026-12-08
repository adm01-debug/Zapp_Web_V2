CREATE OR REPLACE FUNCTION public.ai_usage_incident_register(p_escopo text, p_alvo_id text, p_sinal text, p_janela timestamp with time zone, p_valor numeric, p_detalhe jsonb DEFAULT '{}'::jsonb, p_samples integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_limiar numeric;
  v_min integer;
  v_row public.ai_usage_incidents;
  v_criado boolean := false;
  v_reaberto boolean := false;
  v_status_anterior text;
  v_estava_fechado boolean := false;
  v_modality text;
  v_purpose text;
begin
  if p_escopo is null or p_escopo not in ('usuario', 'departamento', 'capacidade') then
    raise exception 'ai_usage_incident_register: escopo invalido' using errcode = '22023';
  end if;
  if p_sinal is null or p_sinal not in ('gasto', 'erros', 'concorrencia') then
    raise exception 'ai_usage_incident_register: sinal invalido' using errcode = '22023';
  end if;
  if p_alvo_id is null or btrim(p_alvo_id) = '' then
    raise exception 'ai_usage_incident_register: alvo_id obrigatorio' using errcode = '22023';
  end if;
  if p_janela is null then
    raise exception 'ai_usage_incident_register: janela obrigatoria' using errcode = '22023';
  end if;
  if p_valor is null then
    raise exception 'ai_usage_incident_register: valor obrigatorio' using errcode = '22023';
  end if;

  -- Limiar do alvo; sem linha específica, vale a linha de escopo ('*').
  select t.limiar, t.min_samples
    into v_limiar, v_min
    from public.ai_alert_thresholds t
   where t.escopo = p_escopo
     and t.sinal = p_sinal
     and t.habilitado
     and t.alvo_id in (p_alvo_id, '*')
   order by (t.alvo_id = p_alvo_id) desc
   limit 1;

  -- Capacidade: o alvo do incidente e o NOME DA FUNCAO (o que o log sabe), mas o bloqueio
  -- tem de pausar (modality, purpose) — a chave que o guard consulta. O tick manda a chave
  -- resolvida em `detalhe.capacidade`; sem ela, a funcao vira a propria finalidade.
  if p_escopo = 'capacidade' then
    if p_detalhe ? 'capacidade' then
      v_modality := nullif(p_detalhe -> 'capacidade' ->> 'modality', '');
      v_purpose  := nullif(p_detalhe -> 'capacidade' ->> 'purpose', '');
    else
      v_modality := 'text';
      v_purpose  := p_alvo_id;
    end if;
  end if;

  -- Sem limiar configurado, não há anomalia declarada: o mecanismo não inventa teto.
  if v_limiar is null then
    return jsonb_build_object('created', false, 'motivo', 'sem_limiar', 'incident_id', null);
  end if;

  -- Amostra insuficiente não é anomalia (IA-053..057), nem valor abaixo do limiar.
  if coalesce(p_samples, 0) < v_min then
    return jsonb_build_object('created', false, 'motivo', 'amostra_insuficiente',
                              'amostra', p_samples, 'minimo', v_min, 'incident_id', null);
  end if;
  if p_valor <= v_limiar then
    return jsonb_build_object('created', false, 'motivo', 'abaixo_do_limiar',
                              'valor', p_valor, 'limiar', v_limiar, 'incident_id', null);
  end if;

  -- Status antes da detecção: é o que diz se a reabertura foi um evento real
  -- (estava resolvido/reconhecido e voltou a disparar) ou só a reavaliação do mesmo
  -- incidente aberto — o segundo caso NÃO notifica de novo.
  select i.status into v_status_anterior
    from public.ai_usage_incidents i
   where i.escopo = p_escopo and i.alvo_id = p_alvo_id
     and i.sinal = p_sinal and i.janela = p_janela;
  v_estava_fechado := v_status_anterior is not null and v_status_anterior <> 'aberto';

  insert into public.ai_usage_incidents as i
    (escopo, alvo_id, sinal, janela, modality, purpose, valor, limiar, samples, detalhe)
  values (
    p_escopo, p_alvo_id, p_sinal, p_janela,
    v_modality,
    v_purpose,
    p_valor, v_limiar, coalesce(p_samples, 0), coalesce(p_detalhe, '{}'::jsonb))
  on conflict (escopo, alvo_id, sinal, janela) do update
    -- A ordem importa: `status` e `valor` são calculados ANTES de `valor` ser sobrescrito
    -- (o SET enxerga a linha antiga em `i`, não o que a instrução já gravou) — se a
    -- comparação viesse depois, o `greatest` já teria apagado a piora que reabre.
    set valor           = greatest(i.valor, excluded.valor),
        status          = case
                            when i.status = 'resolvido' then 'aberto'
                            when i.status = 'reconhecido' and excluded.valor > i.valor then 'aberto'
                            else i.status
                          end,
        resolvido_em    = case when i.status = 'resolvido' then null else i.resolvido_em end,
        limiar          = excluded.limiar,
        samples         = excluded.samples,
        ocorrencias     = i.ocorrencias + 1,
        ultima_deteccao = now(),
        detalhe         = i.detalhe || excluded.detalhe
  returning i.* into v_row;

  -- `RETURNING` devolve a linha ATUAL (o `SET` enxerga a antiga em `i`, não o contrário),
  -- mas reler garante o estado final do commit, inclusive em conflito resolvido por outro
  -- caminho.
  select * into v_row from public.ai_usage_incidents where id = v_row.id;

  -- A primeira inserção deixa ocorrencias = 1 sem ter passado pelo DO UPDATE; a segunda
  -- detecção já sobe para 2 — é o que separa "criado agora" de "já existia". Incidente
  -- que já estava aberto é reincidência, não notificação nova (o aceite é UMA por
  -- incidente): só conta como notificável o nascimento ou a reabertura.
  v_criado := v_row.ocorrencias = 1;
  v_reaberto := (not v_criado) and v_row.status = 'aberto' and v_estava_fechado;

  -- O bloqueio por capacidade nasce do incidente: mesmo motivo, mesmo escopo do F60.
  if v_criado and p_escopo = 'capacidade' and v_row.modality is not null and v_row.purpose is not null then
    insert into public.ai_capability_blocks as b
      (modality, purpose, incident_id, pause_reason, status, motivo)
    values (v_row.modality, v_row.purpose, v_row.id, 'ai_capability_blocked', 'bloqueada',
            format('Consumo anômalo de %s (%s = %s, limiar %s)', p_sinal, p_sinal, p_valor, v_limiar))
    on conflict (modality, purpose) do update
      set incident_id  = excluded.incident_id,
          pause_reason = excluded.pause_reason,
          status       = 'bloqueada',
          bloqueado_em = now(),
          liberado_em  = null,
          liberado_por = null,
          motivo       = excluded.motivo
      where b.status = 'liberada';
  end if;

  return jsonb_build_object(
    'created', v_criado or v_reaberto,
    'novo', v_criado,
    'incident_id', v_row.id,
    'status', v_row.status,
    'reaberto', v_reaberto,
    'ocorrencias', v_row.ocorrencias,
    'valor', v_row.valor,
    'limiar', v_row.limiar
  );
end;
$function$
