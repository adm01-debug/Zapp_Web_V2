-- =============================================================================
-- promo-tarefas — kit de EVENTOS, migration-MODELO (RB-004 · Parte 7 §3)
--
-- Fila de saída (outbox) + entrega assinada por destino + caixa de entrada (inbox),
-- a partir do que já funciona: Champions `webhook_outbox` (claim com SKIP LOCKED,
-- backoff exponencial, dead após N tentativas), Supply `process-outbox` (lease para
-- execução sobreposta do cron) e Design `dequeue_integration_events` (fila por destino).
--
-- Legado ensina (N1 resumo item 2): 21 chamadas Bitrix → n8n sem credencial e os
-- webhooks de pagamento do n8n sem senha. Aqui TODA entrega sai assinada (HMAC) e
-- todo recebedor recusa evento sem assinatura válida.
--
-- Cada sistema copia este arquivo para `supabase/migrations/<versão>_promo_eventos.sql`
-- na PR de adoção. Não é aplicado daqui: este repositório não tem banco.
--
-- Envelope único (o que vai no corpo do POST):
--   { "evento_id": uuid, "tipo": "pagamento.solicitado", "versao": 1,
--     "origem": "supply", "ocorrido_em": iso,
--     "ids": { "supply_pedido_compra_id": "...", "champions_pedido_id": "..." },  -- Parte 2.5
--     "dados": { ... } }
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Destinos (quem assina quais tipos). O SEGREDO nunca fica no banco: só o
--    NOME da variável de ambiente da edge que guarda o segredo daquele destino.
-- -----------------------------------------------------------------------------
create table if not exists public.evento_destinos (
  nome          text primary key,                     -- ex.: 'finance.tarefas'
  url           text not null check (url ~ '^https?://'),
  tipos         text[] not null default '{}',         -- tipos assinados; '*' = todos
  -- só variáveis com o prefixo do kit (a edge recusa ler qualquer outra)
  segredo_env   text not null check (segredo_env ~ '^PROMO_EVENTOS_[A-Z0-9_]+$'),
  -- NOME da chave dentro daquele segredo. O segredo pode guardar várias
  -- ({"ativa":"...","proxima":"..."}): o destino confere com todas e o
  -- despachante assina com esta. Rotação = trocar o nome aqui, sem apagão.
  nome_chave    text not null default 'ativa' check (nome_chave ~ '^[a-z][a-z0-9_]*$'),
  ativo         boolean not null default true,
  max_tentativas int not null default 7 check (max_tentativas between 1 and 20),
  criado_em     timestamptz not null default now()
);
-- Reaplicação em banco que já tinha a tabela (o create acima não mexe nela).
alter table public.evento_destinos add column if not exists nome_chave text not null default 'ativa';
-- E016: 7 tentativas (1, 2, 4, 8, 16, 32 min) e a 7a falha mata a entrega. Linha
-- que ja existe mantem o valor dela: so o padrao de destino novo muda.
alter table public.evento_destinos alter column max_tentativas set default 7;

-- -----------------------------------------------------------------------------
-- 2. Outbox: o evento nasce na MESMA transação do fato (um INSERT, barato).
-- -----------------------------------------------------------------------------
create table if not exists public.outbox (
  evento_id    uuid primary key default gen_random_uuid(),
  tipo         text not null check (tipo ~ '^[a-z0-9_]+(\.[a-z0-9_]+)+$'),
  versao       int not null default 1,
  origem       text not null,
  ocorrido_em  timestamptz not null default now(),
  ids          jsonb not null default '{}'::jsonb check (jsonb_typeof(ids) = 'object'),
  dados        jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object'),
  -- Idempotência na ORIGEM (E015): a chave de NEGÓCIO do fato, OBRIGATÓRIA. O mesmo
  -- fato publicado 2× (gatilho que roda de novo, botão clicado 2×) vira um evento
  -- só; ciclo, remessa e tentativa de pagamento sempre geram chave NOVA, senão a
  -- idempotência apaga fato novo (arte reprovada que volta, pedido em 3 remessas,
  -- pagamento estornado e refeito). Formatos por tipo: campo `chave_negocio` de
  -- contratos/registro.json e edge/_shared/promo-tarefas/chaveNegocio.ts
  --   venda:{id} | os:{id}:v{ciclo} | pedido:{id}:remessa:{remessa_id}
  --   compra:{oc}:parcela:{k}:pagamento:{pagamento_id}
  chave_unica  text not null
);
create index if not exists outbox_tipo_idx on public.outbox (tipo, ocorrido_em);
-- Única por TIPO, não global: dois tipos podem usar a mesma chave sem se atropelar
-- (e 'venda:4471' do Champions não colide com 'venda:4471' de outro domínio).
-- Reaplicação em banco que já tinha a tabela com o unique global:
alter table public.outbox drop constraint if exists outbox_chave_unica_key;
create unique index if not exists outbox_tipo_chave_idx
  on public.outbox (tipo, chave_unica) where chave_unica is not null;
-- `set not null` só onde não há linha antiga sem chave: assim a reaplicação não
-- quebra num banco com histórico (lá a chave segue opcional até o backfill).
do $$ begin
  if not exists (select 1 from public.outbox where chave_unica is null) then
    alter table public.outbox alter column chave_unica set not null;
  end if;
end $$;

-- Uma linha por (evento, destino): um destino fora do ar não segura os outros.
create table if not exists public.outbox_entregas (
  evento_id            uuid not null references public.outbox(evento_id),
  destino              text not null references public.evento_destinos(nome),
  -- 'pendente' nunca saiu | 'enviando' reservada | 'erro' falhou e espera a vez
  -- | 'entregue' | 'morto' acabaram as tentativas (fila morta, so sai por RPC)
  status               text not null default 'pendente'
                       check (status in ('pendente', 'enviando', 'erro', 'entregue', 'morto')),
  tentativas           int not null default 0,
  proxima_tentativa_em timestamptz not null default now(),
  reservado_em         timestamptz,
  ultimo_erro          text,
  entregue_em          timestamptz,
  primary key (evento_id, destino)
);
-- Reaplicação: a trava de status antiga não conhecia 'erro'.
do $$ begin
  if exists (select 1 from pg_constraint
              where conrelid = 'public.outbox_entregas'::regclass
                and conname = 'outbox_entregas_status_check'
                and pg_get_constraintdef(oid) not like '%''erro''%') then
    alter table public.outbox_entregas drop constraint outbox_entregas_status_check;
    alter table public.outbox_entregas add constraint outbox_entregas_status_check
      check (status in ('pendente', 'enviando', 'erro', 'entregue', 'morto'));
  end if;
end $$;
-- O índice da vez passa a cobrir 'erro' (o `if not exists` não corrige o antigo).
drop index if exists public.outbox_entregas_vez_idx;
create index if not exists outbox_entregas_vez_idx on public.outbox_entregas (proxima_tentativa_em)
  where status in ('pendente', 'enviando', 'erro');
