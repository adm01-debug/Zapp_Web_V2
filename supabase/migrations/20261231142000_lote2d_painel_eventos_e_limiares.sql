-- =====================================================================
-- Lote 2D do resgate do PR 4718: painel de eventos da operacao e painel
-- de limiares de IA/ops. Rotinas de leitura e acao para admin/supervisor.
-- Nao ha troca de rotina da main nem tabela nova.
-- Desfazer: supabase/voltas/volta-20261231142000_lote2d_painel_eventos_e_limiares.sql
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

-- =============================================================================
-- Painel de operação da malha de eventos — leitura e ação para administrador
--
-- A malha (outbox, outbox_entregas, evento_inbox, evento_publicacao_falha,
-- evento_destinos, pode_fechar_sinais) roda desde 19/12 sem nenhuma tela: as
-- tabelas têm RLS habilitada sem policy (só `service_role` lê) e as rotinas de
-- operação — `eventos_reenfileirar`, `eventos_reprocessar_entrada`,
-- `eventos_republicar_sem_destino`, `eventos_reenviar_janela` — só têm EXECUTE
-- para `postgres`/`service_role`. Resultado: ninguém no app vê fila parada,
-- entrega morta ou evento sem destino, e a correção dependia de SQL manual.
--
-- Esta migration NÃO mexe em policy de tabela e NÃO muda nenhuma rotina
-- existente: acrescenta uma camada de RPCs `eventos_painel_*` (leitura) e
-- `eventos_admin_*` (ação), todas SECURITY DEFINER com guarda `is_admin` e
-- EXECUTE só para `authenticated`. As rotinas de ação delegam às existentes e
-- gravam trilha em `audit_logs`. Nenhum dado de conteúdo de mensagem é
-- devolvido; telefone sai mascarado.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Guarda comum: sessão + papel admin. Mensagens iguais às de `departments_overview`
-- (o front traduz 42501 por `describeAccessError`, sem ecoar nome de função).
-- -----------------------------------------------------------------------------
create or replace function public.eventos_painel_guarda()
returns void
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not public.is_admin(auth.uid()) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
end;
$$;

comment on function public.eventos_painel_guarda() is
  'Guarda de sessão e papel admin usada pelas RPCs eventos_painel_* / eventos_admin_*.';

-- -----------------------------------------------------------------------------
-- Leitura 1: saúde da fila por destino (view evento_fila_saude).
-- -----------------------------------------------------------------------------
create or replace function public.eventos_painel_fila()
returns table(
  destino        text,
  ativo          boolean,
  pendentes      bigint,
  com_erro       bigint,
  mortos         bigint,
  sem_destino    bigint,
  idade_minutos  numeric
)
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $$
begin
  perform public.eventos_painel_guarda();
  return query
    select f.destino, f.ativo, f.pendentes, f.com_erro, f.mortos, f.sem_destino, f.idade_minutos
      from public.evento_fila_saude f
     order by f.destino;
end;
$$;

comment on function public.eventos_painel_fila() is
  'Saúde da fila de eventos por destino, para a aba Eventos do Admin.';

-- -----------------------------------------------------------------------------
-- Leitura 2: entregas da fila. `p_status` null = tudo que não está entregue
-- (é o que interessa ao operador); `entregue` precisa ser pedido de propósito.
-- -----------------------------------------------------------------------------
create or replace function public.eventos_painel_entregas(
  p_status  text    default null,
  p_limite  integer default 50
)
returns table(
  evento_id             uuid,
  tipo                  text,
  destino               text,
  status                text,
  tentativas            integer,
  proxima_tentativa_em  timestamptz,
  reservado_em          timestamptz,
  entregue_em           timestamptz,
  ultimo_erro           text,
  ocorrido_em           timestamptz
)
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_limite integer := least(greatest(coalesce(p_limite, 50), 1), 200);
begin
  perform public.eventos_painel_guarda();
  return query
    select e.evento_id, o.tipo, e.destino, e.status, e.tentativas,
           e.proxima_tentativa_em, e.reservado_em, e.entregue_em,
           left(e.ultimo_erro, 300), o.ocorrido_em
      from public.outbox_entregas e
      left join public.outbox o on o.evento_id = e.evento_id
     where (p_status is null and e.status <> 'entregue')
        or (p_status is not null and e.status = p_status)
     order by coalesce(e.proxima_tentativa_em, o.ocorrido_em) desc nulls last
     limit v_limite;
