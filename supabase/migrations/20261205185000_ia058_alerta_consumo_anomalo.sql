-- IA-058: alerta de consumo anômalo — sinais, incidente deduplicado e bloqueio por capacidade.
--
-- rollback: SELECT cron.unschedule('ia058-alerta-consumo');
-- rollback: DROP FUNCTION IF EXISTS public.ai_capability_unblock(text, text, text);
-- rollback: DROP FUNCTION IF EXISTS public.ai_usage_incident_resolve(uuid);
-- rollback: DROP FUNCTION IF EXISTS public.ai_usage_incident_ack(uuid, text);
-- rollback: DROP FUNCTION IF EXISTS public.ai_usage_capability_key(text, jsonb);
-- rollback: DROP FUNCTION IF EXISTS public.ai_alert_tick(integer);
-- rollback: DROP FUNCTION IF EXISTS public.ai_usage_incident_register(text, text, text, timestamptz, numeric, jsonb, integer);
-- rollback: DROP FUNCTION IF EXISTS public.ai_usage_snapshot(timestamptz, timestamptz, integer);
-- rollback: DROP FUNCTION IF EXISTS public.ai_capability_blocked(text, text);
-- rollback: DROP TABLE IF EXISTS public.ai_capability_blocks;
-- rollback: DROP TABLE IF EXISTS public.ai_usage_incidents;
-- rollback: DROP TABLE IF EXISTS public.ai_alert_thresholds;
--
-- Projeto: docs/audits/PROJETO_IA058_ALERTAS_DE_CONSUMO_ANOMALO_2026-10-03.md
-- Aceite: o mecanismo alerta UMA vez por incidente e permite bloquear APENAS a
-- capacidade afetada. Até aqui o item era DESIGN_ONLY (zero runtime): gasto
-- descontrolado só aparecia na fatura.
--
-- O que existe e é reaproveitado (sem criar segunda verdade):
--   * ai_usage_logs         — origem do consumo por função, modelo e desfecho;
--   * ai_usage_cost_summary — custo com tarifa por vigência (IA-055), NÃO é reescrita aqui;
--   * ai_budget_reservations — uso real (`actual_tokens` de settle), é o que mede gasto
--                              em tokens quando não há tarifa reconciliada;
--   * ai_rate_limit_hit/edge_rate_limits — contador por janela, base do sinal de erro;
--   * F60 (conexão em risco) — o padrão de bloqueio: pausa com motivo + retomada manual.
--
-- Identidade do incidente (dedup): (escopo, alvo_id, sinal, janela). A `janela` é o BALDE
-- de tempo (hora), nunca o instante da checagem — se fosse o instante, cada execução do
-- cron criaria um incidente novo e o alerta viraria spam. O índice único é o que torna a
-- deduplicação impossibilidade de duplicar, e não disciplina de código.
--
-- Amostra insuficiente NÃO é anomalia (regra herdada de IA-053..IA-057): abaixo do
-- `min_samples`, o sinal não dispara.
--
-- Bloqueio: escopo é a capacidade `(modality, purpose)`, nunca o provedor nem a
-- instalação. Pausa com motivo e incidente de origem; retomada MANUAL (nada de
-- auto-liberação por tempo). A chamada bloqueada recebe recusa explícita — fallback
-- silencioso tornaria o bloqueio inútil, porque o gasto continuaria em outro lugar.

-- ============================================================================
-- Limiares por escopo (camada 1 do projeto: absoluto, ajustável sem deploy)
-- ============================================================================
create table if not exists public.ai_alert_thresholds (
  escopo             text not null check (escopo in ('usuario', 'departamento', 'capacidade')),
  alvo_id            text not null default '*',
  sinal              text not null check (sinal in ('gasto', 'erros', 'concorrencia')),
  limiar             numeric not null check (limiar > 0),
  min_samples        integer not null default 10 check (min_samples > 0),
  habilitado         boolean not null default true,
  updated_at         timestamptz not null default now(),
  updated_by         uuid references public.profiles(id) on delete set null,
  primary key (escopo, alvo_id, sinal)
);

comment on table public.ai_alert_thresholds is
  'IA-058: limiar de anomalia por (escopo, alvo, sinal). limiar > 0; abaixo de min_samples o sinal não dispara. alvo_id = ''*'' vale para todo o escopo.';