-- A chave primária começa por evento_id; destino precisa do próprio índice (0.19.14).
create index if not exists outbox_entregas_destino_idx on public.outbox_entregas (destino);

-- -----------------------------------------------------------------------------
-- 3. Inbox genérica do recebedor (o inbox de tarefas tem a sua: tarefa_inbox).
--    Cada sistema liga o que fazer com cada tipo por gatilho nesta tabela.
-- -----------------------------------------------------------------------------
create table if not exists public.evento_inbox (
  evento_id    uuid primary key,                      -- trava contra duplicata
  tipo         text not null,
  origem       text,
  ocorrido_em  timestamptz,
  ids          jsonb not null default '{}'::jsonb,
  dados        jsonb not null default '{}'::jsonb,
  recebido_em  timestamptz not null default now(),
  processado_em timestamptz
);
create index if not exists evento_inbox_tipo_idx on public.evento_inbox (tipo, recebido_em);
-- 0.23.0: por que o evento recebido continua sem `processado_em`. 'sem_tratador' =
-- chegou, foi guardado e ninguem neste sistema sabe o que fazer com o tipo. Antes
-- isso era silencio: 200 para quem enviou, linha parada aqui, nenhum motivo.
-- Falha de tratador continua em evento_inbox_erros.
alter table public.evento_inbox add column if not exists motivo text;
create index if not exists evento_inbox_motivo_idx
  on public.evento_inbox (motivo, tipo, recebido_em) where motivo is not null;

-- -----------------------------------------------------------------------------
-- 3.1 Publicação que não virou entrega (E016). Publicar um tipo que NENHUM
--     destino ativo assina era indistinguível de sucesso: 1 linha na outbox, 0
--     entregas, erro nenhum, e o evento ficava lá para sempre. Agora a tentativa
--     fica registrada aqui e a view evento_fila_saude a mostra.
-- -----------------------------------------------------------------------------
create table if not exists public.evento_publicacao_falha (
  id             bigserial primary key,
  evento_id      uuid,                                -- null: nem chegou à outbox
  tipo           text not null,
  chave_negocio  text,
  origem         text,
  motivo         text not null,                       -- 'sem_destino'
  criado_em      timestamptz not null default now()
);
create index if not exists evento_publicacao_falha_vez_idx
  on public.evento_publicacao_falha (criado_em desc);
-- E016/E064: a tentativa sem destino e o que o painel mostra; depois de republicada
-- ela sai da conta. O republicado_em entra na coluna em 3.2; o motivo, no unique.

-- -----------------------------------------------------------------------------
-- 3.1.1 Erro de processamento da inbox (E064). Sem esta tabela, evento que o
--     recebedor recebeu e nao conseguiu processar ficava parado em silencio:
--     `processado_em` nulo e o motivo so no log da edge. Uma linha por evento,
--     com o contador de tentativas; resolvido_em carimba quando o reprocessamento
--     da certo. Mesmo desenho do Finance (20261214100100) para o painel ler igual
--     em todos os sistemas.
-- -----------------------------------------------------------------------------
create table if not exists public.evento_inbox_erros (
  evento_id   uuid primary key references public.evento_inbox(evento_id) on delete cascade,
  tipo        text not null,
  erro        text not null,
  tentativas  int not null default 1,
  primeiro_em timestamptz not null default now(),
  ultimo_em   timestamptz not null default now(),
  resolvido_em timestamptz
);
create index if not exists evento_inbox_erros_abertos_idx
  on public.evento_inbox_erros (ultimo_em desc) where resolvido_em is null;

-- -----------------------------------------------------------------------------
-- 3.1.2 Contratos que o sistema PRODUZ (E077/E096). O registro de contratos
--     (contratos/registro.json) e do kit e vive no Git; cada emissor precisa
--     provar, no proprio banco, que todo tipo que ele publica tem destino ativo.
--     A linha e gravada pelo emissor na migration de adocao (uma por tipo) e o
--     aceite confere `contratos_produzidos left join evento_destinos` = 0.
--     `dono` e `versao` espelham o registro; `chave_negocio` sai do registro
--     quando ele declara (o formato e conferido pelo check-contratos.mjs).
-- -----------------------------------------------------------------------------
create table if not exists public.contratos_produzidos (
  tipo          text primary key check (tipo ~ '^[a-z0-9_]+(\.[a-z0-9_]+)+$'),
  versao        int not null default 1 check (versao >= 1),
  dono          text not null,                        -- repo que publica (contratos/registro.json)
  chave_negocio text,                                 -- formato do registro, quando declarado
  criado_em     timestamptz not null default now()
);
-- 0.19.1: a tentativa guardava só tipo e chave; o FATO (dados e ids) ia embora, e
-- quem publicou antes de o destino existir não tinha como reenviar. Agora o
-- conteúdo fica junto e eventos_republicar_sem_destino() o devolve para a fila
-- quando o destino passa a existir. Linhas anteriores a esta versão ficam com
-- `dados` nulo: continuam contadas, mas não há o que republicar.
alter table public.evento_publicacao_falha
  add column if not exists versao         int,
  add column if not exists dados          jsonb,
  add column if not exists ids            jsonb,
  add column if not exists republicado_em timestamptz;
create index if not exists evento_publicacao_falha_aberta_idx
  on public.evento_publicacao_falha (tipo, id) where republicado_em is null;