end;
$$;

comment on function public.eventos_painel_entregas(text, integer) is
  'Entregas da fila de eventos (padrão: tudo que ainda não foi entregue).';

-- -----------------------------------------------------------------------------
-- Leitura 3: eventos recebidos de outros sistemas (inbox).
-- -----------------------------------------------------------------------------
create or replace function public.eventos_painel_entradas(
  p_limite integer default 50
)
returns table(
  evento_id      uuid,
  tipo           text,
  origem         text,
  ocorrido_em    timestamptz,
  recebido_em    timestamptz,
  processado_em  timestamptz
)
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_limite integer := least(greatest(coalesce(p_limite, 50), 1), 200);
begin
  perform public.eventos_painel_guarda();
  return query
    select i.evento_id, i.tipo, i.origem, i.ocorrido_em, i.recebido_em, i.processado_em
      from public.evento_inbox i
     order by i.recebido_em desc
     limit v_limite;
end;
$$;

comment on function public.eventos_painel_entradas(integer) is
  'Eventos recebidos de outros sistemas, com o carimbo de processamento.';

-- -----------------------------------------------------------------------------
-- Leitura 4: falhas de publicação (inclui `sem_destino`, que é o caso que a
-- rotina `eventos_republicar_sem_destino` conserta).
-- -----------------------------------------------------------------------------
create or replace function public.eventos_painel_falhas(
  p_limite integer default 50
)
returns table(
  id              bigint,
  evento_id       uuid,
  tipo            text,
  origem          text,
  motivo          text,
  chave_negocio   text,
  versao          integer,
  criado_em       timestamptz,
  republicado_em  timestamptz,
  tem_destino     boolean
)
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_limite integer := least(greatest(coalesce(p_limite, 50), 1), 200);
begin
  perform public.eventos_painel_guarda();
  return query
    select f.id, f.evento_id, f.tipo, f.origem, f.motivo, f.chave_negocio, f.versao,
           f.criado_em, f.republicado_em,
           exists (
             select 1 from public.evento_destinos d
              where d.ativo and (f.tipo = any (d.tipos) or '*' = any (d.tipos))
           ) as tem_destino
      from public.evento_publicacao_falha f
     order by f.id desc
     limit v_limite;
end;
$$;

comment on function public.eventos_painel_falhas(integer) is
  'Falhas de publicação de evento; tem_destino diz se já existe destino ativo para o tipo.';

-- -----------------------------------------------------------------------------
-- Leitura 5: sinais "pode fechar" (trilha do detector). Sem texto da mensagem e
-- com telefone mascarado — a tela é de operação da fila, não de leitura de conversa.
-- -----------------------------------------------------------------------------
create or replace function public.eventos_painel_sinais(
  p_limite integer default 50
)
returns table(
  id                 uuid,
  gatilho            text,
  status             text,
  motivo             text,
  evento_id          uuid,
  conversa_id        uuid,
  telefone_mascarado text,
  recebido_em        timestamptz,
  criado_em          timestamptz
)
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_limite integer := least(greatest(coalesce(p_limite, 50), 1), 200);
begin
  perform public.eventos_painel_guarda();
  return query
    select s.id, s.gatilho, s.status, s.motivo, s.evento_id, s.conversa_id,
           case
             when s.telefone is null then null
             when length(s.telefone) <= 4 then repeat('•', length(s.telefone))
             else repeat('•', length(s.telefone) - 4) || right(s.telefone, 4)
           end as telefone_mascarado,
           s.recebido_em, s.criado_em
      from public.pode_fechar_sinais s
     order by s.criado_em desc
     limit v_limite;
end;
$$;

comment on function public.eventos_painel_sinais(integer) is
  'Trilha dos sinais "pode fechar": status, motivo e evento publicado (sem texto, telefone mascarado).';