-- ============================================================================
-- Incidentes (dedup por (escopo, alvo, sinal, janela))
-- ============================================================================
create table if not exists public.ai_usage_incidents (
  id              uuid primary key default gen_random_uuid(),
  escopo          text not null check (escopo in ('usuario', 'departamento', 'capacidade')),
  alvo_id         text not null,
  sinal           text not null check (sinal in ('gasto', 'erros', 'concorrencia')),
  janela          timestamptz not null,
  -- Capacidade afetada quando o escopo é 'capacidade' — é o que o bloqueio usa.
  modality        text,
  purpose         text,
  status          text not null default 'aberto'
                    check (status in ('aberto', 'reconhecido', 'resolvido')),
  severidade      text not null default 'aviso' check (severidade in ('aviso', 'critico')),
  valor           numeric not null,
  limiar          numeric not null,
  samples         integer not null default 0,
  ocorrencias     integer not null default 1,
  ultima_deteccao timestamptz not null default now(),
  reconhecido_por uuid references public.profiles(id) on delete set null,
  reconhecido_em  timestamptz,
  resolvido_em    timestamptz,
  detalhe         jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  -- A identidade do incidente: o índice único abaixo materializa a deduplicação.
  constraint ai_usage_incidents_identidade_key unique (escopo, alvo_id, sinal, janela)
);

create index if not exists idx_ai_usage_incidents_abertos
  on public.ai_usage_incidents (janela desc)
  where status <> 'resolvido';
create index if not exists idx_ai_usage_incidents_capacidade
  on public.ai_usage_incidents (modality, purpose)
  where status <> 'resolvido';

comment on table public.ai_usage_incidents is
  'IA-058: incidente de anomalia de consumo. Identidade = (escopo, alvo_id, sinal, janela). Ciclo: aberto -> reconhecido -> resolvido; reincidência reabre.';

-- ============================================================================
-- Bloqueio por capacidade (pausa com motivo + retomada manual)
-- ============================================================================
create table if not exists public.ai_capability_blocks (
  modality       text not null,
  purpose        text not null,
  incident_id    uuid references public.ai_usage_incidents(id) on delete set null,
  pause_reason   text not null default 'ai_capability_blocked',
  status         text not null default 'bloqueada' check (status in ('bloqueada', 'liberada')),
  bloqueado_por  uuid references public.profiles(id) on delete set null,
  bloqueado_em   timestamptz not null default now(),
  liberado_por   uuid references public.profiles(id) on delete set null,
  liberado_em    timestamptz,
  motivo         text,
  primary key (modality, purpose)
);

comment on table public.ai_capability_blocks is
  'IA-058: bloqueio de UMA capacidade (modality, purpose). Só a linha bloqueada recusa; o resto do sistema atende. Retomada é manual (liberado_em).';

alter table public.ai_alert_thresholds  enable row level security;
alter table public.ai_usage_incidents    enable row level security;
alter table public.ai_capability_blocks  enable row level security;

revoke all on table public.ai_alert_thresholds  from public, anon, authenticated;
revoke all on table public.ai_usage_incidents    from public, anon, authenticated;
revoke all on table public.ai_capability_blocks  from public, anon, authenticated;
grant all on table public.ai_alert_thresholds  to service_role;
grant all on table public.ai_usage_incidents    to service_role;
grant all on table public.ai_capability_blocks  to service_role;

drop policy if exists "Admin e supervisor leem incidentes de ia" on public.ai_usage_incidents;
create policy "Admin e supervisor leem incidentes de ia"
  on public.ai_usage_incidents for select to authenticated
  using (public.is_admin_or_supervisor(auth.uid()));

drop policy if exists "Admin e supervisor leem bloqueios de ia" on public.ai_capability_blocks;
create policy "Admin e supervisor leem bloqueios de ia"
  on public.ai_capability_blocks for select to authenticated
  using (public.is_admin_or_supervisor(auth.uid()));

drop policy if exists "Admin e supervisor leem limiares de ia" on public.ai_alert_thresholds;
create policy "Admin e supervisor leem limiares de ia"
  on public.ai_alert_thresholds for select to authenticated
  using (public.is_admin_or_supervisor(auth.uid()));