-- -----------------------------------------------------------------------------
-- 4. Funções
-- -----------------------------------------------------------------------------
-- Publicar: chamada pelos gatilhos/funções do sistema de origem. Devolve o
-- evento_id (o existente, se a chave_unica já foi publicada) ou 'sem_destino_ativo'
-- quando nenhum destino ativo assina o tipo (E074/E096).
--
-- p_versao (0.15.0): versao do CONTRATO do evento (contratos/registro.json), que
-- vai em outbox.versao e no envelope. Padrao 1, entao quem ja chama com 5
-- argumentos (posicionais ou nomeados) segue igual. A assinatura antiga de 5
-- argumentos sai antes do create: com as duas no banco, toda chamada de 5
-- argumentos ficaria ambigua. Reaplicavel: na 2a vez o drop nao acha nada.
--
-- 0.19.30 devolve TEXT, nao uuid: o retorno nulo era indistinguivel de "evento ja
-- publicado" para quem chama, e um uuid nao pode carregar o motivo. Quem testava
-- `is null` passa a comparar com 'sem_destino_ativo'; quem usa o id continua usando
-- (uuid::text x uuid::text). A assinatura de uuid sai antes do create porque
-- CREATE OR REPLACE nao muda o tipo de retorno.
drop function if exists public.eventos_publicar(text, text, jsonb, jsonb, text);
drop function if exists public.eventos_publicar(text, text, jsonb, jsonb, text, int);
create or replace function public.eventos_publicar(
  p_tipo text,
  p_origem text,
  p_dados jsonb default '{}'::jsonb,
  p_ids jsonb default '{}'::jsonb,
  p_chave_unica text default null,
  p_versao int default 1
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id text;
  v_chave text := nullif(btrim(coalesce(p_chave_unica, '')), '');
begin
  -- Sem chave de negócio não há idempotência: publicar assim é o caminho do
  -- pagamento em dobro. Recusar é mais barato que descobrir depois.
  if v_chave is null then
    raise exception 'chave_negocio_obrigatoria: %', p_tipo using errcode = '22023';
  end if;
  if p_versao is null or p_versao < 1 then
    raise exception 'versao_invalida: % v%', p_tipo, p_versao using errcode = '22023';
  end if;

  -- Sem destino ativo que assine o tipo não há o que entregar: registrar a
  -- tentativa e sair SEM gravar na outbox (era aqui que o evento se perdia em
  -- silêncio). Devolve 'sem_destino_ativo'; o motivo fica em
  -- evento_publicacao_falha e aparece na coluna `sem_destino` de evento_fila_saude
  -- e como linha `motivo = 'sem_destino'` da mesma view.
  if not exists (
    select 1 from public.evento_destinos d
     where d.ativo and (p_tipo = any (d.tipos) or '*' = any (d.tipos))
  ) then
    insert into public.evento_publicacao_falha (tipo, chave_negocio, origem, motivo, versao, dados, ids)
    values (p_tipo, v_chave, p_origem, 'sem_destino', p_versao,
            coalesce(p_dados, '{}'::jsonb), coalesce(p_ids, '{}'::jsonb));
    raise warning 'sem_destino_ativo: %', p_tipo;
    return 'sem_destino_ativo';
  end if;

  insert into public.outbox (tipo, versao, origem, dados, ids, chave_unica)
  values (p_tipo, p_versao, p_origem, coalesce(p_dados, '{}'::jsonb), coalesce(p_ids, '{}'::jsonb), v_chave)
  on conflict (tipo, chave_unica) where chave_unica is not null do nothing
  returning evento_id::text into v_id;

  if v_id is null then
    select o.evento_id::text into v_id from public.outbox o
      where o.tipo = p_tipo and o.chave_unica = v_chave;
    return v_id;                                       -- já publicado: nada novo a entregar
  end if;

  insert into public.outbox_entregas (evento_id, destino)
  select v_id::uuid, d.nome
    from public.evento_destinos d
   where d.ativo and (p_tipo = any (d.tipos) or '*' = any (d.tipos));
  return v_id;
end;
$$;
-- O grant e por assinatura de ENTRADA (sem o tipo de retorno): nao precisa mudar,
-- mas a linha fica aqui para a reaplicacao conferir o que espera.
revoke all on function public.eventos_publicar(text, text, jsonb, jsonb, text, int) from public, anon, authenticated;
-- 0.20.3: so service_role executa. Quem usa o app publica por funcao `security
-- definer` do sistema (gatilho, robo do tarefas): a chamada interna roda com o papel
-- do dono da funcao e nao precisa de EXECUTE para `authenticated`. Todas as funcoes
-- do kit que publicam sao definer (tarefas_publicar_ponte, tarefas_varrer_atrasos,
-- tarefas_robo_acao, eventos_republicar_sem_destino). O `revoke` acima tira o
-- EXECUTE que a 0.19.30 a 0.20.2 davam a `authenticated`: basta reaplicar o modelo.
grant execute on function public.eventos_publicar(text, text, jsonb, jsonb, text, int)
  to service_role;

-- Reservar um lote para o despachante. SKIP LOCKED: dois despachantes ao mesmo
-- tempo nunca pegam a mesma entrega; reserva parada há 5 min (despachante caiu)
-- volta para a fila.
create or replace function public.eventos_reservar_lote(p_limite int default 25)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  with vez as (
    select e.evento_id, e.destino
      from public.outbox_entregas e
      join public.evento_destinos d on d.nome = e.destino and d.ativo
     where (e.status in ('pendente', 'erro') and e.proxima_tentativa_em <= now())
        or (e.status = 'enviando' and e.reservado_em < now() - interval '5 minutes')
     order by e.proxima_tentativa_em
     limit greatest(coalesce(p_limite, 25), 1)
       for update of e skip locked
  ), reservadas as (
    update public.outbox_entregas e
       set status = 'enviando', tentativas = e.tentativas + 1, reservado_em = now()
      from vez
     where e.evento_id = vez.evento_id and e.destino = vez.destino
    returning e.evento_id, e.destino, e.tentativas
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'evento_id', r.evento_id,
           'destino', r.destino,
           'tentativas', r.tentativas,
           'url', d.url,
           'segredo_env', d.segredo_env,
           'nome_chave', d.nome_chave,
           'envelope', jsonb_build_object(
             'evento_id', o.evento_id, 'tipo', o.tipo, 'versao', o.versao, 'origem', o.origem,
             'ocorrido_em', o.ocorrido_em, 'ids', o.ids, 'dados', o.dados)
         ) order by o.ocorrido_em), '[]'::jsonb)
    into v
    from reservadas r
    join public.outbox o on o.evento_id = r.evento_id
    join public.evento_destinos d on d.nome = r.destino;
  return v;
end;
$$;
revoke all on function public.eventos_reservar_lote(int) from public, anon, authenticated;
grant execute on function public.eventos_reservar_lote(int) to service_role;