-- -----------------------------------------------------------------------------
-- Ação 1: reenfileirar as entregas em erro/morto de um evento.
-- -----------------------------------------------------------------------------
create or replace function public.eventos_admin_reenfileirar(
  p_evento_id uuid,
  p_destino   text default null
)
returns integer
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_n integer;
begin
  perform public.eventos_painel_guarda();
  if p_evento_id is null then
    raise exception 'evento_invalido' using errcode = '22023';
  end if;

  v_n := public.eventos_reenfileirar(p_evento_id, p_destino);

  insert into public.audit_logs (user_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'eventos_reenfileirar', 'evento', p_evento_id,
          jsonb_build_object('destino', p_destino, 'entregas', v_n));

  return v_n;
end;
$$;

comment on function public.eventos_admin_reenfileirar(uuid, text) is
  'Admin: devolve à fila as entregas em erro/morto de um evento. Trilha em audit_logs.';

-- -----------------------------------------------------------------------------
-- Ação 2: marcar um evento recebido para ser processado de novo.
-- -----------------------------------------------------------------------------
create or replace function public.eventos_admin_reprocessar_entrada(
  p_evento_id uuid
)
returns boolean
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_ok boolean;
begin
  perform public.eventos_painel_guarda();
  if p_evento_id is null then
    raise exception 'evento_invalido' using errcode = '22023';
  end if;

  v_ok := public.eventos_reprocessar_entrada(p_evento_id);

  insert into public.audit_logs (user_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'eventos_reprocessar_entrada', 'evento', p_evento_id,
          jsonb_build_object('reaberto', v_ok));

  return v_ok;
end;
$$;

comment on function public.eventos_admin_reprocessar_entrada(uuid) is
  'Admin: limpa o carimbo de processamento de um evento recebido. Trilha em audit_logs.';

-- -----------------------------------------------------------------------------
-- Ação 3: republicar as falhas `sem_destino` que hoje já têm destino ativo.
-- -----------------------------------------------------------------------------
create or replace function public.eventos_admin_republicar_sem_destino(
  p_tipo   text    default null,
  p_limite integer default 100
)
returns integer
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_limite integer := least(greatest(coalesce(p_limite, 100), 1), 500);
  v_n integer;
begin
  perform public.eventos_painel_guarda();

  v_n := public.eventos_republicar_sem_destino(p_tipo, v_limite);

  insert into public.audit_logs (user_id, action, entity_type, details)
  values (auth.uid(), 'eventos_republicar_sem_destino', 'evento',
          jsonb_build_object('tipo', p_tipo, 'limite', v_limite, 'republicados', v_n));

  return v_n;
end;
$$;

comment on function public.eventos_admin_republicar_sem_destino(text, integer) is
  'Admin: republica eventos que falharam por falta de destino e hoje já têm um ativo.';

-- -----------------------------------------------------------------------------
-- Ação 4: reenviar uma janela já entregue (reprocessamento do destino).
-- Janela limitada a 24 h: reenvio em massa é o jeito mais fácil de duplicar
-- efeito no sistema de destino, mesmo com idempotência por chave de negócio.
-- -----------------------------------------------------------------------------
create or replace function public.eventos_admin_reenviar_janela(
  p_destino text,
  p_de      timestamptz,
  p_ate     timestamptz
)
returns integer
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_n integer;
begin
  perform public.eventos_painel_guarda();
  if p_destino is null or p_de is null or p_ate is null or p_de > p_ate then
    raise exception 'janela_invalida' using errcode = '22023';
  end if;
  if p_ate - p_de > interval '24 hours' then
    raise exception 'janela_longa_demais' using errcode = '22023';
  end if;

  v_n := public.eventos_reenviar_janela(p_destino, p_de, p_ate);

  insert into public.audit_logs (user_id, action, entity_type, details)
  values (auth.uid(), 'eventos_reenviar_janela', 'evento',
          jsonb_build_object('destino', p_destino, 'de', p_de, 'ate', p_ate, 'entregas', v_n));

  return v_n;
end;
$$;

comment on function public.eventos_admin_reenviar_janela(text, timestamptz, timestamptz) is
  'Admin: reenvia as entregas já concluídas de um destino numa janela de no máximo 24 h.';