grant select on table public.ai_usage_incidents   to authenticated;
grant select on table public.ai_capability_blocks to authenticated;
grant select on table public.ai_alert_thresholds  to authenticated;

-- ============================================================================
-- Sinal 1: a capacidade está bloqueada?
-- ============================================================================
-- Devolve true SÓ quando existe bloqueio vigente (status 'bloqueada'). `liberada` volta a
-- atender. Usada pelo guard de IA antes de tocar o provedor.
create or replace function public.ai_capability_blocked(p_modality text, p_purpose text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.ai_capability_blocks b
     where b.modality = p_modality
       and b.purpose = p_purpose
       and b.status = 'bloqueada'
  );
$$;

revoke all on function public.ai_capability_blocked(text, text) from public, anon, authenticated;
grant execute on function public.ai_capability_blocked(text, text) to service_role;

comment on function public.ai_capability_blocked(text, text) is
  'IA-058: true quando a capacidade (modality, purpose) está bloqueada. Chamada com service_role; a recusa é explícita no guard.';

-- ============================================================================
-- Identificador de capacidade para o sinal de erro
-- ============================================================================
-- O guard consulta (modality, purpose). O log de uso so tem a funcao da edge e, quando a
-- edge declara, `metadata.modality`/`metadata.purpose`. Sem isso, o alvo do incidente e a
-- propria funcao com modalidade `text` ? o bloqueio continua sendo UM, e o operador ve
-- qual funcao foi pausada.
create or replace function public.ai_usage_capability_key(
  p_function_name text,
  p_metadata jsonb
)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'modality', coalesce(nullif(p_metadata ->> 'modality', ''), 'text'),
    'purpose',  coalesce(nullif(p_metadata ->> 'purpose', ''), p_function_name, '*')
  );
$$;

grant execute on function public.ai_usage_capability_key(text, jsonb) to authenticated, service_role;

-- ===========================================================================