-- Desfecho de uma entrega: 'entregue'; 'erro' com espera crescente de 1, 2, 4, 8,
-- 16 e 32 min (teto 32); ou 'morto' quando acabam as tentativas do destino (7 por
-- padrão, ou seja a 7ª falha mata). Linha morta só volta por eventos_reenfileirar.
-- `p_erro` guarda o corpo da resposta do destino, truncado: sem ele o motivo da
-- fila parada ficava só no log da edge, que ninguém lê.
create or replace function public.eventos_finalizar(
  p_evento_id uuid,
  p_destino text,
  p_ok boolean,
  p_erro text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  update public.outbox_entregas e
     set status = case when p_ok then 'entregue'
                       when e.tentativas >= d.max_tentativas then 'morto'
                       else 'erro' end,
         entregue_em = case when p_ok then now() else e.entregue_em end,
         ultimo_erro = case when p_ok then null else left(coalesce(p_erro, 'desconhecido'), 1000) end,
         proxima_tentativa_em = case when p_ok or e.tentativas >= d.max_tentativas then e.proxima_tentativa_em
                                     else now() + least(power(2, greatest(e.tentativas, 1) - 1)::int, 32) * interval '1 minute' end,
         reservado_em = null
    from public.evento_destinos d
   where d.nome = e.destino and e.evento_id = p_evento_id and e.destino = p_destino
     and e.status = 'enviando'                         -- só quem reservou finaliza
  returning e.status into v_status;
  return v_status;                                     -- null = não estava reservada
end;
$$;
revoke all on function public.eventos_finalizar(uuid, text, boolean, text) from public, anon, authenticated;
grant execute on function public.eventos_finalizar(uuid, text, boolean, text) to service_role;

-- Receber (edge `eventos-inbox`, depois de conferir a assinatura): true = novo,
-- false = repetido (responde 200 e não faz nada).
--
-- processar_em (0.19.30): quem tem tratador em PL/pgSQL (tarefas_processar_evento)
-- processa o evento AQUI, na mesma transacao, em vez de deixar a inbox cheia de
-- `processado_em` nulo. Default nulo = `tarefas_processar_evento`, que ja e nula
-- nos sistemas que so recebem (o kit devolve `repetido`, sem tratador).
--
-- Assinatura unica (0.20.1): ate a 0.19.29 a funcao tinha 6 argumentos. O
-- `create or replace` abaixo, com 7, NAO troca a antiga: cria uma segunda. Quem
-- vinha de modelo anterior ficava com as duas, e a edge `eventos-inbox`, que
-- chama com os 6 nomes, caia na antiga (sem tratador na mesma transacao e sem o
-- atalho do teste de rota) ou em chamada ambigua. A antiga sai aqui; chamada
-- com 6 argumentos continua valendo pelo padrao de `p_processar`.
drop function if exists public.eventos_receber(uuid, text, text, timestamptz, jsonb, jsonb);
create or replace function public.eventos_receber(
  p_evento_id uuid,
  p_tipo text,
  p_origem text,
  p_ocorrido_em timestamptz,
  p_ids jsonb,
  p_dados jsonb,
  p_processar text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_novo boolean;
begin
  -- Teste de rota (4.3): prova assinatura e caminho, nao e fato de negocio. Fica
  -- na inbox ja processado, para nenhum tratador (nem o de tarefas) o enxergar.
  if p_tipo = 'kit.rota.teste' then
    insert into public.evento_inbox (evento_id, tipo, origem, ocorrido_em, ids, dados, processado_em)
    values (p_evento_id, p_tipo, p_origem, p_ocorrido_em, coalesce(p_ids, '{}'::jsonb), coalesce(p_dados, '{}'::jsonb), now())
    on conflict (evento_id) do nothing;
    return found;
  end if;
  insert into public.evento_inbox (evento_id, tipo, origem, ocorrido_em, ids, dados)
  values (p_evento_id, p_tipo, p_origem, p_ocorrido_em, coalesce(p_ids, '{}'::jsonb), coalesce(p_dados, '{}'::jsonb))
  on conflict (evento_id) do nothing;
  v_novo := found;
  if v_novo then
    begin
      perform public.evento_inbox_processar(p_evento_id, p_processar);
    exception when others then
      -- O recebimento nao pode morrer com o processamento: o remetente tentaria de
      -- novo um evento que ja esta gravado. O erro fica em evento_inbox_erros e o
      -- reprocessamento (eventos_reprocessar_entrada) volta a tentar.
      null;
    end;
  end if;
  return v_novo;
end;
$$;
revoke all on function public.eventos_receber(uuid, text, text, timestamptz, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.eventos_receber(uuid, text, text, timestamptz, jsonb, jsonb, text) to service_role;

-- Roteador do evento recebido (E074/E077). `processar` e o NOME da funcao do
-- sistema que trata a inbox (o promo-tarefas e `tarefas_processar_evento`); a
-- funcao precisa receber o evento_id uuid e devolver jsonb. Devolve o resultado do
-- tratador, `null` quando nao ha tratador para o tipo (evento fica guardado, sem
-- erro) e `null` quando o evento ja estava processado. Falha do tratador grava
-- `evento_inbox_erros` (upsert, com tentativas) e desfaz o que o tratador fez.
--
-- Tratador do SISTEMA (0.20.4). Sistema que ja tem regra propria de entrada (ex.:
-- transformar um fato recebido em registro do dominio) declara
-- `public.eventos_tratador_do_sistema(uuid) returns jsonb`. Existindo, ELE e o
-- padrao da inbox - no recebimento, no gatilho e no reprocessamento - no lugar do
-- `tarefas_processar_evento`; e ele que decide o que e do dominio e o que repassa
-- ao kit de tarefas. Sem isso havia dois tratadores na mesma inbox: o do kit nao
-- falha em tipo que desconhece, carimbava `processado_em` e escondia a falha do
-- tratador do sistema. Sem a funcao, nada muda.
--
-- Tipo sem tratador (0.23.0). Sem funcao de tratamento no banco, ou quando o
-- tratador responde {"sem_tratador": true} (o do kit responde assim quando nenhuma
-- regra, robo ou espelho usa o tipo), o evento fica com motivo = 'sem_tratador' e
-- SEM processado_em: aparece em `evento_fila_motivos` e em
-- `evento_inbox_sem_tratador`, e volta por `eventos_reprocessar_sem_tratador` quando
-- a regra existir. O remetente segue recebendo 200: a entrega dele deu certo.
create or replace function public.evento_inbox_processar(p_evento_id uuid, p_processar text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  i         public.evento_inbox%rowtype;
  v_fn      text := coalesce(
                 nullif(btrim(coalesce(p_processar, '')), ''),
                 case when to_regprocedure('public.eventos_tratador_do_sistema(uuid)') is not null
                      then 'public.eventos_tratador_do_sistema'
                      else 'public.tarefas_processar_evento' end);
  v_ret     jsonb;
begin
  select * into i from public.evento_inbox where evento_id = p_evento_id;
  if not found or i.processado_em is not null then
    return null;
  end if;
  -- Sem a funcao (sistema sem tratador em SQL, ou copia do kit sem o tarefas):
  -- o evento fica na inbox para o tratador futuro. Nao e erro do emissor.
  -- O tratador do kit tem 4 argumentos (id, tipo, origem, dados), todos ja
  -- lidos da linha em `i`; a assinatura de 1 argumento nunca existiu.
  if to_regprocedure(v_fn || case when v_fn = 'public.tarefas_processar_evento'
                                  then '(uuid,text,text,jsonb)' else '(uuid)' end) is null then
    update public.evento_inbox set motivo = 'sem_tratador'
     where evento_id = p_evento_id and motivo is distinct from 'sem_tratador';
    return null;
  end if;
  begin
    if v_fn = 'public.tarefas_processar_evento' then
      -- Os ids universais entram nas regras como campos de `dados` (mesma
      -- mescla que a edge tarefas-inbox faz em inbox.ts); os de `dados` vencem.
      v_ret := public.tarefas_processar_evento(p_evento_id, i.tipo, i.origem, coalesce(i.ids, '{}'::jsonb) || coalesce(i.dados, '{}'::jsonb));
    else
      execute format('select to_jsonb(%s($1))', v_fn) into v_ret using p_evento_id;
    end if;
  exception when others then
    insert into public.evento_inbox_erros (evento_id, tipo, erro)
    values (i.evento_id, i.tipo, left(SQLERRM, 2000))
    on conflict (evento_id) do update
      set erro = excluded.erro,
          tentativas = public.evento_inbox_erros.tentativas + 1,
          ultimo_em = now(),
          resolvido_em = null;
    -- Agora ha quem trate, e falhou: o motivo passa a ser o erro.
    update public.evento_inbox set motivo = null where evento_id = p_evento_id and motivo is not null;
    return null;
  end;
  update public.evento_inbox_erros set resolvido_em = now()
   where evento_id = p_evento_id and resolvido_em is null;
  if jsonb_typeof(v_ret) = 'object' and v_ret->>'sem_tratador' = 'true' then
    update public.evento_inbox set motivo = 'sem_tratador'
     where evento_id = p_evento_id and motivo is distinct from 'sem_tratador';
    return v_ret;
  end if;
  update public.evento_inbox set processado_em = now(), motivo = null where evento_id = p_evento_id;
  return v_ret;
end;
$$;
revoke all on function public.evento_inbox_processar(uuid, text) from public, anon, authenticated;
grant execute on function public.evento_inbox_processar(uuid, text) to service_role;

-- Recebimento por fora do eventos_receber (carga manual, restauracao de dump)
-- tambem processa: o gatilho e a unica forma de a inbox nao ficar parada. O
-- eventos_receber ja processa e carimba processado_em; o gatilho entao nao acha nada.
create or replace function public.evento_inbox_ao_receber()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform public.evento_inbox_processar(new.evento_id, null);
  exception when others then
    null;                                     -- erro ja em evento_inbox_erros
  end;
  return null;
end;
$$;
revoke all on function public.evento_inbox_ao_receber() from public, anon, authenticated;
drop trigger if exists trg_evento_inbox_processar on public.evento_inbox;
create trigger trg_evento_inbox_processar
  after insert on public.evento_inbox
  for each row execute function public.evento_inbox_ao_receber();

-- -----------------------------------------------------------------------------
-- 4.1 Caminho de volta (E016). Fila morta sem caminho de volta é dado perdido:
--     estes três RPCs são o que o operador chama, sem UPDATE à mão em produção.
-- -----------------------------------------------------------------------------
-- Linha morta (ou com erro) volta para a fila com as tentativas zeradas. Sem
-- p_destino, vale para todos os destinos daquele evento. Devolve quantas voltaram.
-- O tipo de retorno já foi text em banco antigo; `create or replace` não troca
-- tipo de retorno, então a função sai antes (os grants voltam logo abaixo).
drop function if exists public.eventos_reenfileirar(uuid, text);
create or replace function public.eventos_reenfileirar(
  p_evento_id uuid,
  p_destino text default null
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  update public.outbox_entregas e
     set status = 'pendente',
         tentativas = 0,
         proxima_tentativa_em = now(),
         reservado_em = null
   where e.evento_id = p_evento_id
     and (p_destino is null or e.destino = p_destino)
     and e.status in ('erro', 'morto');
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.eventos_reenfileirar(uuid, text) from public, anon, authenticated;
grant execute on function public.eventos_reenfileirar(uuid, text) to service_role;

-- Evento já recebido volta a ser processado (correção de regra, bug no
-- processador, ou tratador que falhou e ficou em evento_inbox_erros). Não
-- re-recebe nada: limpa o processado_em, se houver, e processa de novo.
-- Devolve false só quando o evento não está na inbox.
create or replace function public.eventos_reprocessar_entrada(p_evento_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.evento_inbox i where i.evento_id = p_evento_id) then
    return false;
  end if;
  update public.evento_inbox i set processado_em = null
   where i.evento_id = p_evento_id and i.processado_em is not null;
  -- Processa na hora; se o tratador falhar de novo, o erro volta para
  -- evento_inbox_erros com a tentativa somada e o evento fica sem processado_em.
  perform public.evento_inbox_processar(p_evento_id, null);
  return true;
end;
$$;
revoke all on function public.eventos_reprocessar_entrada(uuid) from public, anon, authenticated;
grant execute on function public.eventos_reprocessar_entrada(uuid) to service_role;

-- 0.23.0: o que chegou antes de haver quem tratasse. Chame depois de ligar a regra
-- ou criar o tratador; devolve quantos passaram a ser tratados. `p_desde` evita
-- trazer o acumulado antigo (tarefa nasce com prazo a partir de AGORA).
create or replace function public.eventos_reprocessar_sem_tratador(
  p_tipo text default null,
  p_desde timestamptz default null,
  p_limite int default 200
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_n  integer := 0;
begin
  for v_id in
    select i.evento_id from public.evento_inbox i
     where i.processado_em is null and i.motivo = 'sem_tratador'
       and (p_tipo is null or i.tipo = p_tipo)
       and (p_desde is null or i.recebido_em >= p_desde)
     order by i.recebido_em, i.evento_id
     limit greatest(coalesce(p_limite, 200), 0)
  loop
    perform public.evento_inbox_processar(v_id, null);
    if exists (select 1 from public.evento_inbox i where i.evento_id = v_id and i.processado_em is not null) then
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.eventos_reprocessar_sem_tratador(text, timestamptz, int) from public, anon, authenticated;
grant execute on function public.eventos_reprocessar_sem_tratador(text, timestamptz, int) to service_role;

-- Banco do destino restaurado de um dump perde o que já havia recebido, e para a
-- origem aquelas entregas estão 'entregue': nada reenvia. Este RPC devolve para a
-- fila as entregas de uma JANELA de tempo. O destino não duplica nada: a inbox de
-- lá deduplica por evento_id. Passo escrito em infra/bancos.md.
create or replace function public.eventos_reenviar_janela(
  p_destino text,
  p_de timestamptz,
  p_ate timestamptz
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  if p_destino is null or p_de is null or p_ate is null or p_de > p_ate then
    raise exception 'janela_invalida' using errcode = '22023';
  end if;
  update public.outbox_entregas e
     set status = 'pendente',
         tentativas = 0,
         proxima_tentativa_em = now(),
         reservado_em = null,
         entregue_em = null,
         ultimo_erro = 'reenvio_janela'
   where e.destino = p_destino
     and e.status = 'entregue'
     and e.entregue_em >= p_de and e.entregue_em <= p_ate;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.eventos_reenviar_janela(text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.eventos_reenviar_janela(text, timestamptz, timestamptz) to service_role;

-- Publicação que ficou sem destino (seção 3.1) volta para a fila quando o destino
-- passa a existir: sistema novo entrando, destino reativado, tipo acrescentado à
-- assinatura. Republica pelo mesmo eventos_publicar, então a chave de negócio
-- continua valendo: a mesma tentativa registrada duas vezes vira UM evento. Só
-- pega o que já tem destino ativo; o resto fica esperando. Devolve quantos
-- registros foram resolvidos. p_tipo nulo = todos os tipos.
create or replace function public.eventos_republicar_sem_destino(
  p_tipo text default null,
  p_limite int default 500
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_id text;
  v_n int := 0;
begin
  if p_limite is null or p_limite < 1 then
    raise exception 'limite_invalido' using errcode = '22023';
  end if;
  for r in
    select f.id, f.tipo, f.origem, f.dados, f.ids, f.chave_negocio, f.versao
      from public.evento_publicacao_falha f
     where f.motivo = 'sem_destino'
       and f.republicado_em is null
       and f.dados is not null
       and (p_tipo is null or f.tipo = p_tipo)
       and exists (select 1 from public.evento_destinos d
                    where d.ativo and (f.tipo = any (d.tipos) or '*' = any (d.tipos)))
     order by f.id
     limit p_limite
       for update of f skip locked
  loop
    v_id := public.eventos_publicar(r.tipo, r.origem, r.dados, r.ids, r.chave_negocio, coalesce(r.versao, 1));
    -- 0.19.30: o retorno e texto; 'sem_destino_ativo' nao conta como republicado.
    if v_id is not null and v_id <> 'sem_destino_ativo' then
      update public.evento_publicacao_falha
         set republicado_em = now(), evento_id = v_id::uuid
       where id = r.id;
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.eventos_republicar_sem_destino(text, int) from public, anon, authenticated;
grant execute on function public.eventos_republicar_sem_destino(text, int) to service_role;

-- -----------------------------------------------------------------------------
-- 4.1b Segredo do cron do despachante conferido no Vault. O job do pg_cron manda
--      o valor de `promo_eventos_cron_secret` em `x-cron-secret`; a edge pergunta
--      aqui se vale. O segredo fica num lugar só (sem cópia em env var da edge
--      para sair de sincronia) e o valor nunca sai do banco: só o booleano.
--      Sem o Vault (ou sem o segredo), devolve false — a edge cai na env var.
-- -----------------------------------------------------------------------------
create or replace function public.eventos_cron_valido(p_token text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_token is null or length(p_token) < 32 or to_regclass('vault.decrypted_secrets') is null then
    return false;
  end if;
  return exists (
    select 1 from vault.decrypted_secrets s
     where s.name = 'promo_eventos_cron_secret' and s.decrypted_secret = p_token
  );
end;
$$;
revoke all on function public.eventos_cron_valido(text) from public, anon, authenticated;
grant execute on function public.eventos_cron_valido(text) to service_role;

-- -----------------------------------------------------------------------------
-- 4.1c Segredo de destino lido do Vault. Para o projeto que não consegue gravar
--      env var na edge: o segredo do destino fica no Vault com o nome
--      lower(segredo_env) (ex.: PROMO_EVENTOS_HMAC_CHAMPIONS ->
--      promo_eventos_hmac_champions). Só devolve segredo de um nome que algum
--      destino de fato usa, e só para service_role (a própria edge).
-- -----------------------------------------------------------------------------
create or replace function public.eventos_segredo_destino(p_nome text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v text;
begin
  if p_nome is null or p_nome !~ '^PROMO_EVENTOS_[A-Z0-9_]+$'
     or to_regclass('vault.decrypted_secrets') is null
     or not exists (select 1 from public.evento_destinos d where d.segredo_env = p_nome) then
    return null;
  end if;
  select s.decrypted_secret into v
    from vault.decrypted_secrets s
   where s.name = lower(p_nome)
   limit 1;
  return v;
end;
$$;
revoke all on function public.eventos_segredo_destino(text) from public, anon, authenticated;
grant execute on function public.eventos_segredo_destino(text) to service_role;

-- -----------------------------------------------------------------------------
-- 4.1d Cadastro de destino pelo servidor (E019). O destino (url, tipos, NOME da
--      variavel do segredo) era so por INSERT a mao na migration; cada sistema que
--      entra na malha precisava de uma migration para cadastrar o proprio par.
--      Estas duas RPCs fazem o que o painel do Finance faz (is_user_admin), em
--      versao service_role: quem chama e a edge do dono dos segredos, nao o app.
--      O segredo em si nunca passa por aqui — so o NOME da variavel de ambiente.
--      Upsert por `nome` (evento_destinos.nome e a PK), entao rodar duas vezes
--      deixa o mesmo destino.
-- -----------------------------------------------------------------------------
create or replace function public.eventos_destino_salvar(
  p_nome text,
  p_url text,
  p_tipos text[],
  p_segredo_env text,
  p_ativo boolean default true,
  p_max_tentativas int default 8
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text := nullif(btrim(coalesce(p_nome, '')), '');
  v_tipo text;
begin
  if v_nome is null then
    raise exception 'nome_obrigatorio' using errcode = '22023';
  end if;
  if p_url is null
     or not (p_url ~ '^https://' or p_url ~ '^http://(localhost|127\.0\.0\.1)(:|/|$)') then
    raise exception 'url_invalida: % (https ou localhost/127.0.0.1)', p_url using errcode = '22023';
  end if;
  if p_tipos is null or cardinality(p_tipos) = 0 then
    raise exception 'tipos_obrigatorios' using errcode = '22023';
  end if;
  foreach v_tipo in array p_tipos loop
    if v_tipo is null or (v_tipo <> '*' and v_tipo !~ '^[a-z0-9_]+(\.[a-z0-9_]+)+$') then
      raise exception 'tipo_invalido: %', v_tipo using errcode = '22023';
    end if;
  end loop;
  if p_segredo_env is null or p_segredo_env !~ '^PROMO_EVENTOS_[A-Z0-9_]+$' then
    raise exception 'segredo_env_invalido: %', p_segredo_env using errcode = '22023';
  end if;
  if p_max_tentativas is null or p_max_tentativas not between 1 and 20 then
    raise exception 'max_tentativas_invalido: %', p_max_tentativas using errcode = '22023';
  end if;

  insert into public.evento_destinos (nome, url, tipos, segredo_env, ativo, max_tentativas)
  values (v_nome, p_url, p_tipos, p_segredo_env, coalesce(p_ativo, true), p_max_tentativas)
  on conflict (nome) do update set
    url = excluded.url,
    tipos = excluded.tipos,
    segredo_env = excluded.segredo_env,
    ativo = excluded.ativo,
    max_tentativas = excluded.max_tentativas;
  return v_nome;
end;
$$;
revoke all on function public.eventos_destino_salvar(text, text, text[], text, boolean, int) from public, anon, authenticated;
grant execute on function public.eventos_destino_salvar(text, text, text[], text, boolean, int) to service_role;

-- Ativar/desativar pelo nome do destino. Destino desativado sai da reserva do
-- despachante (eventos_reservar_lote filtra d.ativo) e deixa de receber entrega
-- nova; as entregas pendentes dele ficam paradas, nao mortas.
create or replace function public.eventos_destino_ativar(p_nome text, p_ativo boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text := nullif(btrim(coalesce(p_nome, '')), '');
begin
  if v_nome is null or p_ativo is null then
    raise exception 'parametro_invalido' using errcode = '22023';
  end if;
  if not exists (select 1 from public.evento_destinos d where d.nome = v_nome) then
    raise exception 'destino_inexistente: %', v_nome using errcode = '22023';
  end if;
  update public.evento_destinos set ativo = p_ativo where nome = v_nome;
  return p_ativo;
end;
$$;
revoke all on function public.eventos_destino_ativar(text, boolean) from public, anon, authenticated;
grant execute on function public.eventos_destino_ativar(text, boolean) to service_role;

-- -----------------------------------------------------------------------------
-- 4.2 Saúde da fila (E016): uma linha por destino. `sem_destino` é o total de
--     publicações que não tinham destino ativo e ainda não foram republicadas
--     (eventos_republicar_sem_destino) — essas não têm destino por
--     definição, então o número repete em todas as linhas de propósito.
--     `idade_minutos` é a idade da mensagem mais velha ainda por entregar.
-- -----------------------------------------------------------------------------
create or replace view public.evento_fila_saude with (security_invoker = true) as
select d.nome                                                           as destino,
       d.ativo,
       count(*) filter (where e.status = 'pendente')                    as pendentes,
       count(*) filter (where e.status in ('erro', 'enviando') and e.ultimo_erro is not null) as com_erro,
       count(*) filter (where e.status = 'morto')                       as mortos,
       (select count(*) from public.evento_publicacao_falha f where f.motivo = 'sem_destino' and f.republicado_em is null) as sem_destino,
       coalesce(round(extract(epoch from (now() - min(o.ocorrido_em)
         filter (where e.status in ('pendente', 'erro', 'enviando')))) / 60.0, 2), 0) as idade_minutos
  from public.evento_destinos d
  left join public.outbox_entregas e on e.destino = d.nome
  left join public.outbox o on o.evento_id = e.evento_id
 group by d.nome, d.ativo;
revoke all on public.evento_fila_saude from public, anon, authenticated;
grant select on public.evento_fila_saude to service_role;

-- 4.2.1 A mesma saúde com `motivo` (E074/E077/E096). O aceite de E077/E096 le
--       `select count(*) from evento_fila_saude where motivo = 'sem_destino'` = 1,
--       e a view por destino acima nao tem essa coluna: somar publicacoes nao
--       responde "qual problema esta acontecendo". Esta view troca a contagem por
--       uma linha por motivo, entao o filtro vale e o painel distingue
--       publicacao sem destino, entrega com erro/morta e inbox parada com erro.
--       `destino` nulo = o problema nao e de um destino so.
--       0.23.0: 'sem_tratador' (aviso recebido que ninguem trata; o tipo e a origem
--       estao em evento_inbox_sem_tratador), e `inbox_com_erro` so aparece quando ha
--       erro: antes vinha sempre, com zero, e "sem linha" nunca queria dizer "em dia".
create or replace view public.evento_fila_motivos with (security_invoker = true) as
select 'sem_destino'::text                              as motivo,
       null::text                                       as destino,
       count(*)::bigint                                 as quantidade,
       min(f.criado_em)                                 as mais_antiga
  from public.evento_publicacao_falha f
 where f.motivo = 'sem_destino' and f.republicado_em is null
 group by 1
union all
select 'entrega_morta', e.destino, count(*), min(e.proxima_tentativa_em)
  from public.outbox_entregas e
 where e.status = 'morto'
 group by e.destino
union all
select 'entrega_com_erro', e.destino, count(*), min(e.proxima_tentativa_em)
  from public.outbox_entregas e
 where e.status = 'erro'
 group by e.destino
union all
select 'inbox_com_erro', null, count(*), min(x.primeiro_em)
  from public.evento_inbox_erros x
 where x.resolvido_em is null
having count(*) > 0
union all
select 'sem_tratador', null, count(*), min(i.recebido_em)
  from public.evento_inbox i
 where i.processado_em is null and i.motivo = 'sem_tratador'
having count(*) > 0;
revoke all on public.evento_fila_motivos from public, anon, authenticated;
grant select on public.evento_fila_motivos to service_role;

-- 4.2.2 Tipo recebido que ninguem trata (0.23.0): uma linha por tipo e origem. Junta
--       o motivo do kit com o erro `tipo_nao_tratado` que o tratador proprio de cada
--       sistema levanta (Champions, Finance, Estoki): a pergunta e uma so.
create or replace view public.evento_inbox_sem_tratador with (security_invoker = true) as
select i.tipo,
       i.origem,
       count(*)::bigint   as quantidade,
       min(i.recebido_em) as mais_antigo,
       max(i.recebido_em) as mais_recente
  from public.evento_inbox i
 where i.processado_em is null
   and (i.motivo = 'sem_tratador'
        or exists (select 1 from public.evento_inbox_erros x
                    where x.evento_id = i.evento_id and x.resolvido_em is null
                      and x.erro like 'tipo_nao_tratado%'))
 group by i.tipo, i.origem;
revoke all on public.evento_inbox_sem_tratador from public, anon, authenticated;
grant select on public.evento_inbox_sem_tratador to service_role;

-- -----------------------------------------------------------------------------
-- 4.3 Teste de rota (0.20.0). Destino cadastrado, senha gravada e cron ativo nao
--     provam que a rota entrega: cada rota quebrada da malha estava quebrada numa
--     peca diferente (endereco, senha de quem envia, senha de quem recebe, cron)
--     e so se descobria quando um fato real nao chegava. `eventos_rota_testar`
--     poe na fila um aviso do tipo `kit.rota.teste` para o destino, que percorre
--     o MESMO caminho de um fato real: outbox -> despachante assinado -> POST ->
--     recebedor. O desfecho fica em outbox_entregas e aparece em
--     `evento_rota_saude` (lado de quem envia) e `evento_rota_entrada` (lado de
--     quem recebe).
--
--     O teste nao depende de `evento_destinos.tipos` (o destino nao precisa
--     assinar o tipo de teste) e so vai a destino ATIVO. Enquanto um teste do
--     destino ainda esta na fila, outro nao entra: rota quebrada nao empilha;
--     pedir de novo so adianta a proxima tentativa do teste que ja esta la.
--     `p_origem` e o nome do sistema que envia (o mesmo `origem` dos fatos dele).
--     Agendar e de cada sistema, na migration de adocao (o nome do sistema muda):
--       select cron.schedule('promo-eventos-teste-de-rota', '7 9 * * *',
--         $cron$select public.eventos_rota_testar('<sistema>')$cron$);
-- -----------------------------------------------------------------------------
create or replace function public.eventos_rota_testar(p_origem text, p_destino text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  d        record;
  v_origem text := nullif(btrim(coalesce(p_origem, '')), '');
  v_id     uuid;
  v_ret    jsonb := '[]'::jsonb;
begin
  if v_origem is null then
    raise exception 'origem_obrigatoria' using errcode = '22023';
  end if;
  if p_destino is not null
     and not exists (select 1 from public.evento_destinos x where x.nome = p_destino) then
    raise exception 'destino_inexistente: %', p_destino using errcode = '22023';
  end if;
  for d in
    select x.nome, x.ativo from public.evento_destinos x
     where p_destino is null or x.nome = p_destino
     order by x.nome
  loop
    if not d.ativo then
      v_ret := v_ret || jsonb_build_object('destino', d.nome, 'resultado', 'desligado');
      continue;
    end if;
    v_id := null;
    select o.evento_id into v_id
      from public.outbox o
      join public.outbox_entregas e on e.evento_id = o.evento_id
     where o.tipo = 'kit.rota.teste' and e.destino = d.nome
       and e.status in ('pendente', 'enviando', 'erro')
     limit 1;
    if v_id is not null then
      -- Teste anterior parado em erro (esperando a vez): tenta de novo AGORA e
      -- limpa o motivo antigo, senao quem acabou de consertar a rota continuaria
      -- vendo `falhando` ate a proxima tentativa. As tentativas nao zeram.
      update public.outbox_entregas e
         set status = 'pendente', proxima_tentativa_em = now(), ultimo_erro = null
       where e.evento_id = v_id and e.destino = d.nome and e.status = 'erro';
      v_ret := v_ret || jsonb_build_object('destino', d.nome, 'resultado', 'em_andamento', 'evento_id', v_id);
      continue;
    end if;
    v_id := gen_random_uuid();
    -- correlacao_id: recebedor em envelope v2 recusa aviso sem ela.
    insert into public.outbox (evento_id, tipo, versao, origem, ids, dados, chave_unica)
    values (v_id, 'kit.rota.teste', 1, v_origem,
            jsonb_build_object('rota_teste_id', v_id::text, 'correlacao_id', v_id::text),
            jsonb_build_object('destino', d.nome),
            'rota:' || d.nome || ':' || v_id::text);
    insert into public.outbox_entregas (evento_id, destino) values (v_id, d.nome);
    v_ret := v_ret || jsonb_build_object('destino', d.nome, 'resultado', 'enfileirado', 'evento_id', v_id);
  end loop;
  return v_ret;
end;
$$;
revoke all on function public.eventos_rota_testar(text, text) from public, anon, authenticated;
grant execute on function public.eventos_rota_testar(text, text) to service_role;

-- Saude por rota, do lado de quem ENVIA: o ultimo teste de cada destino e a
-- ultima entrega de fato real. `situacao`: 'ok' (ultimo teste entregue),
-- 'falhando' (ultimo teste com erro ou morto; o motivo esta em
-- `ultimo_teste_erro`), 'aguardando' (na fila, ainda sem tentativa com erro),
-- 'sem_teste' (nunca testada) e 'desligado' (destino inativo).
create or replace view public.evento_rota_saude with (security_invoker = true) as
select d.nome                                                   as destino,
       d.ativo,
       case when not d.ativo then 'desligado'
            when t.status is null then 'sem_teste'
            when t.status = 'entregue' then 'ok'
            when t.status in ('pendente', 'enviando') and t.ultimo_erro is null then 'aguardando'
            else 'falhando' end                                 as situacao,
       t.pedido_em                                              as ultimo_teste_em,
       t.status                                                 as ultimo_teste_status,
       t.entregue_em                                            as ultimo_teste_entregue_em,
       t.ultimo_erro                                            as ultimo_teste_erro,
       r.ultima_entrega_real_em
  from public.evento_destinos d
  left join lateral (
    select o.ocorrido_em as pedido_em, e.status, e.entregue_em, e.ultimo_erro
      from public.outbox_entregas e
      join public.outbox o on o.evento_id = e.evento_id
     where e.destino = d.nome and o.tipo = 'kit.rota.teste'
     order by o.ocorrido_em desc
     limit 1
  ) t on true
  left join lateral (
    select max(e.entregue_em) as ultima_entrega_real_em
      from public.outbox_entregas e
      join public.outbox o on o.evento_id = e.evento_id
     where e.destino = d.nome and e.status = 'entregue' and o.tipo <> 'kit.rota.teste'
  ) r on true;
revoke all on public.evento_rota_saude from public, anon, authenticated;
grant select on public.evento_rota_saude to service_role;

-- O mesmo, do lado de quem RECEBE: de quais sistemas chegou teste e quando.
create or replace view public.evento_rota_entrada with (security_invoker = true) as
select i.origem,
       max(i.recebido_em) as ultimo_teste_recebido_em,
       count(*)::bigint   as testes_recebidos
  from public.evento_inbox i
 where i.tipo = 'kit.rota.teste'
 group by i.origem;
revoke all on public.evento_rota_entrada from public, anon, authenticated;
grant select on public.evento_rota_entrada to service_role;

-- -----------------------------------------------------------------------------
-- 5. GRANT + RLS + policy: só service_role (edges e gatilhos). O app não lê nem
--    escreve a fila; painel de saúde da fila, se vier, entra com o promo-acessos.
-- -----------------------------------------------------------------------------
alter table public.evento_destinos enable row level security;
alter table public.outbox          enable row level security;
alter table public.outbox_entregas enable row level security;
alter table public.evento_inbox    enable row level security;
alter table public.evento_publicacao_falha enable row level security;
alter table public.evento_inbox_erros enable row level security;
alter table public.contratos_produzidos enable row level security;
revoke all on public.evento_destinos, public.outbox, public.outbox_entregas, public.evento_inbox,
  public.evento_publicacao_falha, public.evento_inbox_erros, public.contratos_produzidos
  from anon, authenticated;
revoke all on sequence public.evento_publicacao_falha_id_seq from anon, authenticated;
grant all on public.evento_destinos, public.outbox, public.outbox_entregas, public.evento_inbox,
  public.evento_publicacao_falha, public.evento_inbox_erros to service_role;
grant select, insert, update on public.contratos_produzidos to service_role;
grant usage on sequence public.evento_publicacao_falha_id_seq to service_role;
-- Sem policy para anon/authenticated = nenhuma linha (deny por padrão); service_role ignora RLS.