-- -----------------------------------------------------------------------------
-- Permissões: só `authenticated` (a guarda interna recusa quem não é admin).
-- `anon` nunca recebe EXECUTE; `public` é revogado para não herdar nada.
-- -----------------------------------------------------------------------------
revoke all on function public.eventos_painel_guarda() from public;
revoke all on function public.eventos_painel_fila() from public;
revoke all on function public.eventos_painel_entregas(text, integer) from public;
revoke all on function public.eventos_painel_entradas(integer) from public;
revoke all on function public.eventos_painel_falhas(integer) from public;
revoke all on function public.eventos_painel_sinais(integer) from public;
revoke all on function public.eventos_admin_reenfileirar(uuid, text) from public;
revoke all on function public.eventos_admin_reprocessar_entrada(uuid) from public;
revoke all on function public.eventos_admin_republicar_sem_destino(text, integer) from public;
revoke all on function public.eventos_admin_reenviar_janela(text, timestamptz, timestamptz) from public;

grant execute on function public.eventos_painel_fila() to authenticated;
grant execute on function public.eventos_painel_entregas(text, integer) to authenticated;
grant execute on function public.eventos_painel_entradas(integer) to authenticated;
grant execute on function public.eventos_painel_falhas(integer) to authenticated;
grant execute on function public.eventos_painel_sinais(integer) to authenticated;
grant execute on function public.eventos_admin_reenfileirar(uuid, text) to authenticated;
grant execute on function public.eventos_admin_reprocessar_entrada(uuid) to authenticated;
grant execute on function public.eventos_admin_republicar_sem_destino(text, integer) to authenticated;
grant execute on function public.eventos_admin_reenviar_janela(text, timestamptz, timestamptz) to authenticated;

-- painel de limiares de IA e ops --
-- =============================================================================
-- Painel de limiares de IA e de operação — leitura e ajuste pelo app
--
-- Três tabelas de configuração decidem quando o sistema alarma e quanto a IA
-- custa, e nenhuma tinha tela (medido no banco oficial em 17/12/2026):
--
--   * `ops_alert_thresholds` (4 linhas: disco, conexoes, backup, conexao_whatsapp)
--     — RLS habilitada SEM policy e sem grant para `authenticated`: só
--     `service_role` enxerga. `ops_alert_check()` lê essa tabela para abrir e
--     fechar alerta em `warroom_alerts`; mudar um limiar exigia SQL manual.
--   * `ai_alert_thresholds` (3 linhas: usuario/gasto, departamento/gasto,
--     capacidade/erros) — `authenticated` só tem SELECT (policy de admin ou
--     supervisor). Não havia como ajustar pelo app o que `ai_alert_tick()` usa
--     para abrir incidente em `ai_usage_incidents`.
--   * `ai_model_prices` (10 linhas, 5 modelos) — SELECT liberado, mas INSERT e
--     UPDATE barrados pela RLS (grant existe, policy não). O preço vigente é o
--     que `ai_usage_cost_summary()` usa para somar custo: sem tela, modelo novo
--     ficava com custo zero até alguém rodar SQL.
--
-- Esta migration NÃO mexe em policy de tabela e NÃO altera nenhuma rotina
-- existente: acrescenta RPCs `limiares_*`, `precos_modelo_ia_*` e `ops_*_painel`,
-- todas SECURITY DEFINER com guarda de papel e EXECUTE só para `authenticated`.
-- Leitura exige admin ou supervisor; qualquer escrita exige admin e grava
-- trilha em `audit_logs`. As ações delegam às rotinas já existentes
-- (`ops_health_snapshot`, `ops_alert_check`), sem reimplementar regra.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Guarda comum. Mensagens iguais às das demais RPCs de painel (o front traduz
-- 42501 por `describeAccessError`, sem ecoar nome de função).
-- -----------------------------------------------------------------------------
create or replace function public.limiares_painel_guarda(
  p_escrita boolean default false
)
returns void
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  -- Ler limiar é diagnóstico (admin e supervisor); mudar limiar muda quando o
  -- sistema alarma e quanto a IA custa — só admin.
  if p_escrita then
    if not public.is_admin(auth.uid()) then
      raise exception 'not_authorized' using errcode = '42501';
    end if;
  elsif not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
end;
$$;