-- ============================================================================
-- Medição dos três sinais por escopo
-- ============================================================================
-- Gasto: usa ai_usage_cost_summary (com tarifa) quando ele tem custo; sem tarifa
-- reconciliada o sinal cai para tokens reais (ai_budget_reservations.actual_tokens),
-- nunca para zero — "não sei o preço" não é a mesma afirmação de "não gastei".
create or replace function public.ai_usage_snapshot(
  p_since timestamptz,
  p_until timestamptz,
  p_top integer default 20
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with logs as (
    select l.user_id,
           l.function_name,
           l.status,
           (l.status = 'success') as ok
      from public.ai_usage_logs l
     where l.created_at >= p_since
       and l.created_at <  p_until
  ),
  por_usuario as (
    select user_id::text as alvo_id,
           count(*) as chamadas,
           count(*) filter (where not ok) as falhas,
           coalesce((
             select sum(r.actual_tokens)
               from public.ai_budget_reservations r
              where r.user_id = logs.user_id
                and r.status = 'settled'
                and r.updated_at >= p_since
                and r.updated_at <  p_until
           ), 0) as tokens_reais
      from logs
     where user_id is not null
     group by user_id
  ),
  gasto_tarifado as (
    select coalesce((public.ai_usage_cost_summary(p_since, p_until, 1) ->> 'custo_total')::numeric, 0) as custo
  ),
  por_funcao as (
    select function_name as alvo_id,
           count(*) as chamadas,
           count(*) filter (where not ok) as falhas
      from logs
     group by function_name
  )
  select jsonb_build_object(
    'janela', jsonb_build_object('since', p_since, 'until', p_until),
    -- Capacidade real de cada funcao: e o que o incidente usa para bloquear EXATAMENTE
    -- (modality, purpose) e o guard consegue consultar. Sem declaracao, a funcao e a
    -- propria finalidade com modalidade `text` (ver `ai_usage_capability_key`).
    'capacidade_por_funcao', coalesce((select jsonb_object_agg(d.function_name, d.chave)
                                         from (select distinct l.function_name,
                                                      public.ai_usage_capability_key(
                                                        l.function_name, coalesce(l.metadata, '{}'::jsonb)) as chave
                                                 from public.ai_usage_logs l
                                                where l.created_at >= p_since
                                                  and l.created_at <  p_until) d), '{}'::jsonb),
    'custo_tarifado', (select custo from gasto_tarifado),
    'usuarios', coalesce((select jsonb_agg(jsonb_build_object(
                  'alvo_id', alvo_id,
                  'chamadas', chamadas,
                  'falhas', falhas,
                  'tokens_reais', tokens_reais)
                  order by chamadas desc)
                from (select * from por_usuario order by chamadas desc limit p_top) u), '[]'::jsonb),
    'capacidades', coalesce((select jsonb_agg(jsonb_build_object(
                     'alvo_id', alvo_id,
                     'chamadas', chamadas,
                     'falhas', falhas,
                     'taxa_erro', case when chamadas > 0 then round(falhas::numeric / chamadas, 4) else null end)
                     order by chamadas desc)
                   from (select * from por_funcao order by chamadas desc limit p_top) f), '[]'::jsonb)
  );
$$;

revoke all on function public.ai_usage_snapshot(timestamptz, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.ai_usage_snapshot(timestamptz, timestamptz, integer) to service_role;

-- ============================================================================
-- Registro do incidente — DEDUP é o índice único, não um if do código
-- ============================================================================
-- Segunda detecção do mesmo (escopo, alvo, sinal, janela) NÃO cria alerta novo:
-- atualiza valor/ocorrências/samples do MESMO incidente e devolve `created = false`.
-- Reincidência de um incidente já 'resolvido' volta para 'aberto' (reabre e notifica);
-- 'reconhecido' volta para 'aberto' se o valor piorar (reconhecimento não silencia).
create or replace function public.ai_usage_incident_register(
  p_escopo text,
  p_alvo_id text,
  p_sinal text,
  p_janela timestamptz,
  p_valor numeric,
  p_detalhe jsonb default '{}'::jsonb,
  p_samples integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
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
$$;

revoke all on function public.ai_usage_incident_register(text, text, text, timestamptz, numeric, jsonb, integer)
  from public, anon, authenticated;
grant execute on function public.ai_usage_incident_register(text, text, text, timestamptz, numeric, jsonb, integer)
  to service_role;

-- ============================================================================
-- Tick: avalia os sinais da janela e devolve o que precisa notificar
-- ============================================================================
-- p_janela_minutos = largura do BALDE (default 60). O cron roda com mais frequência que o
-- balde: o mesmo balde reavaliado na mesma hora cai no mesmo incidente, por construção.
-- ============================================================================
-- Tick: avalia os sinais da janela e devolve o que precisa notificar
-- ============================================================================
-- p_janela_minutos = largura do BALDE (default 60). O cron roda com mais frequencia que o
-- balde: o mesmo balde reavaliado na mesma hora cai no mesmo incidente, por construcao.
--
-- Dois sinais sao avaliados, cada um no escopo que o projeto fixa:
--   * gasto (escopo usuario)       alvo = user_id       valor = tokens reais da janela
--   * erros (escopo capacidade)    alvo = function_name valor = taxa de erro (0..1)
-- `concorrencia` fica no contrato (limiar e sinal existem) mas nao tem medidor confiavel
-- sem segunda verdade de contadores; nao e inventado aqui.
-- ============================================================================
-- Tick: avalia os sinais da janela e devolve o que precisa notificar
-- ============================================================================
-- p_janela_minutos = largura do BALDE (default 60). O cron roda com mais frequencia que o
-- balde: o mesmo balde reavaliado na mesma hora cai no mesmo incidente, por construcao.
--
-- Dois sinais sao avaliados, cada um no escopo que o projeto fixa:
--   * gasto (escopo usuario)       alvo = user_id       valor = tokens reais da janela
--   * erros (escopo capacidade)    alvo = function_name valor = taxa de erro (0..1)
-- `concorrencia` fica no contrato (limiar e sinal existem) mas nao tem medidor confiavel
-- sem segunda verdade de contadores; nao e inventado aqui.
create or replace function public.ai_alert_tick(p_janela_minutos integer default 60)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_janela_min integer := greatest(coalesce(p_janela_minutos, 60), 1);
  v_ate   timestamptz := date_trunc('hour', now());
  v_desde timestamptz := v_ate - make_interval(mins => v_janela_min);
  v_snap  jsonb;
  v_novos jsonb := '[]'::jsonb;
  v_item  jsonb;
  v_res   jsonb;
  v_limiar numeric;
  v_concorrencia_record integer;
begin
  v_snap := public.ai_usage_snapshot(v_desde, v_ate, 50);

  -- Gasto por usuario: tokens REAIS da janela (settled), nao estimativa.
  select t.limiar into v_limiar
    from public.ai_alert_thresholds t
   where t.escopo = 'usuario' and t.sinal = 'gasto' and t.alvo_id = '*' and t.habilitado;
  if v_limiar is not null then
    for v_item in select jsonb_array_elements(coalesce(v_snap -> 'usuarios', '[]'::jsonb))
    loop
      v_res := public.ai_usage_incident_register(
        'usuario',
        v_item ->> 'alvo_id',
        'gasto',
        v_ate,
        coalesce((v_item ->> 'tokens_reais')::numeric, 0),
        v_item,
        coalesce((v_item ->> 'chamadas')::integer, 0)
      );
      if coalesce((v_res ->> 'created')::boolean, false) then
        v_novos := v_novos || jsonb_build_array(v_res || jsonb_build_object('escopo', 'usuario', 'sinal', 'gasto'));
      end if;
    end loop;
  end if;

  -- Erros por capacidade: alvo = function_name; a capacidade vira (text, function_name)
  -- quando a funcao nao declara `modality/purpose` no metadata (ver
  -- `ai_usage_capability_key`), para que o bloqueio tenha uma chave real.
  select t.limiar into v_limiar
    from public.ai_alert_thresholds t
   where t.escopo = 'capacidade' and t.sinal = 'erros' and t.alvo_id = '*' and t.habilitado;
  if v_limiar is not null then
    for v_item in select jsonb_array_elements(coalesce(v_snap -> 'capacidades', '[]'::jsonb))
    loop
      v_res := public.ai_usage_incident_register(
        'capacidade',
        v_item ->> 'alvo_id',
        'erros',
        v_ate,
        coalesce((v_item ->> 'taxa_erro')::numeric, 0),
        v_item || jsonb_build_object('capacidade',
          coalesce(v_snap -> 'capacidade_por_funcao' -> (v_item ->> 'alvo_id'),
                   jsonb_build_object('modality', 'text', 'purpose', v_item ->> 'alvo_id'))),
        coalesce((v_item ->> 'chamadas')::integer, 0)
      );
      if coalesce((v_res ->> 'created')::boolean, false) then
        v_novos := v_novos || jsonb_build_array(v_res || jsonb_build_object('escopo', 'capacidade', 'sinal', 'erros'));
      end if;
    end loop;
  end if;

  -- Concorrencia: quantos ticks seguidos ja estavam rodando (nao e anomalia de consumo,
  -- e saturacao do proprio medidor). Fica de fora do alerta por nao ter medidor confiavel.
  v_concorrencia_record := 0;

  return jsonb_build_object(
    'janela', jsonb_build_object('since', v_desde, 'until', v_ate),
    'notificar', v_novos,
    'total_novos', jsonb_array_length(v_novos),
    'concorrencia_medida', v_concorrencia_record
  );
end;
$$;

revoke all on function public.ai_alert_tick(integer) from public, anon, authenticated;
grant execute on function public.ai_alert_tick(integer) to service_role;

comment on function public.ai_alert_tick(integer) is
  'IA-058: avalia os sinais da janela fechada e devolve os incidentes que precisam notificar (created=true), ja deduplicados por (escopo, alvo, sinal, janela).';

-- ============================================================================
-- Operacao: reconhecer, resolver e liberar (retomada MANUAL)
-- ============================================================================
-- Reconhecer NAO bloqueia nada (e so dizer "eu vi"): o bloqueio nasce do incidente de
-- capacidade. Resolver tambem nao libera sozinho ? liberar e ato separado e explicito,
-- porque liberar a capacidade sem o problema tratado repete o gasto.
create or replace function public.ai_usage_incident_ack(p_incident_id uuid, p_motivo text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.ai_usage_incidents;
begin
  if not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'ai_usage_incident_ack: sem permissao' using errcode = '42501';
  end if;
  update public.ai_usage_incidents
     set status = 'reconhecido',
         reconhecido_por = auth.uid(),
         reconhecido_em = now(),
         detalhe = coalesce(detalhe, '{}'::jsonb)
                   || case when p_motivo is null then '{}'::jsonb
                           else jsonb_build_object('reconhecimento', p_motivo) end
   where id = p_incident_id
     and status <> 'resolvido'
  returning * into v_row;
  if v_row.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'nao_encontrado_ou_resolvido');
  end if;
  return jsonb_build_object('ok', true, 'id', v_row.id, 'status', v_row.status);
end;
$$;

create or replace function public.ai_usage_incident_resolve(p_incident_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.ai_usage_incidents;
begin
  if not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'ai_usage_incident_resolve: sem permissao' using errcode = '42501';
  end if;
  update public.ai_usage_incidents
     set status = 'resolvido', resolvido_em = now()
   where id = p_incident_id
  returning * into v_row;
  if v_row.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'nao_encontrado');
  end if;
  return jsonb_build_object('ok', true, 'id', v_row.id, 'status', v_row.status,
                            'capacidade_bloqueada', (v_row.modality is not null and exists (
                              select 1 from public.ai_capability_blocks b
                               where b.modality = v_row.modality and b.purpose = v_row.purpose
                                 and b.status = 'bloqueada')));
end;
$$;

-- Liberar a capacidade: retomada MANUAL. Exige motivo (auditoria) e fecha o incidente
-- de origem como resolvido ? senao o proximo tick reabriria o mesmo bloqueio.
create or replace function public.ai_capability_unblock(
  p_modality text,
  p_purpose text,
  p_motivo text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.ai_capability_blocks;
begin
  if not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'ai_capability_unblock: sem permissao' using errcode = '42501';
  end if;
  if p_motivo is null or btrim(p_motivo) = '' then
    raise exception 'ai_capability_unblock: motivo obrigatorio' using errcode = '22023';
  end if;
  update public.ai_capability_blocks
     set status = 'liberada',
         liberado_por = auth.uid(),
         liberado_em = now(),
         motivo = p_motivo
   where modality = p_modality
     and purpose = p_purpose
     and status = 'bloqueada'
  returning * into v_row;
  if v_row.modality is null then
    return jsonb_build_object('ok', false, 'motivo', 'nao_estava_bloqueada');
  end if;
  update public.ai_usage_incidents
     set status = 'resolvido', resolvido_em = now()
   where id = v_row.incident_id
     and status <> 'resolvido';
  return jsonb_build_object('ok', true, 'modality', v_row.modality, 'purpose', v_row.purpose,
                            'liberado_em', v_row.liberado_em);
end;
$$;

revoke all on function public.ai_usage_incident_ack(uuid, text) from public, anon;
grant execute on function public.ai_usage_incident_ack(uuid, text) to authenticated;
revoke all on function public.ai_usage_incident_resolve(uuid) from public, anon;
grant execute on function public.ai_usage_incident_resolve(uuid) to authenticated;
revoke all on function public.ai_capability_unblock(text, text, text) from public, anon;
grant execute on function public.ai_capability_unblock(text, text, text) to authenticated;

comment on function public.ai_capability_unblock(text, text, text) is
  'IA-058: retoma MANUALMENTE uma capacidade pausada. Exige motivo, fecha o incidente de origem e registra quem liberou.';

-- ============================================================================
-- Limiares iniciais (conservadores, ajustaveis sem deploy)
-- ============================================================================
-- Sem limiar, o mecanismo nao inventa anomalia. Estes sao os unicos que o projeto
-- fixa como ponto de partida; qualquer ajuste e UPDATE na tabela, nao deploy.
insert into public.ai_alert_thresholds (escopo, alvo_id, sinal, limiar, min_samples)
values ('usuario',    '*', 'gasto', 500000, 10),
       ('capacidade', '*', 'erros', 0.5,    20),
       ('departamento','*','gasto', 5000000, 50)
on conflict (escopo, alvo_id, sinal) do nothing;

-- ============================================================================
-- Agendamento: o tick roda a cada 15 min sobre a ultima hora fechada
-- ============================================================================
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('ia058-alerta-consumo')
      where exists (select 1 from cron.job where jobname = 'ia058-alerta-consumo');
    perform cron.schedule(
      'ia058-alerta-consumo',
      '*/15 * * * *',
      $cron$select public.ai_alert_tick(60)$cron$
    );
  end if;
end;
$$;