comment on function public.limiares_painel_guarda(boolean) is
  'Guarda das RPCs de limiares: leitura para admin/supervisor, escrita só para admin.';

-- -----------------------------------------------------------------------------
-- Leitura 1: limiares de IA (o que `ai_alert_tick` usa para abrir incidente).
-- -----------------------------------------------------------------------------
create or replace function public.limiares_ia_listar()
returns table(
  escopo         text,
  alvo_id        text,
  sinal          text,
  limiar         numeric,
  min_samples    integer,
  habilitado     boolean,
  atualizado_em  timestamptz,
  atualizado_por text
)
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $$
begin
  perform public.limiares_painel_guarda(false);
  return query
    select t.escopo, t.alvo_id, t.sinal, t.limiar, t.min_samples, t.habilitado,
           t.updated_at, p.name
      from public.ai_alert_thresholds t
      left join public.profiles p on p.id = t.updated_by
     order by t.escopo, t.sinal, t.alvo_id;
end;
$$;

comment on function public.limiares_ia_listar() is
  'Limiares de alerta de IA (gasto, erros, concorrência) para a aba Limiares do Admin.';

-- -----------------------------------------------------------------------------
-- Leitura 2: limiares de operação (o que `ops_alert_check` usa).
-- -----------------------------------------------------------------------------
create or replace function public.limiares_ops_listar()
returns table(
  sinal         text,
  limiar        numeric,
  unidade       text,
  habilitado    boolean,
  descricao     text,
  atualizado_em timestamptz
)
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $$
begin
  perform public.limiares_painel_guarda(false);
  return query
    select t.sinal, t.limiar, t.unidade, t.habilitado, t.descricao, t.updated_at
      from public.ops_alert_thresholds t
     order by t.sinal;
end;
$$;

comment on function public.limiares_ops_listar() is
  'Limiares de alerta de operação (disco, conexões, backup, WhatsApp) para a aba Limiares do Admin.';

-- -----------------------------------------------------------------------------
-- Leitura 3: preços vigentes por modelo (base do custo em `ai_usage_cost_summary`).
-- -----------------------------------------------------------------------------
create or replace function public.precos_modelo_ia_listar(
  p_limite integer default 100
)
returns table(
  id           uuid,
  modelo       text,
  unidade      text,
  moeda        text,
  preco        numeric,
  fonte        text,
  vigencia_de  timestamptz,
  vigencia_ate timestamptz,
  provedor     text,
  notas        text
)
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_limite integer := least(greatest(coalesce(p_limite, 100), 1), 500);
begin
  perform public.limiares_painel_guarda(false);
  return query
    select pr.id, pr.model, pr.unit, pr.currency, pr.unit_price, pr.source,
           pr.valid_from, pr.valid_to, prov.name, pr.notes
      from public.ai_model_prices pr
      left join public.ai_providers prov on prov.id = pr.provider_id
     order by (pr.valid_to is null) desc, pr.model, pr.unit, pr.valid_from desc
     limit v_limite;
end;
$$;

comment on function public.precos_modelo_ia_listar(integer) is
  'Preços por modelo e unidade, vigentes primeiro, para a aba Limiares do Admin.';

-- -----------------------------------------------------------------------------
-- Leitura 4: saúde do banco e das conexões, como `ops_alert_check` a enxerga.
-- Delega a `ops_health_snapshot()`, que só tem EXECUTE para `service_role`.
-- -----------------------------------------------------------------------------
create or replace function public.ops_saude_painel()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $$
begin
  perform public.limiares_painel_guarda(false);
  return public.ops_health_snapshot();
end;
$$;

comment on function public.ops_saude_painel() is
  'Snapshot de saúde (disco, conexões, WAL, WhatsApp) para a aba Limiares do Admin.';

-- -----------------------------------------------------------------------------
-- Ação 1: salvar limiar de IA. Chave = (escopo, alvo_id, sinal); `alvo_id` nulo
-- vira '*' (o padrão da tabela para "todo mundo daquele escopo").
-- -----------------------------------------------------------------------------
create or replace function public.limiar_ia_salvar(
  p_escopo      text,
  p_sinal       text,
  p_limiar      numeric,
  p_min_samples integer,
  p_habilitado  boolean,
  p_alvo_id     text default null
)
returns boolean
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_alvo text := coalesce(nullif(btrim(p_alvo_id), ''), '*');
begin
  perform public.limiares_painel_guarda(true);
  if p_escopo not in ('usuario', 'departamento', 'capacidade') then
    raise exception 'escopo_invalido' using errcode = '22023';
  end if;
  if p_sinal not in ('gasto', 'erros', 'concorrencia') then
    raise exception 'sinal_invalido' using errcode = '22023';
  end if;
  if p_limiar is null or p_limiar <= 0 then
    raise exception 'limiar_invalido' using errcode = '22023';
  end if;
  if p_min_samples is null or p_min_samples <= 0 then
    raise exception 'amostras_invalidas' using errcode = '22023';
  end if;

  insert into public.ai_alert_thresholds
         (escopo, alvo_id, sinal, limiar, min_samples, habilitado, updated_at, updated_by)
  values (p_escopo, v_alvo, p_sinal, p_limiar, p_min_samples,
          coalesce(p_habilitado, true), now(), auth.uid())
  on conflict (escopo, alvo_id, sinal) do update
     set limiar      = excluded.limiar,
         min_samples = excluded.min_samples,
         habilitado  = excluded.habilitado,
         updated_at  = now(),
         updated_by  = auth.uid();

  insert into public.audit_logs (user_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'limiar_ia_salvar', 'ai_alert_threshold', null,
          jsonb_build_object('escopo', p_escopo, 'alvo_id', v_alvo, 'sinal', p_sinal,
                             'limiar', p_limiar, 'min_samples', p_min_samples,
                             'habilitado', coalesce(p_habilitado, true)));

  return true;
end;
$$;

comment on function public.limiar_ia_salvar(text, text, numeric, integer, boolean, text) is
  'Admin: grava limiar de alerta de IA (usado por ai_alert_tick). Trilha em audit_logs.';

-- -----------------------------------------------------------------------------
-- Ação 2: salvar limiar de operação. Só atualiza sinal que já existe —
-- `ops_alert_check` conhece um conjunto fixo; sinal inventado nunca alarmaria.
-- -----------------------------------------------------------------------------
create or replace function public.limiar_ops_salvar(
  p_sinal      text,
  p_limiar     numeric,
  p_habilitado boolean
)
returns boolean
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_n integer;
begin
  perform public.limiares_painel_guarda(true);
  if p_limiar is null or p_limiar < 0 then
    raise exception 'limiar_invalido' using errcode = '22023';
  end if;

  update public.ops_alert_thresholds t
     set limiar     = p_limiar,
         habilitado = coalesce(p_habilitado, t.habilitado),
         updated_at = now()
   where t.sinal = p_sinal;
  get diagnostics v_n = row_count;

  if v_n = 0 then
    raise exception 'sinal_desconhecido' using errcode = '22023';
  end if;

  insert into public.audit_logs (user_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'limiar_ops_salvar', 'ops_alert_threshold', null,
          jsonb_build_object('sinal', p_sinal, 'limiar', p_limiar,
                             'habilitado', p_habilitado));

  return true;
end;
$$;

comment on function public.limiar_ops_salvar(text, numeric, boolean) is
  'Admin: grava limiar de alerta de operação (usado por ops_alert_check). Trilha em audit_logs.';

-- -----------------------------------------------------------------------------
-- Ação 3: registrar preço de modelo. Vigência começa agora e a janela anterior
-- do mesmo (modelo, unidade) é fechada no mesmo instante — `ai_usage_cost_summary`
-- escolhe a tarifa vigente no instante da chamada e duas janelas abertas para a
-- mesma unidade deixariam o custo ambíguo. Sem preço retroativo pela tela.
-- -----------------------------------------------------------------------------
create or replace function public.preco_modelo_ia_registrar(
  p_modelo  text,
  p_unidade text,
  p_preco   numeric,
  p_moeda   text default 'USD',
  p_fonte   text default 'internal',
  p_notas   text default null
)
returns uuid
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_modelo text := btrim(coalesce(p_modelo, ''));
  v_moeda  text := upper(btrim(coalesce(p_moeda, 'USD')));
  v_agora  timestamptz := now();
  v_id     uuid;
begin
  perform public.limiares_painel_guarda(true);
  if v_modelo = '' then
    raise exception 'modelo_invalido' using errcode = '22023';
  end if;
  if p_unidade not in ('token', 'input_token', 'output_token', 'character', 'second', 'request') then
    raise exception 'unidade_invalida' using errcode = '22023';
  end if;
  if p_preco is null or p_preco < 0 then
    raise exception 'preco_invalido' using errcode = '22023';
  end if;
  if char_length(v_moeda) <> 3 then
    raise exception 'moeda_invalida' using errcode = '22023';
  end if;
  if p_fonte not in ('internal', 'provider_statement') then
    raise exception 'fonte_invalida' using errcode = '22023';
  end if;

  update public.ai_model_prices pr
     set valid_to = v_agora
   where pr.model = v_modelo
     and pr.unit = p_unidade
     and pr.valid_to is null
     and pr.valid_from < v_agora;

  insert into public.ai_model_prices (model, unit, currency, unit_price, valid_from, source, notes)
  values (v_modelo, p_unidade, v_moeda, p_preco, v_agora, p_fonte, nullif(btrim(coalesce(p_notas, '')), ''))
  returning id into v_id;

  insert into public.audit_logs (user_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'preco_modelo_ia_registrar', 'ai_model_price', v_id,
          jsonb_build_object('modelo', v_modelo, 'unidade', p_unidade,
                             'preco', p_preco, 'moeda', v_moeda, 'fonte', p_fonte));

  return v_id;
end;
$$;

comment on function public.preco_modelo_ia_registrar(text, text, numeric, text, text, text) is
  'Admin: registra preço vigente de um modelo e fecha a janela anterior. Trilha em audit_logs.';

-- -----------------------------------------------------------------------------
-- Ação 4: rodar a checagem de alertas de operação na hora (abre/fecha alerta em
-- `warroom_alerts`). Delega a `ops_alert_check()`, que o cron já chama.
-- -----------------------------------------------------------------------------
create or replace function public.ops_alertas_checar_agora()
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_resultado jsonb;
begin
  perform public.limiares_painel_guarda(true);
  v_resultado := public.ops_alert_check();

  insert into public.audit_logs (user_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'ops_alertas_checar_agora', 'ops_alert', null,
          jsonb_build_object('criados', v_resultado->'criados',
                             'resolvidos', v_resultado->'resolvidos'));

  return v_resultado;
end;
$$;

comment on function public.ops_alertas_checar_agora() is
  'Admin: roda a checagem de alertas de operação na hora. Trilha em audit_logs.';

-- -----------------------------------------------------------------------------
-- Permissões: só `authenticated` (a guarda interna recusa quem não tem papel).
-- `anon` nunca recebe EXECUTE; `public` é revogado para não herdar nada.
-- -----------------------------------------------------------------------------
revoke all on function public.limiares_painel_guarda(boolean) from public;
revoke all on function public.limiares_ia_listar() from public;
revoke all on function public.limiares_ops_listar() from public;
revoke all on function public.precos_modelo_ia_listar(integer) from public;
revoke all on function public.ops_saude_painel() from public;
revoke all on function public.limiar_ia_salvar(text, text, numeric, integer, boolean, text) from public;
revoke all on function public.limiar_ops_salvar(text, numeric, boolean) from public;
revoke all on function public.preco_modelo_ia_registrar(text, text, numeric, text, text, text) from public;
revoke all on function public.ops_alertas_checar_agora() from public;

grant execute on function public.limiares_ia_listar() to authenticated;
grant execute on function public.limiares_ops_listar() to authenticated;
grant execute on function public.precos_modelo_ia_listar(integer) to authenticated;
grant execute on function public.ops_saude_painel() to authenticated;
grant execute on function public.limiar_ia_salvar(text, text, numeric, integer, boolean, text) to authenticated;
grant execute on function public.limiar_ops_salvar(text, numeric, boolean) to authenticated;
grant execute on function public.preco_modelo_ia_registrar(text, text, numeric, text, text, text) to authenticated;
grant execute on function public.ops_alertas_checar_agora() to authenticated;

COMMIT;
