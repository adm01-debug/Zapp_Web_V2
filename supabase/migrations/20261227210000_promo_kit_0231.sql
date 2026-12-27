-- 20261227210000_promo_kit_0231
--
-- Leva o banco do Zapp ao kit promo-tarefas 0.23.1 (o repositorio estava na 0.19.26).
--
-- CAUSA
--   1. O DP avisa troca de cargo (`colaborador.cargo.alterado`) e ferias, e o kit
--      instalado so aplicava criado, atualizado e desligado: o cargo novo se perdia
--      calado, e com ele o papel e o responsavel pela tarefa.
--   2. Evento sem quem trate, ou com tratador que falhou, sumia: a inbox nao guardava
--      o motivo. Agora fica em `evento_fila_motivos` / `evento_inbox_erros` e volta por
--      `eventos_reprocessar_entrada` / `eventos_reprocessar_sem_tratador`.
--   3. O espelho `external_collaborators` de producao nasceu em outro formato e nao tem
--      as colunas que `external_sync_colaborador` grava (`source`, `synced_at`) nem a
--      chave unica do `on conflict`: todo evento de colaborador falharia.
--
-- O QUE ENTRA, NESTA ORDEM E NA MESMA TRANSACAO
--   A. promo_acessos_modelo.sql            (copia sem alteracao)
--   B. promo_eventos_modelo.sql            (copia sem alteracao)
--   C. promo_tarefas_modelo.sql            (copia sem alteracao)
--   D. promo_tarefas_regras_semente.sql    (copia sem alteracao; nao grava nem liga regra)
--   E. acrescimos do Zapp: colunas do espelho, execucao das funcoes de acesso, escrita do
--      administrador no de-para, tratador unico da inbox e a retirada dos dois gatilhos
--      que faziam esse papel.
--   As copias vivem em supabase/promo-tarefas/ com hash em .promo-tarefas.lock.
--
-- CONFERIDO EM PRODUCAO ANTES (26/12/2026, so leitura): as 77 funcoes do kit que existem
-- no banco sao identicas ao modelo 0.19.26, sem adaptacao local a perder; `evento_inbox`
-- esta vazia; `acesso_usuario` tem 15 pessoas, preservadas (o ensaio cobre linha antiga).
--
-- REAPLICAVEL. Sem begin/commit: quem aplica (docs/agentes/banco.md) ja abre a transacao.
-- Nenhum dado e apagado. Volta: roteiro ensaiado que devolve as 17 funcoes trocadas e os
-- dois gatilhos (guardado com o estado anterior, fora do repositorio); colunas e tabelas
-- novas ficam.

-- #############################################################################
-- A. promo_acessos_modelo.sql
-- #############################################################################

-- =============================================================================
-- promo-acessos — migration-MODELO (E027 · desenho de acessos §4.5/§4.9)
--
-- DONO de `acesso_usuario`, `acesso_papeis`, `acesso_delegacao` e `acesso_auditoria`.
-- Cada sistema copia este arquivo para
-- `supabase/migrations/<versao sem colisao>_promo_acessos.sql` ANTES do modelo de
-- tarefas: `promo_tarefas_modelo.sql` aborta (`ERRO acesso_usuario_ausente`) sem
-- esta tabela. Ordem completa: acessos -> eventos -> tarefas -> chaves mestras.
--
-- Vocabulario (E027 §1), que aqui e o desenho de TODAS as tabelas:
--   acesso_usuario.user_id         = conta/login (= auth.uid(); id do auth.users)
--   acesso_usuario.colaborador_id  = pessoa no DP V3 (= dp_colaborador_id)
--   acesso_usuario.chefe_id        = pessoa do chefe (references colaborador_id)
--   acesso_usuario.time_id         = time do DP (taxonomia Parte 4.0)
-- `acesso_papeis.colaborador_id` segue o id da PESSOA: papel e do colaborador, nao
-- da conta; a conta pode ser recriada sem perder o papel.
--
-- Divisao: este arquivo e o dono do dado de identidade. O DP V3 alimenta
-- (colaborador.*, acesso.*); os demais sistemas LEEM por `acesso_meu_colaborador_id`
-- / `acesso_pode`, nunca por SELECT direto no app.
--
-- Producao: este repositorio nao tem banco. O DDL nasce como migration na PR de
-- adocao de cada sistema.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tabelas
-- -----------------------------------------------------------------------------
create table if not exists public.acesso_usuario (
  -- 0.19.30: a conta e `auth_user_id` (desenho do E031, que ja esta em producao no
  -- Finance). `user_id` e o nome canonico do E027 e por isso a PK logica, mas fica
  -- SEM default e SEM not null: `user_id` = auth.uid() so e verdade numa sessao
  -- logada; a linha do colaborador (sem login ainda) nasce pelo DP com user_id nulo.
  auth_user_id    uuid unique,                            -- conta/login (auth.users.id)
  user_id         uuid unique,                            -- espelho canonico de auth_user_id
  colaborador_id  uuid unique,                            -- pessoa (DP V3)
  dp_colaborador_id uuid unique,                          -- nome canonico da pessoa no E027
  email           text not null default '',
  ativo           boolean not null default true,
  valido_ate      timestamptz,
  departamento_id text,
  time_id         text,
  chefe_id        uuid,                                   -- pessoa do chefe (DP); sem FK, ver abaixo
  cargo_id        text,
  situacao        text,
  dp_atualizado_em timestamptz,
  atualizado_em   timestamptz not null default now()
);

-- Reaplicacao em banco que ja tem `acesso_usuario` no desenho antigo (só
-- colaborador_id/auth_user_id/email/ativo): acrescenta o que falta em vez de abortar.
do $$
begin
  if to_regclass('public.acesso_usuario') is null then
    return;
  end if;
  execute 'alter table public.acesso_usuario add column if not exists user_id uuid';
  execute 'alter table public.acesso_usuario add column if not exists auth_user_id uuid';
  execute 'alter table public.acesso_usuario add column if not exists dp_colaborador_id uuid';
  execute 'alter table public.acesso_usuario add column if not exists departamento_id text';
  execute 'alter table public.acesso_usuario add column if not exists time_id text';
  execute 'alter table public.acesso_usuario add column if not exists chefe_id uuid';
  execute 'alter table public.acesso_usuario add column if not exists cargo_id text';
  execute 'alter table public.acesso_usuario add column if not exists situacao text';
  execute 'alter table public.acesso_usuario add column if not exists dp_atualizado_em timestamptz';
  execute 'alter table public.acesso_usuario add column if not exists atualizado_em timestamptz not null default now()';
end
$$;

-- Desenho antigo: a conta estava em `auth_user_id`. Espelha para `user_id`, que e
-- o nome canonico, e preenche a pessoa nos dois nomes.
update public.acesso_usuario
   set user_id = auth_user_id
 where user_id is null and auth_user_id is not null;
update public.acesso_usuario
   set auth_user_id = user_id
 where auth_user_id is null and user_id is not null;
update public.acesso_usuario
   set dp_colaborador_id = colaborador_id
 where dp_colaborador_id is null and colaborador_id is not null;
update public.acesso_usuario
   set colaborador_id = dp_colaborador_id
 where colaborador_id is null and dp_colaborador_id is not null;

create unique index if not exists acesso_usuario_user_id_uidx
  on public.acesso_usuario (user_id) where user_id is not null;
create unique index if not exists acesso_usuario_auth_user_id_uidx
  on public.acesso_usuario (auth_user_id) where auth_user_id is not null;
create unique index if not exists acesso_usuario_dp_uidx
  on public.acesso_usuario (dp_colaborador_id) where dp_colaborador_id is not null;
create unique index if not exists acesso_usuario_colaborador_uidx
  on public.acesso_usuario (colaborador_id) where colaborador_id is not null;
create index if not exists acesso_usuario_time_idx on public.acesso_usuario (time_id);
create index if not exists acesso_usuario_dp_idx   on public.acesso_usuario (dp_colaborador_id);
create index if not exists acesso_usuario_chefe_idx on public.acesso_usuario (chefe_id);
-- A conta do login tem de ter um unico dono, que e o que o PostgREST/RLS espera: `user_id`
-- e unico e e a conta. `auth_user_id` continua sendo o nome do desenho do E031.
create unique index if not exists acesso_usuario_conta_uidx
  on public.acesso_usuario (coalesce(user_id, auth_user_id))
  where coalesce(user_id, auth_user_id) is not null;
-- Uma pessoa = uma linha. Sem isto, dois UPDATE do DP criam duas linhas da mesma
-- pessoa e a permissao passa a depender da ordem da consulta.

-- `chefe_id` guarda a PESSOA do chefe (`colaborador_id`), nao a conta: e o que o DP entrega
-- e o que `tarefas_pode` / `tarefas_pode_mudar_prazo` comparam. A conta do chefe se resolve
-- por `acesso_usuario.user_id where colaborador_id = chefe_id`.
-- SEM chave estrangeira (0.23.1): os avisos do DP nao vem em ordem de hierarquia. Com ela
-- (mesmo NOT VALID, que confere linha nova), o aviso de quem tem chefe ainda fora do espelho
-- falhava inteiro, e com ele cargo, departamento e situacao. Chefe que ainda nao chegou fica
-- so anotado: `tarefas_disponivel` diz que nao ha a quem entregar e a tarefa vai para a fila.
alter table public.acesso_usuario drop constraint if exists acesso_usuario_chefe_fk;

-- Papel por SISTEMA (colaborador_id = pessoa). Um colaborador pode ter papeis
-- diferentes em sistemas diferentes; `ativo` + `valido_ate` recortam no tempo e
-- `origem_evento_id` deixa rastro de qual evento do DP provisionou/revogou.
create table if not exists public.acesso_papeis (
  id              uuid primary key default gen_random_uuid(),
  colaborador_id  uuid not null,
  sistema         text not null,
  papel           text not null,
  ativo           boolean not null default true,
  desde           timestamptz not null default now(),
  valido_ate      timestamptz,
  origem_evento_id uuid,
  atualizado_em   timestamptz not null default now(),
  unique (colaborador_id, sistema, papel)
);
create index if not exists acesso_papeis_papel_idx on public.acesso_papeis (papel) where ativo;
create index if not exists acesso_papeis_colaborador_idx on public.acesso_papeis (colaborador_id) where ativo;

-- Delegacao: A empresta os papeis para B numa janela. Usada para ferias e para
-- aprovar tarefa de quem esta fora; `revogada_em` fecha antes do fim da janela.
create table if not exists public.acesso_delegacao (
  id               uuid primary key default gen_random_uuid(),
  de_colaborador   uuid not null,
  para_colaborador uuid not null,
  papeis           text[] not null default '{}',
  inicio           timestamptz not null default now(),
  fim              timestamptz not null,
  criado_em        timestamptz not null default now(),
  revogada_em      timestamptz,
  check (para_colaborador <> de_colaborador),
  check (fim > inicio)
);
create index if not exists acesso_delegacao_para_idx
  on public.acesso_delegacao (para_colaborador, inicio, fim) where revogada_em is null;

-- Auditoria: append-only. Nao ha UPDATE nem DELETE concedido a ninguem, e a coluna
-- `tenant_id` preserva a empresa de quem mudou (o E031 vive num banco multiempresa).
create table if not exists public.acesso_auditoria (
  id            bigserial primary key,
  tenant_id     uuid,
  entidade      text not null,
  entidade_id   text,
  acao          text not null,
  colaborador_id uuid,
  ator_user_id  uuid,                         -- conta que fez (auth.uid()), pode ser null (evento do DP)
  antes         jsonb,
  depois        jsonb,
  origem        text,                          -- 'app' | 'dp' | 'edge:<nome>' | 'migration'
  criado_em     timestamptz not null default now()
);
create index if not exists acesso_auditoria_entidade_idx on public.acesso_auditoria (entidade, entidade_id, criado_em desc);
create index if not exists acesso_auditoria_colaborador_idx on public.acesso_auditoria (colaborador_id, criado_em desc);

-- -----------------------------------------------------------------------------
-- 2. Funcoes de identidade e permissao
--
-- Toda funcao aqui e SECURITY DEFINER com `set search_path = ''` (aceite E027:
-- `select count(*) from pg_proc where prosecdef and proconfig is null` = 0). Sem
-- isso, tabela/view criada num schema do usuario sequestra a resolucao de nome.
-- -----------------------------------------------------------------------------

-- Quem sou eu, como PESSOA: a conta logada -> colaborador do DP.
-- Conta inativa ou vencida = ninguem (corrige K5: login que continua valendo
-- depois do desligamento nao enxerga nada).
create or replace function public.acesso_meu_colaborador_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.colaborador_id
    from public.acesso_usuario u
   where (u.user_id = auth.uid() or u.auth_user_id = auth.uid())
     and u.ativo
     and (u.valido_ate is null or u.valido_ate > now())
$$;

-- Conta logada. `chefe_id` guarda PESSOA; para comparar com ele use
-- `acesso_meu_colaborador_id()`.
create or replace function public.acesso_minha_conta_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.user_id
    from public.acesso_usuario u
   where (u.user_id = auth.uid() or u.auth_user_id = auth.uid())
     and u.ativo
     and (u.valido_ate is null or u.valido_ate > now())
$$;

-- Chefe de um time, como pessoa. `chefe_id` ja guarda a pessoa; a funcao existe
-- para nao espalhar join de time pelo app. Nulo quando o time nao tem chefe.
create or replace function public.acesso_chefe_id(p_time_id text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.chefe_id
    from public.acesso_usuario u
   where u.time_id = p_time_id
     and u.chefe_id is not null
     and u.ativo
   limit 1
$$;

-- Papeis ativos do colaborador, com a delegacao somada (quem esta de ferias
-- empresta os papeis). `p_sistema` nulo = todos.
create or replace function public.acesso_meus_papeis(p_sistema text default null)
returns table (sistema text, papel text, origem text)
language sql
stable
security definer
set search_path = ''
as $$
  with eu as (select public.acesso_meu_colaborador_id() as id),
  direto as (
    select p.sistema, p.papel, 'proprio'::text as origem
      from public.acesso_papeis p, eu
     where p.colaborador_id = eu.id
       and p.ativo
       and (p.valido_ate is null or p.valido_ate > now())
       and (p_sistema is null or p.sistema = p_sistema)
  ),
  delegado as (
    select p.sistema, p.papel, 'delegado'::text as origem
      from public.acesso_delegacao d
      join public.acesso_papeis p on p.colaborador_id = d.de_colaborador
      , eu
     where d.para_colaborador = eu.id
       and d.revogada_em is null
       and now() between d.inicio and d.fim
       and (cardinality(d.papeis) = 0 or p.papel = any (d.papeis))
       and p.ativo
       and (p.valido_ate is null or p.valido_ate > now())
       and (p_sistema is null or p.sistema = p_sistema)
  )
  select * from direto
  union
  select * from delegado;
$$;

-- Tem o papel (no sistema, se informado)?
create or replace function public.acesso_tem_papel(p_papel text, p_sistema text default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.acesso_meus_papeis(p_sistema) m
     where m.papel = p_papel or m.papel = '*'
  )
$$;

-- Gancho generico de permissao (E027 §4.9). `p_escopo` declara o recorte da acao:
--   '*'      nivel N — qualquer um (papel `*` ou admin do sistema)
--   'P'      nivel P — so o proprio (`p_alvo` = colaborador dono do objeto)
--   'T'      nivel T — o meu time (`p_time` = time do objeto)
--   'D'      nivel D — delegacao ativa cobrindo `p_alvo`
-- Ordem: `*` > 'P' > 'T' > 'D'. O papel exigido e o nome do sistema + '*' (papel
-- curinga do sistema) quando o escopo pede alem do proprio.
create or replace function public.acesso_pode(
  p_entidade text,
  p_acao text,
  p_alvo uuid default null,
  p_time text default null,
  p_sistema text default null,
  p_escopo text default 'P'
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_sistema text := coalesce(nullif(btrim(coalesce(p_sistema, '')), ''), nullif(btrim(coalesce(p_entidade, '')), ''));
  v_eu      uuid := public.acesso_meu_colaborador_id();
  v_time    text;
begin
  if p_entidade is null or btrim(p_entidade) = '' or p_acao is null or btrim(p_acao) = '' then
    raise exception 'acesso_pode_sem_entidade_ou_acao' using errcode = '22023';
  end if;
  if public.acesso_tem_papel('*', v_sistema) or public.acesso_tem_papel('admin', v_sistema) then
    return true;
  end if;
  if v_eu is null then
    return false;                                   -- sem conta valida: negado
  end if;
  if p_escopo = 'P' then
    return p_alvo is not null and p_alvo = v_eu;
  end if;
  if p_escopo = 'T' then
    select u.time_id into v_time from public.acesso_usuario u where u.colaborador_id = v_eu;
    return v_time is not null and (p_time is null or p_time = v_time);
  end if;
  if p_escopo = 'D' then
    return exists (
      select 1 from public.acesso_delegacao d
       where d.para_colaborador = v_eu
         and d.de_colaborador = p_alvo
         and d.revogada_em is null
         and now() between d.inicio and d.fim);
  end if;
  raise exception 'acesso_pode_escopo_invalido: %', p_escopo using errcode = '22023';
end;
$$;

-- Auditoria a partir do app/edge. Devolve o id gravado. `antes`/`depois` vao como
-- jsonb; a conta vem do login, nunca do corpo da chamada.
create or replace function public.acesso_auditar(
  p_entidade text,
  p_entidade_id text,
  p_acao text,
  p_colaborador_id uuid default null,
  p_antes jsonb default null,
  p_depois jsonb default null,
  p_origem text default 'app',
  p_tenant_id uuid default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  if nullif(btrim(coalesce(p_entidade, '')), '') is null
     or nullif(btrim(coalesce(p_acao, '')), '') is null then
    raise exception 'auditoria_sem_entidade_ou_acao' using errcode = '22023';
  end if;
  insert into public.acesso_auditoria
    (tenant_id, entidade, entidade_id, acao, colaborador_id, ator_user_id, antes, depois, origem)
  values
    (p_tenant_id, btrim(p_entidade), p_entidade_id, btrim(p_acao),
     coalesce(p_colaborador_id, public.acesso_meu_colaborador_id()), auth.uid(),
     p_antes, p_depois, coalesce(p_origem, 'app'))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.acesso_auditar(text, text, text, uuid, jsonb, jsonb, text, uuid) from public, anon;
grant execute on function public.acesso_auditar(text, text, text, uuid, jsonb, jsonb, text, uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. GRANT + RLS + policy
--
-- Regra: o app LE a propria linha e os proprios papeis; nunca a tabela inteira.
-- Escrita de identidade e do DP V3 (service_role, via edge) — o app do usuario
-- nao cria nem muda papel, senao qualquer sessao vira admin.
-- -----------------------------------------------------------------------------
alter table public.acesso_usuario    enable row level security;
alter table public.acesso_papeis     enable row level security;
alter table public.acesso_delegacao  enable row level security;
alter table public.acesso_auditoria  enable row level security;

revoke all on public.acesso_usuario, public.acesso_papeis, public.acesso_delegacao,
  public.acesso_auditoria from anon, authenticated;
revoke all on sequence public.acesso_auditoria_id_seq from anon, authenticated;
grant select on public.acesso_usuario, public.acesso_papeis, public.acesso_delegacao
  to authenticated;
grant all on public.acesso_usuario, public.acesso_papeis, public.acesso_delegacao,
  public.acesso_auditoria to service_role;
grant usage on sequence public.acesso_auditoria_id_seq to service_role;

-- Time de quem esta logado, para a policy abaixo. A policy lia a propria tabela e o
-- Postgres recusa ("infinite recursion detected in policy"): nenhum usuario logado
-- conseguia ler acesso_usuario, nem a propria linha (0.23.0).
create or replace function public.acesso_meu_time_id()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.time_id
    from public.acesso_usuario u
   where (u.user_id = auth.uid() or u.auth_user_id = auth.uid())
     and u.ativo
     and (u.valido_ate is null or u.valido_ate > now())
   limit 1
$$;
revoke all on function public.acesso_meu_time_id() from public, anon;
grant execute on function public.acesso_meu_time_id() to authenticated, service_role;

-- acesso_usuario: vejo a minha linha; vejo tambem as linhas dos meus colegas de
-- time (a fila sem dono precisa saber quem e quem), mas so leitura.
drop policy if exists acesso_usuario_ler_proprio on public.acesso_usuario;
create policy acesso_usuario_ler_proprio on public.acesso_usuario
  for select to authenticated
  using (user_id = auth.uid() or auth_user_id = auth.uid());

drop policy if exists acesso_usuario_ler_time on public.acesso_usuario;
create policy acesso_usuario_ler_time on public.acesso_usuario
  for select to authenticated
  using (
    time_id is not null and time_id = public.acesso_meu_time_id()
  );

-- O app atualiza apenas contato proprio (email/apelido do perfil); ativo, papel,
-- chefe e time sao do DP.
drop policy if exists acesso_usuario_atualizar_proprio on public.acesso_usuario;
create policy acesso_usuario_atualizar_proprio on public.acesso_usuario
  for update to authenticated
  using (user_id = auth.uid() or auth_user_id = auth.uid())
  with check (user_id = auth.uid() or auth_user_id = auth.uid());
revoke update on public.acesso_usuario from authenticated;
grant update (email) on public.acesso_usuario to authenticated;

drop policy if exists acesso_papeis_ler_proprio on public.acesso_papeis;
create policy acesso_papeis_ler_proprio on public.acesso_papeis
  for select to authenticated
  using (colaborador_id = public.acesso_meu_colaborador_id());

drop policy if exists acesso_delegacao_ler_minhas on public.acesso_delegacao;
create policy acesso_delegacao_ler_minhas on public.acesso_delegacao
  for select to authenticated
  using (para_colaborador = public.acesso_meu_colaborador_id()
      or de_colaborador = public.acesso_meu_colaborador_id());

-- Auditoria: nenhum grant de SELECT para authenticated (ler auditoria nao e tela de
-- usuario); a policy existe para o caso de o painel do DP liberar depois.
drop policy if exists acesso_auditoria_sem_app on public.acesso_auditoria;
create policy acesso_auditoria_sem_app on public.acesso_auditoria
  for select to authenticated
  using (false);

-- -----------------------------------------------------------------------------
-- 4. Verificacao (o teste do kit roda estas linhas; falha = migration quebrada)
-- -----------------------------------------------------------------------------
do $$
declare
  v_definidoras int;
begin
  select count(*) into v_definidoras
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.prosecdef
     and p.proname like 'acesso\_%'
     and (p.proconfig is null or not exists (
           select 1 from unnest(p.proconfig) c where c like 'search_path=%'));
  if v_definidoras > 0 then
    raise exception 'ERRO acesso_funcoes_sem_search_path: % funcao(oes) SECURITY DEFINER sem search_path', v_definidoras;
  end if;
end
$$;

-- #############################################################################
-- B. promo_eventos_modelo.sql
-- #############################################################################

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

-- #############################################################################
-- C. promo_tarefas_modelo.sql
-- #############################################################################

-- =============================================================================
-- promo-tarefas — migration-MODELO (RB-003 · DD-88 · anexo de tarefas §2.2–2.3)
--
-- Cada sistema copia este arquivo para `supabase/migrations/<versão sem colisão>_promo_tarefas.sql`
-- na PR de adoção (a versão segue a regra de cada repositório). Não é aplicado
-- daqui: este repositório não tem banco.
--
-- Tabelas (16 do módulo): tarefas, tarefa_quadros, tarefa_colunas,
-- tarefa_checklist, tarefa_comentarios, tarefa_anexos, tarefa_eventos,
-- regras_tarefa, tarefa_inbox, tarefa_feriados, tarefa_motivos_cancelamento,
-- tarefa_times_dp, tarefa_config, tarefa_rodizio_posicao, tarefa_carteira,
-- tarefa_papeis_vagos. GRANT + RLS + policy na mesma migration.
-- Depende de `sql/promo_acessos_modelo.sql` (dono de acesso_usuario/acesso_papeis)
-- e de `sql/promo_eventos_modelo.sql` (outbox, evento_destinos). Ordem:
-- acessos -> eventos -> tarefas -> chaves mestras.
--
-- Quem é "eu": o colaborador do DP V3 ligado ao login (`acesso_usuario`,
-- desenho de acessos §4.5/§4.9). Conta inativa ou vencida = ninguém (corrige K5).
-- Nada é apagado: não há DELETE para o app (cancelar com motivo, RN-11).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Guarda de ordem (E027 / E074): `acesso_usuario` NAO nasce aqui. Ela tem um dono
-- unico, o repo promo-acessos (sql/promo_acessos_modelo.sql), cuja copia vendorizada
-- chega antes desta. Ate a 0.19.29 este arquivo criava a tabela; com dois criadores,
-- a coluna nova (chefe_id, time_id, dp_colaborador_id) entrava num banco e nao no
-- outro, e `tarefas_pode` lia o chefe do time de um lugar que podia nao existir.
--
-- Aviso de ordem: copie `promo_acessos_modelo.sql` (dono) ou rode a migration que o
-- E031 aplica antes desta. Sem a tabela, a migration aborta inteira em vez de criar
-- uma versao velha e divergir em silencio.
do $$
begin
  if to_regclass('public.acesso_usuario') is null then
    raise exception 'ERRO acesso_usuario_ausente'
      using hint = 'aplique antes a copia de promo_acessos_modelo.sql (dono de acesso_usuario)';
  end if;
end
$$;

-- auth.uid() → colaborador_id; NULL se a conta está inativa ou vencida.
create or replace function public.tarefas_meu_colaborador_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  -- A identidade e do promo-acessos: conta -> pessoa (colaborador_id).
  select public.acesso_meu_colaborador_id()
$$;

-- Gancho de permissão das tarefas. Hoje: nível P (responsável ou criador),
-- o chefe imediato do responsável e a fila sem dono do meu departamento.
-- Visão de departamento inteiro / todos depende do NÍVEL DO PAPEL, que é do
-- `promo-acessos`: quando `acesso_pode(...)` existir, o corpo desta função passa
-- a ser `select public.acesso_pode('tarefa', p_acao, p_responsavel_id, p_criado_por_id, ...)`.
create or replace function public.tarefas_pode(
  p_acao text,
  p_responsavel_id uuid,
  p_criado_por_id uuid,
  p_time_id text
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();   -- pessoa: e o que chefe_id guarda
  v_meu_time text;
begin
  if v_eu is null then
    return false;                                   -- sem login, inativo ou vencido
  end if;
  if p_acao not in ('ler', 'editar', 'comentar') then
    return false;                                   -- outras ações nascem com o promo-acessos
  end if;
  if p_responsavel_id = v_eu or p_criado_por_id = v_eu then
    return true;                                    -- nível P
  end if;
  if p_responsavel_id is not null and exists (
       select 1 from public.acesso_usuario r
        where r.colaborador_id = p_responsavel_id and r.chefe_id = v_eu) then
    return true;                                    -- chefe imediato do responsável
  end if;
  if p_responsavel_id is null and p_time_id is not null then
    select u.time_id into v_meu_time from public.acesso_usuario u where u.colaborador_id = v_eu;
    return v_meu_time is not null and v_meu_time = p_time_id;  -- fila sem dono do meu time
  end if;
  return false;
end;
$$;

-- Regra de negocio (0.15.1): depois de criada, o prazo so muda por quem CRIOU a
-- tarefa ou pelo CHEFE IMEDIATO do responsavel. O responsavel, sozinho, nao empurra
-- o proprio prazo (fugiria da penalidade diaria de tarefa.atrasada). Tarefa de regra
-- (criado_por_id null) so tem o chefe. Usada pelo gatilho tarefas_antes_de_gravar.
create or replace function public.tarefas_pode_mudar_prazo(p_responsavel_id uuid, p_criado_por_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();   -- pessoa: e o que chefe_id guarda
begin
  if v_eu is null then
    return false;
  end if;
  if p_criado_por_id = v_eu then
    return true;                                    -- quem criou
  end if;
  return p_responsavel_id is not null and exists (
    select 1 from public.acesso_usuario r
     where r.colaborador_id = p_responsavel_id and r.chefe_id = v_eu);  -- chefe do responsavel
end;
$$;

revoke all on function public.tarefas_meu_colaborador_id() from public, anon;
revoke all on function public.tarefas_pode(text, uuid, uuid, text) from public, anon;
revoke all on function public.tarefas_pode_mudar_prazo(uuid, uuid) from public, anon;
grant execute on function public.tarefas_meu_colaborador_id() to authenticated, service_role;
grant execute on function public.tarefas_pode(text, uuid, uuid, text) to authenticated, service_role;
grant execute on function public.tarefas_pode_mudar_prazo(uuid, uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 0.1 Calendário: feriados espelhados do DP V3 e prazo em horas úteis
-- -----------------------------------------------------------------------------
-- DD-89 / DEC-02: o DP V3 é a fonte única de feriado e de expediente. Aqui só
-- vive o espelho local, alimentado pelo evento `calendario.feriado.criado` e
-- `calendario.feriado.removido` (RB-005). Colunas do DP: `data`, `descricao`
-- (→ `nome`) e `tipo` (→ `origem`: nacional | estadual | municipal).
create table if not exists public.tarefa_feriados (
  data          date primary key,
  nome          text,
  origem        text,                                  -- nacional | estadual | municipal
  atualizado_em timestamptz not null default now()
);

-- Local do feriado (o evento do DP já traz `uf` e `cidade`): quem calcula prazo
-- para outro lugar filtra por eles em `tarefas_feriados_do_espelho`. Nacional
-- fica com os dois nulos.
alter table public.tarefa_feriados add column if not exists uf text;
alter table public.tarefa_feriados add column if not exists cidade text;

-- Chave do espelho = `feriados.id` do DP (`ids.dp_feriado_id` do contrato): dois
-- feriados locais no mesmo dia (cidades/estados diferentes) são duas linhas, e
-- remover um não mexe no outro. Remoção não apaga: marca `removido_em`, e quem
-- lê o espelho ignora a linha. Linha antiga (sem id) continua valendo como está.
alter table public.tarefa_feriados add column if not exists dp_feriado_id text;
alter table public.tarefa_feriados add column if not exists removido_em timestamptz;
alter table public.tarefa_feriados add column if not exists id uuid not null default gen_random_uuid();
do $$
declare
  v_pk text;
begin
  -- A chave primária antiga era a data (uma linha por dia): troca por `id`.
  select c.conname into v_pk
    from pg_catalog.pg_constraint c
   where c.conrelid = 'public.tarefa_feriados'::regclass and c.contype = 'p'
     and (select array_agg(a.attname::text)
            from pg_catalog.pg_attribute a
           where a.attrelid = c.conrelid and a.attnum = any (c.conkey)) = array['data'];
  if v_pk is not null then
    execute format('alter table public.tarefa_feriados drop constraint %I', v_pk);
    alter table public.tarefa_feriados add primary key (id);
  end if;
end $$;
create unique index if not exists tarefa_feriados_dp_feriado_id_uk
  on public.tarefa_feriados (dp_feriado_id) where dp_feriado_id is not null;
-- Sem id do DP (linha antiga ou evento antigo): uma linha por data e abrangência.
create unique index if not exists tarefa_feriados_sem_id_uk
  on public.tarefa_feriados (data, coalesce(lower(btrim(uf)), ''), coalesce(lower(btrim(cidade)), ''))
  where dp_feriado_id is null;
create index if not exists tarefa_feriados_data_ativos_idx
  on public.tarefa_feriados (data) where removido_em is null;

alter table public.tarefa_feriados enable row level security;
revoke all on public.tarefa_feriados from anon, authenticated;
grant select on public.tarefa_feriados to authenticated;
grant all on public.tarefa_feriados to service_role;
drop policy if exists tarefa_feriados_ler on public.tarefa_feriados;
create policy tarefa_feriados_ler on public.tarefa_feriados
  for select to authenticated using (removido_em is null);  -- feriado não é dado de ninguém; removido não conta

-- Dia útil = seg–sex fora do espelho de feriados (mesma régua do
-- `eh_dia_util_br()` do DP V3, que também é ISODOW 1–5 menos feriado).
create or replace function public.tarefas_eh_dia_util(p_data date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select extract(isodow from p_data) between 1 and 5
     and not exists (select 1 from public.tarefa_feriados f where f.data = p_data and f.removido_em is null);
$$;

-- Prazo em horas úteis (RN-16, régua da Parte 5.11): fuso America/Sao_Paulo,
-- expediente das 08:00 às 18:00 de segunda a sexta, feriado pula para o próximo
-- dia útil. Começar fora do expediente conta a partir da próxima abertura.
--
-- Degradação prevista: com o espelho de feriados VAZIO a função devolve
-- `p_inicio + p_horas` em horas corridas, nunca null. Sem o calendário do DP não
-- há como contar hora útil, e um prazo errado em hora útil é pior que um prazo
-- corrido explícito — a tarefa nasce com prazo de qualquer jeito (hoje nasce sem).
create or replace function public.tarefas_prazo_horas_uteis(
  p_inicio timestamptz,
  p_horas numeric
)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_fuso     constant text := 'America/Sao_Paulo';
  c_abre     constant interval := interval '8 hours';   -- 08:00
  c_fecha    constant interval := interval '18 hours';  -- 18:00
  v_local    timestamp;
  v_dia      date;
  v_resta    numeric;
  v_disponiv numeric;
  v_desde    timestamp;
  v_voltas   int := 0;
begin
  if p_inicio is null or p_horas is null then
    return null;
  end if;
  if p_horas <= 0 then
    return p_inicio;
  end if;
  if not exists (select 1 from public.tarefa_feriados f where f.removido_em is null) then
    return p_inicio + (p_horas * interval '1 hour');
  end if;

  v_local := p_inicio at time zone c_fuso;
  v_resta := p_horas;

  loop
    v_voltas := v_voltas + 1;
    if v_voltas > 4000 then                             -- ~11 anos de expediente
      raise exception 'prazo_horas_uteis_longe_demais: % horas', p_horas using errcode = '22023';
    end if;

    v_dia := v_local::date;
    if not public.tarefas_eh_dia_util(v_dia) or v_local >= v_dia + c_fecha then
      v_local := (v_dia + 1) + c_abre;                  -- próxima abertura
      continue;
    end if;

    v_desde := greatest(v_local, v_dia + c_abre);
    v_disponiv := extract(epoch from ((v_dia + c_fecha) - v_desde)) / 3600;
    if v_resta <= v_disponiv then
      return (v_desde + (v_resta * interval '1 hour')) at time zone c_fuso;
    end if;
    v_resta := v_resta - v_disponiv;
    v_local := (v_dia + 1) + c_abre;
  end loop;
end;
$$;

-- Horas uteis entre dois instantes: o inverso de tarefas_prazo_horas_uteis, na
-- MESMA regua (fuso, expediente 08:00-18:00, seg-sex, feriados do espelho) e com a
-- mesma degradacao (espelho vazio = horas corridas). As constantes repetem as de
-- cima de proposito; o teste de ida e volta (edge/testes/ponte.test.ts) cobra que
-- horas_uteis_entre(t, prazo_horas_uteis(t, h)) = h, entao as duas nao se separam.
-- fim <= inicio devolve 0 (concluiu antes do prazo = no prazo); null ou +-infinity
-- devolve null (sem medida). Janela de mais de 4000 dias (~11 anos, a mesma trava de
-- tarefas_prazo_horas_uteis) levanta 22023: o laco por dia nao fica sem fim.
create or replace function public.tarefas_horas_uteis_entre(
  p_inicio timestamptz,
  p_fim timestamptz
)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_fuso  constant text := 'America/Sao_Paulo';
  c_abre  constant interval := interval '8 hours';   -- 08:00
  c_fecha constant interval := interval '18 hours';  -- 18:00
  v_ini   timestamp;
  v_fim   timestamp;
begin
  if p_inicio is null or p_fim is null or not isfinite(p_inicio) or not isfinite(p_fim) then
    return null;
  end if;
  if p_fim <= p_inicio then
    return 0;
  end if;
  v_ini := p_inicio at time zone c_fuso;
  v_fim := p_fim at time zone c_fuso;
  if v_fim::date - v_ini::date > 4000 then
    raise exception 'horas_uteis_entre_longe_demais: % a %', p_inicio, p_fim using errcode = '22023';
  end if;
  if not exists (select 1 from public.tarefa_feriados f where f.removido_em is null) then
    return extract(epoch from (p_fim - p_inicio)) / 3600;
  end if;

  return coalesce((
    select sum(greatest(0, extract(epoch from (least(v_fim, g.dia + c_fecha) - greatest(v_ini, g.dia + c_abre))) / 3600))
      from (select d::date as dia from generate_series(v_ini::date, v_fim::date, interval '1 day') as d) g
     where public.tarefas_eh_dia_util(g.dia)
  ), 0);
end;
$$;

revoke all on function public.tarefas_eh_dia_util(date) from public, anon;
revoke all on function public.tarefas_prazo_horas_uteis(timestamptz, numeric) from public, anon;
revoke all on function public.tarefas_horas_uteis_entre(timestamptz, timestamptz) from public, anon;
grant execute on function public.tarefas_eh_dia_util(date) to authenticated, service_role;
grant execute on function public.tarefas_prazo_horas_uteis(timestamptz, numeric) to authenticated, service_role;
grant execute on function public.tarefas_horas_uteis_entre(timestamptz, timestamptz) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 0.2 Dias úteis e horas úteis: o cálculo único, com os feriados por parâmetro
-- -----------------------------------------------------------------------------
-- Decisão do dono (14/12/2026): cadência de orçamento, prazo de entrega e prazo
-- de tarefa contam pela MESMA régua. Estas funções são o espelho em SQL de
-- `horasUteis.ts` (tela e edge) e são PURAS: a lista de feriados, a janela de
-- expediente e o fuso entram por parâmetro; nenhuma lê tabela nem relógio. Por
-- isso não precisam de SECURITY DEFINER. Lista vazia = só o fim de semana não é
-- útil (aqui NÃO existe a degradação "espelho vazio = horas corridas" de
-- `tarefas_prazo_horas_uteis`, que continua valendo só para o prazo da tarefa).
--
-- Os feriados do sistema vêm de `tarefas_feriados_do_espelho(uf, cidade)`:
--   select public.tarefas_somar_dias_uteis(current_date, 2, public.tarefas_feriados_do_espelho());
-- Dia fora da faixa, janela invertida ou conta que passa de ~10 anos levanta
-- 22023, como as funções de cima. Como consumir: docs/dias-uteis.md (no kit).

-- Feriados do espelho que valem num local: os nacionais (ou sem uf/cidade) e os
-- do estado/cidade informados. Sem `p_uf` devolve o espelho inteiro — o
-- calendário da empresa, a mesma régua de `tarefas_eh_dia_util(date)`.
create or replace function public.tarefas_feriados_do_espelho(
  p_uf text default null,
  p_cidade text default null
)
returns date[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(f.data order by f.data), '{}'::date[])
    from (select distinct a.data
            from public.tarefa_feriados a
           where a.removido_em is null
             and (nullif(btrim(p_uf), '') is null
               or a.origem = 'nacional'
               or (nullif(btrim(a.uf), '') is null and nullif(btrim(a.cidade), '') is null)
               or ((nullif(btrim(a.uf), '') is null or lower(btrim(a.uf)) = lower(btrim(p_uf)))
                   and (nullif(btrim(a.cidade), '') is null
                        or lower(btrim(a.cidade)) = lower(btrim(coalesce(p_cidade, ''))))))) f;
$$;

-- Dia útil = segunda a sexta fora da lista.
create or replace function public.tarefas_dia_util(p_data date, p_feriados date[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select extract(isodow from p_data) between 1 and 5
     and not (p_data = any (coalesce(p_feriados, '{}'::date[])));
$$;

-- Próximo dia útil a partir de p_data (inclusive).
create or replace function public.tarefas_proximo_dia_util(p_data date, p_feriados date[])
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_dia date := p_data;
begin
  if p_data is null then
    return null;
  end if;
  for i in 1..3700 loop
    if public.tarefas_dia_util(v_dia, p_feriados) then
      return v_dia;
    end if;
    v_dia := v_dia + 1;
  end loop;
  raise exception 'sem_dia_util_em_10_anos: %', p_data using errcode = '22023';
end;
$$;

-- Último dia útil menor ou igual a p_data ("último dia útil dentro da validade").
create or replace function public.tarefas_ultimo_dia_util_ate(p_data date, p_feriados date[])
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_dia date := p_data;
begin
  if p_data is null then
    return null;
  end if;
  for i in 1..3700 loop
    if public.tarefas_dia_util(v_dia, p_feriados) then
      return v_dia;
    end if;
    v_dia := v_dia - 1;
  end loop;
  raise exception 'sem_dia_util_em_10_anos: %', p_data using errcode = '22023';
end;
$$;

-- Anda p_n dias úteis a partir de p_dia, para a frente (p_sentido = 1) ou para
-- trás (-1). Peça interna de somar/subtrair; p_n = 0 devolve o próprio dia.
create or replace function public.tarefas_andar_dias_uteis(
  p_dia date,
  p_n integer,
  p_sentido integer,
  p_feriados date[]
)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_dia    date := p_dia;
  v_falta  integer := p_n;
  v_voltas integer := 0;
begin
  if p_dia is null or p_n is null then
    return null;
  end if;
  if p_n < 0 or p_n > 3700 or p_sentido not in (1, -1) then
    raise exception 'dias_uteis_fora_da_faixa: % (sentido %)', p_n, p_sentido using errcode = '22023';
  end if;
  while v_falta > 0 loop
    v_voltas := v_voltas + 1;
    if v_voltas > 11100 then
      raise exception 'sem_dia_util_em_30_anos: %', p_dia using errcode = '22023';
    end if;
    v_dia := v_dia + p_sentido;
    if public.tarefas_dia_util(v_dia, p_feriados) then
      v_falta := v_falta - 1;
    end if;
  end loop;
  return v_dia;
end;
$$;

-- p_inicio + p_n dias úteis: o n-ésimo dia útil DEPOIS de p_inicio (sexta + 1 =
-- segunda). p_n = 0 devolve p_inicio sem ajustar.
create or replace function public.tarefas_somar_dias_uteis(p_inicio date, p_n integer, p_feriados date[])
returns date
language sql
immutable
set search_path = ''
as $$
  select public.tarefas_andar_dias_uteis(p_inicio, p_n, 1, p_feriados);
$$;

-- p_fim - p_n dias úteis: o n-ésimo dia útil ANTES de p_fim (segunda - 1 = sexta).
create or replace function public.tarefas_subtrair_dias_uteis(p_fim date, p_n integer, p_feriados date[])
returns date
language sql
immutable
set search_path = ''
as $$
  select public.tarefas_andar_dias_uteis(p_fim, p_n, -1, p_feriados);
$$;

-- Dias úteis depois de p_a até p_b, inclusive (negativo quando p_b < p_a). É o
-- inverso da soma: dias_uteis_entre(d, somar_dias_uteis(d, n)) = n.
create or replace function public.tarefas_dias_uteis_entre(p_a date, p_b date, p_feriados date[])
returns integer
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_a is null or p_b is null then
    return null;
  end if;
  if p_b < p_a then
    return -public.tarefas_dias_uteis_entre(p_b, p_a, p_feriados);
  end if;
  if p_b - p_a > 3700 then
    raise exception 'dias_uteis_entre_longe_demais: % a %', p_a, p_b using errcode = '22023';
  end if;
  return (select count(*)::integer
            from generate_series(1, p_b - p_a) as i
           where public.tarefas_dia_util(p_a + i, p_feriados));
end;
$$;

-- p_inicio + p_horas úteis, na janela [p_abre, p_fecha) do fuso p_fuso. Começar
-- fora da janela conta da próxima abertura; prazo que termina no fim do
-- expediente fica no fim do expediente; 0 h devolve o próprio p_inicio. A conta
-- é feita no relógio de parede do fuso (horário de verão não muda o resultado
-- local). Sexta 16:30 + 4 h = segunda 10:30.
create or replace function public.tarefas_somar_horas_uteis(
  p_inicio timestamptz,
  p_horas numeric,
  p_feriados date[] default '{}'::date[],
  p_abre time default '08:00',
  p_fecha time default '18:00',
  p_fuso text default 'America/Sao_Paulo'
)
returns timestamptz
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_local  timestamp;
  v_dia    date;
  v_hora   time;
  v_resta  interval;
  v_livre  interval;
begin
  if p_inicio is null or p_horas is null then
    return null;
  end if;
  if p_horas < 0 or p_horas > 20000 then
    raise exception 'horas_uteis_fora_da_faixa: %', p_horas using errcode = '22023';
  end if;
  if p_abre is null or p_fecha is null or p_abre >= p_fecha or p_fuso is null then
    raise exception 'janela_invalida: % a % (%)', p_abre, p_fecha, p_fuso using errcode = '22023';
  end if;
  if p_horas = 0 then
    return p_inicio;
  end if;

  v_local := p_inicio at time zone p_fuso;
  v_dia := v_local::date;
  v_hora := v_local::time;
  v_resta := p_horas * interval '1 hour';

  for i in 1..3700 loop
    if v_hora < p_fecha and public.tarefas_dia_util(v_dia, p_feriados) then
      if v_hora < p_abre then
        v_hora := p_abre;
      end if;
      v_livre := p_fecha - v_hora;
      if v_resta <= v_livre then
        return (v_dia + v_hora + v_resta) at time zone p_fuso;
      end if;
      v_resta := v_resta - v_livre;
    end if;
    v_dia := v_dia + 1;
    v_hora := p_abre;
  end loop;
  raise exception 'horas_uteis_longe_demais: % horas', p_horas using errcode = '22023';
end;
$$;

-- Próximo instante dentro do expediente: o próprio p_instante se já está na
-- janela de um dia útil; a abertura do dia se é dia útil antes da abertura; a
-- abertura do próximo dia útil no resto (noite, fim de semana, feriado).
create or replace function public.tarefas_ajustar_para_janela(
  p_instante timestamptz,
  p_feriados date[] default '{}'::date[],
  p_abre time default '08:00',
  p_fecha time default '18:00',
  p_fuso text default 'America/Sao_Paulo'
)
returns timestamptz
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_local timestamp;
  v_dia   date;
  v_hora  time;
begin
  if p_instante is null then
    return null;
  end if;
  if p_abre is null or p_fecha is null or p_abre >= p_fecha or p_fuso is null then
    raise exception 'janela_invalida: % a % (%)', p_abre, p_fecha, p_fuso using errcode = '22023';
  end if;
  v_local := p_instante at time zone p_fuso;
  v_dia := v_local::date;
  v_hora := v_local::time;
  if public.tarefas_dia_util(v_dia, p_feriados) then
    if v_hora >= p_abre and v_hora < p_fecha then
      return p_instante;
    end if;
    if v_hora < p_abre then
      return (v_dia + p_abre) at time zone p_fuso;
    end if;
  end if;
  return (public.tarefas_proximo_dia_util(v_dia + 1, p_feriados) + p_abre) at time zone p_fuso;
end;
$$;

revoke all on function public.tarefas_feriados_do_espelho(text, text) from public, anon;
revoke all on function public.tarefas_dia_util(date, date[]) from public, anon;
revoke all on function public.tarefas_proximo_dia_util(date, date[]) from public, anon;
revoke all on function public.tarefas_ultimo_dia_util_ate(date, date[]) from public, anon;
revoke all on function public.tarefas_andar_dias_uteis(date, integer, integer, date[]) from public, anon;
revoke all on function public.tarefas_somar_dias_uteis(date, integer, date[]) from public, anon;
revoke all on function public.tarefas_subtrair_dias_uteis(date, integer, date[]) from public, anon;
revoke all on function public.tarefas_dias_uteis_entre(date, date, date[]) from public, anon;
revoke all on function public.tarefas_somar_horas_uteis(timestamptz, numeric, date[], time, time, text) from public, anon;
revoke all on function public.tarefas_ajustar_para_janela(timestamptz, date[], time, time, text) from public, anon;
grant execute on function public.tarefas_feriados_do_espelho(text, text) to authenticated, service_role;
grant execute on function public.tarefas_dia_util(date, date[]) to authenticated, service_role;
grant execute on function public.tarefas_proximo_dia_util(date, date[]) to authenticated, service_role;
grant execute on function public.tarefas_ultimo_dia_util_ate(date, date[]) to authenticated, service_role;
grant execute on function public.tarefas_andar_dias_uteis(date, integer, integer, date[]) to authenticated, service_role;
grant execute on function public.tarefas_somar_dias_uteis(date, integer, date[]) to authenticated, service_role;
grant execute on function public.tarefas_subtrair_dias_uteis(date, integer, date[]) to authenticated, service_role;
grant execute on function public.tarefas_dias_uteis_entre(date, date, date[]) to authenticated, service_role;
grant execute on function public.tarefas_somar_horas_uteis(timestamptz, numeric, date[], time, time, text) to authenticated, service_role;
grant execute on function public.tarefas_ajustar_para_janela(timestamptz, date[], time, time, text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 1. Quadros e colunas (cada coluna aponta para um dos 6 status padrão)
-- -----------------------------------------------------------------------------
create table if not exists public.tarefa_quadros (
  id         uuid primary key default gen_random_uuid(),
  sistema    text not null,
  time_id    text not null,
  nome       text not null,
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);

create table if not exists public.tarefa_colunas (
  id                uuid primary key default gen_random_uuid(),
  quadro_id         uuid not null references public.tarefa_quadros(id),
  nome              text not null,
  status            text not null check (status in ('backlog','todo','doing','waiting','done','cancelled')),
  posicao           int not null default 0,
  limite_cartoes    int check (limite_cartoes is null or limite_cartoes > 0),
  ativo             boolean not null default true
);
create index if not exists tarefa_colunas_quadro_idx on public.tarefa_colunas (quadro_id, posicao);

-- Vários quadros por time e quadros por cargo, departamento e rotina (plano 200,
-- etapa A-03). O Finance tem Contas a Pagar, a Receber e Faturamento no mesmo
-- time; o Estoki, Entrada, Triagem e Saída. Cada coluna continua apontando para 1
-- dos 6 status, então SLA, robôs e pontos valem igual em qualquer quadro.
--   tipo             'time' (padrão) e 'rotina' aparecem para quem é do time_id;
--                    'cargo' só para quem tem o cargo_id; 'departamento' só para
--                    quem é do departamento_id (tarefas_pode_ver_quadro, seção 7)
--   slug             nome curto do quadro na URL (?quadro=<slug>), único por sistema
--   posicao          ordem no seletor do modo Quadro
--   limite_por_pessoa (A-05) teto de cartões em 'doing' por responsável NESTE quadro;
--                    nulo = o quadro não limita por pessoa (o limite pessoal de 3
--                    vale só no quadro pessoal e em "Minhas tarefas", na tela)
alter table public.tarefa_quadros add column if not exists tipo text not null default 'time';
alter table public.tarefa_quadros add column if not exists cargo_id text;
alter table public.tarefa_quadros add column if not exists departamento_id text;
alter table public.tarefa_quadros add column if not exists slug text;
alter table public.tarefa_quadros add column if not exists posicao int not null default 0;
alter table public.tarefa_quadros add column if not exists limite_por_pessoa int;
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_quadros'::regclass and conname = 'tarefa_quadros_tipo_check') then
    alter table public.tarefa_quadros add constraint tarefa_quadros_tipo_check
      check (tipo in ('time', 'cargo', 'departamento', 'rotina'));
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_quadros'::regclass and conname = 'tarefa_quadros_alvo_check') then
    alter table public.tarefa_quadros add constraint tarefa_quadros_alvo_check
      check ((tipo <> 'cargo' or cargo_id is not null) and (tipo <> 'departamento' or departamento_id is not null));
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_quadros'::regclass and conname = 'tarefa_quadros_slug_check') then
    alter table public.tarefa_quadros add constraint tarefa_quadros_slug_check
      check (slug is null or slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_quadros'::regclass and conname = 'tarefa_quadros_limite_por_pessoa_check') then
    alter table public.tarefa_quadros add constraint tarefa_quadros_limite_por_pessoa_check
      check (limite_por_pessoa is null or limite_por_pessoa > 0);
  end if;
end $$;
create unique index if not exists tarefa_quadros_slug_uidx on public.tarefa_quadros (sistema, slug) where slug is not null;
create index if not exists tarefa_quadros_sistema_idx on public.tarefa_quadros (sistema, posicao) where ativo;

-- Resultado ao concluir (A-06): 'regra' (padrão) exige para tarefa criada por regra
-- e deixa opcional para a própria; 'sempre' exige de todas; 'nunca' não exige.
alter table public.tarefa_quadros add column if not exists exigir_resultado text not null default 'regra';
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_quadros'::regclass and conname = 'tarefa_quadros_exigir_resultado_check') then
    alter table public.tarefa_quadros add constraint tarefa_quadros_exigir_resultado_check
      check (exigir_resultado in ('nunca', 'regra', 'sempre'));
  end if;
end $$;

-- Distribuição da fila (A-09): o coordenador escolhe por quadro se a tarefa de
-- regra com responsável 'fila' fica na fila do time ('fila', o padrão) ou é
-- distribuída sozinha entre os membros disponíveis do time ('rodizio' = um de cada
-- vez; 'menor_carga' = quem tem menos tarefas abertas no quadro).
alter table public.tarefa_quadros add column if not exists distribuicao text not null default 'fila';
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_quadros'::regclass and conname = 'tarefa_quadros_distribuicao_check') then
    alter table public.tarefa_quadros add constraint tarefa_quadros_distribuicao_check
      check (distribuicao in ('fila', 'rodizio', 'menor_carga'));
  end if;
end $$;

-- Motivos de perda/cancelamento (A-04): lista FECHADA por quadro. quadro_id nulo =
-- lista padrão, usada pelo quadro que não tem lista própria e pela tarefa sem quadro.
-- Nada é apagado: motivo que sai de uso vira ativo = false.
create table if not exists public.tarefa_motivos_cancelamento (
  id         uuid primary key default gen_random_uuid(),
  quadro_id  uuid references public.tarefa_quadros(id),
  motivo     text not null check (length(btrim(motivo)) between 1 and 80),
  posicao    int not null default 0,
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);
create unique index if not exists tarefa_motivos_cancelamento_uidx
  on public.tarefa_motivos_cancelamento
  (coalesce(quadro_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(motivo)));
-- Toda chave estrangeira tem índice inteiro começando por ela (0.19.14).
create index if not exists tarefa_motivos_cancelamento_quadro_id_idx on public.tarefa_motivos_cancelamento (quadro_id);
insert into public.tarefa_motivos_cancelamento (quadro_id, motivo, posicao)
select null, m.motivo, m.posicao
  from (values ('Valor', 0), ('Prazo', 1), ('Atendimento', 2), ('Desistiu', 3)) as m(motivo, posicao)
 where not exists (select 1 from public.tarefa_motivos_cancelamento x
                    where x.quadro_id is null and lower(x.motivo) = lower(m.motivo));

-- -----------------------------------------------------------------------------
-- 2. Regras gatilho → tarefa (§2.3). Dono: o sistema de destino.
-- -----------------------------------------------------------------------------
create table if not exists public.regras_tarefa (
  id                uuid primary key default gen_random_uuid(),
  sistema           text not null,                       -- o sistema dono (destino): 'finance', 'supply', ...
  nome              text not null,
  evento            text not null,                       -- ex.: 'pagamento.solicitado'
  -- árvore {todos|algum} de folhas {campo, op, valor} sobre `dados` do evento; sem
  -- código livre (A-21, tarefas_avaliar_condicao). A lista antiga vale como "todos".
  condicao          jsonb not null default '[]'::jsonb check (jsonb_typeof(condicao) = 'array'),  -- A-21 troca este check (seção 6)
  tipo              text not null,                       -- ex.: 'pagar_fornecedor'
  titulo_modelo     text not null,                       -- com marcadores {campo}
  descricao_modelo  text,
  time_id           text not null,
  quadro_id         uuid references public.tarefa_quadros(id),
  coluna_id         uuid references public.tarefa_colunas(id),
  -- {"tipo":"fixo","colaborador_id":...} | {"tipo":"campo","campo":"..."} | {"tipo":"fila"}
  -- | papel | chefe_imediato | rodizio | carteira (A-08..A-10, seção 5.2,
  -- tarefas_resolver_responsavel). Alçada nasce com A-27 (tarefa fica na fila do time).
  responsavel       jsonb not null default '{"tipo":"fila"}'::jsonb,
  sla_horas_uteis   numeric check (sla_horas_uteis is null or sla_horas_uteis > 0),
  prazo_campo       text,                                -- campo de `dados` com o prazo (ISO)
  checklist_modelo  jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist_modelo) = 'array'),
  -- chave de negócio: modelo com marcadores (ex.: '{compra_id}:{parcela}'); sem ela, o evento_id.
  chave_negocio     text,
  conclusao         text not null default 'manual' check (conclusao in ('manual','por_evento','no_dono')),
  evento_conclusao  text,                                -- ex.: 'pagamento.efetuado'
  prioridade        text not null default 'medium' check (prioridade in ('low','medium','high','urgent')),
  campos_travados   text[] not null default '{}',
  ativa             boolean not null default true,
  -- A identidade da regra DENTRO do quadro (E074(j)): e o que faz duas PRs que
  -- semeiam a mesma regra darem 1 linha em vez de 2. Sem nome, a semente a
  -- preenche com o `nome` (R-01, R-21...) — nulo so em regra antiga/criada pela
  -- tela sem chave, e nulo nao colide (unique parcial).
  chave_regra       text,
  criado_em         timestamptz not null default now(),
  atualizado_em     timestamptz not null default now(),
  check (conclusao <> 'por_evento' or evento_conclusao is not null),
  -- fechar por evento precisa achar a MESMA tarefa no 2º evento: só pela chave de negócio.
  check (evento_conclusao is null or chave_negocio is not null)
);
-- Reaplicacao em banco que ja tinha a tabela (o create acima nao mexe nela).
alter table public.regras_tarefa add column if not exists chave_regra text;
-- E074(j): a semente (e o E031/E072/E077) faz upsert por (quadro_id, chave_regra);
-- duas regras DIFERENTES do mesmo evento no mesmo quadro continuam aceitas porque
-- a chave nao envolve o evento.
create unique index if not exists regras_tarefa_chave_idx
  on public.regras_tarefa (quadro_id, chave_regra) where chave_regra is not null;
-- 0.23.0: o que faltava no motor para as 31 regras do manual. Tudo opcional: regra
-- antiga nao muda.
--   prazo_dias_uteis     N dias uteis ate o fim do expediente (0 = no mesmo dia util).
--                        Mesmo nome e significado da coluna que o Supply ja criou.
--   prazo_horas_corridas so a expedicao (24 h) conta hora corrida no manual.
--   para_cada            caminho de uma LISTA nos dados: uma tarefa por elemento, que
--                        entra como {item.campo} (ex.: `itens` do pedido.formalizado@2).
--                        Exige chave_negocio com o id do elemento, senao so a primeira nasce.
--   condicao_conclusao   o evento que fecha so fecha se cumprir a condicao (antes,
--                        qualquer decisao com a mesma chave fechava a tarefa).
alter table public.regras_tarefa add column if not exists prazo_dias_uteis integer;
alter table public.regras_tarefa add column if not exists prazo_horas_corridas numeric;
alter table public.regras_tarefa add column if not exists para_cada text;
alter table public.regras_tarefa add column if not exists condicao_conclusao jsonb not null default '[]'::jsonb;
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.regras_tarefa'::regclass and conname = 'regras_tarefa_prazo_dias_uteis_check') then
    alter table public.regras_tarefa add constraint regras_tarefa_prazo_dias_uteis_check
      check (prazo_dias_uteis is null or prazo_dias_uteis >= 0);
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.regras_tarefa'::regclass and conname = 'regras_tarefa_prazo_horas_corridas_check') then
    alter table public.regras_tarefa add constraint regras_tarefa_prazo_horas_corridas_check
      check (prazo_horas_corridas is null or prazo_horas_corridas > 0);
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.regras_tarefa'::regclass and conname = 'regras_tarefa_para_cada_check') then
    alter table public.regras_tarefa add constraint regras_tarefa_para_cada_check
      check (para_cada is null or (length(btrim(para_cada)) > 0 and chave_negocio is not null));
  end if;
end $$;
create index if not exists regras_tarefa_evento_idx on public.regras_tarefa (evento) where ativa;
create index if not exists regras_tarefa_conclusao_idx on public.regras_tarefa (evento_conclusao) where ativa;
create index if not exists regras_tarefa_quadro_id_idx on public.regras_tarefa (quadro_id);
create index if not exists regras_tarefa_coluna_id_idx on public.regras_tarefa (coluna_id);

-- -----------------------------------------------------------------------------
-- 3. A tarefa (§2.2)
-- -----------------------------------------------------------------------------
create table if not exists public.tarefas (
  id                  uuid primary key default gen_random_uuid(),
  sistema             text not null,
  tipo                text not null default 'avulsa',
  titulo              text not null check (length(btrim(titulo)) > 0),
  descricao           text,
  responsavel_id      uuid,                             -- colaborador do DP V3
  time_id             text,
  criado_por_id       uuid,                             -- null = criada por regra
  quadro_id           uuid references public.tarefa_quadros(id),
  coluna_id           uuid references public.tarefa_colunas(id),
  posicao             int not null default 0,
  status              text not null default 'todo'
                      check (status in ('backlog','todo','doing','waiting','done','cancelled')),
  motivo_espera       text,
  prioridade          text not null default 'medium' check (prioridade in ('low','medium','high','urgent')),
  etiquetas           text[] not null default '{}',
  prazo               timestamptz,
  sla_horas_uteis     numeric,
  lembrar_em          timestamptz,
  avisado_em          timestamptz,
  inicio_previsto     timestamptz,
  fim_previsto        timestamptz,
  recurso_id          uuid,
  origem_evento       text,
  origem_evento_id    uuid,
  ref_tipo            text,
  ref_id              uuid,
  pedido_id           uuid,
  item_id             uuid,
  os_id               uuid,
  compra_id           uuid,
  regra_id            uuid references public.regras_tarefa(id),
  tarefa_mae_sistema  text,
  tarefa_mae_id       uuid,
  conclusao           text not null default 'manual' check (conclusao in ('manual','por_evento','no_dono')),
  evento_conclusao    text,
  campos_travados     text[] not null default '{}',
  versao              bigint not null default 1,
  chave_idempotencia  text,
  motivo_cancelamento text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  iniciada_em         timestamptz,
  concluida_em        timestamptz,
  status_mudou_em     timestamptz not null default now(),
  check (status <> 'waiting' or length(btrim(coalesce(motivo_espera, ''))) > 0),
  check (fim_previsto is null or inicio_previsto is null or fim_previsto >= inicio_previsto)
);
-- Trava 2 contra duplicata: um fato de negócio = uma tarefa por regra.
create unique index if not exists tarefas_chave_idempotencia_uidx
  on public.tarefas (chave_idempotencia) where chave_idempotencia is not null;
create index if not exists tarefas_responsavel_idx on public.tarefas (responsavel_id, status);
create index if not exists tarefas_time_fila_idx on public.tarefas (time_id, status) where responsavel_id is null;
create index if not exists tarefas_quadro_idx on public.tarefas (quadro_id, coluna_id, posicao);
create index if not exists tarefas_regra_idx on public.tarefas (regra_id);
create index if not exists tarefas_coluna_id_idx on public.tarefas (coluna_id);
-- Prazo +-infinity nao tem medida de atraso e o app grava prazo pela API (0.15.0).
-- not valid: linha antiga nao barra a reaplicacao; toda gravacao nova e conferida.
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefas'::regclass and conname = 'tarefas_prazo_finito') then
    alter table public.tarefas add constraint tarefas_prazo_finito
      check (prazo is null or isfinite(prazo)) not valid;
  end if;
end $$;
-- A-05: a regra que tentou pôr o cartão numa coluna CHEIA cria a tarefa mesmo
-- assim (o fato não se perde e o remetente não reenvia para sempre), mas fora
-- da coluna: coluna_id fica nulo e coluna_retida_id guarda a coluna pedida.
alter table public.tarefas add column if not exists coluna_retida_id uuid references public.tarefa_colunas(id);
create index if not exists tarefas_coluna_retida_id_idx on public.tarefas (coluna_retida_id);
-- A-06: resultado ao concluir (o quadro diz se é obrigatório), estimativa e tempo
-- gasto (cronômetro iniciar/pausar, gravado no histórico; não mexe em pontos).
alter table public.tarefas add column if not exists resultado text;
alter table public.tarefas add column if not exists estimativa_minutos int;
alter table public.tarefas add column if not exists tempo_gasto_minutos int not null default 0;
alter table public.tarefas add column if not exists cronometro_iniciado_em timestamptz;
-- A-08..A-10: de onde veio o responsável (fixo, campo, papel, chefe_imediato,
-- rodizio, carteira, fila; 'manual' = a pessoa escolheu na tela). O robô (A-20)
-- lê isto para não trocar o vendedor da carteira (trava-K2). Só a regra grava.
alter table public.tarefas add column if not exists responsavel_origem text;
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefas'::regclass and conname = 'tarefas_responsavel_origem_check') then
    alter table public.tarefas add constraint tarefas_responsavel_origem_check
      check (responsavel_origem is null or responsavel_origem in
             ('fixo', 'campo', 'papel', 'chefe_imediato', 'rodizio', 'carteira', 'fila', 'manual'));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefas'::regclass and conname = 'tarefas_tempo_check') then
    alter table public.tarefas add constraint tarefas_tempo_check
      check ((estimativa_minutos is null or estimativa_minutos > 0) and tempo_gasto_minutos >= 0
             and (resultado is null or length(resultado) <= 4000));
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 4. Tabelas ao lado
-- -----------------------------------------------------------------------------
create table if not exists public.tarefa_checklist (
  id           uuid primary key default gen_random_uuid(),
  tarefa_id    uuid not null references public.tarefas(id),
  item         text not null,
  obrigatorio  boolean not null default false,
  posicao      int not null default 0,
  feito        boolean not null default false,
  feito_por_id uuid,
  feito_em     timestamptz
);
create index if not exists tarefa_checklist_tarefa_idx on public.tarefa_checklist (tarefa_id, posicao);

create table if not exists public.tarefa_comentarios (
  id         uuid primary key default gen_random_uuid(),
  tarefa_id  uuid not null references public.tarefas(id),
  autor_id   uuid not null,                              -- colaborador do DP V3
  texto      text not null check (length(btrim(texto)) > 0),
  mencoes    uuid[] not null default '{}',
  criado_em  timestamptz not null default now()
);
create index if not exists tarefa_comentarios_tarefa_idx on public.tarefa_comentarios (tarefa_id, criado_em);
-- A-20: comentário de robô: autor_tipo 'robo' (sem colaborador). O app só grava 'pessoa' (policy, seção 7).
alter table public.tarefa_comentarios add column if not exists autor_tipo text not null default 'pessoa';
alter table public.tarefa_comentarios add column if not exists robo_id uuid;
alter table public.tarefa_comentarios alter column autor_id drop not null;
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_comentarios'::regclass and conname = 'tarefa_comentarios_autor_check') then
    alter table public.tarefa_comentarios add constraint tarefa_comentarios_autor_check
      check ((autor_tipo = 'pessoa' and autor_id is not null) or (autor_tipo = 'robo' and robo_id is not null));
  end if;
end $$;


create table if not exists public.tarefa_anexos (
  id              uuid primary key default gen_random_uuid(),
  tarefa_id       uuid not null references public.tarefas(id),
  caminho         text not null,                         -- Storage do sistema dono
  tipo            text,
  hash_sha256     text,
  enviado_por_id  uuid not null,
  criado_em       timestamptz not null default now()
);
create index if not exists tarefa_anexos_tarefa_idx on public.tarefa_anexos (tarefa_id);
-- A-06: anexo com nome, tamanho (até 25 MB) e SHA-256 conferidos. not valid: linha
-- antiga não barra a reaplicação; todo anexo novo passa pela conferência.
alter table public.tarefa_anexos add column if not exists nome text;
alter table public.tarefa_anexos add column if not exists tamanho_bytes bigint;
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_anexos'::regclass and conname = 'tarefa_anexos_arquivo_check') then
    alter table public.tarefa_anexos add constraint tarefa_anexos_arquivo_check
      check (tamanho_bytes between 1 and 26214400
             and hash_sha256 ~ '^[0-9a-f]{64}$'
             and length(btrim(coalesce(nome, ''))) between 1 and 255
             and caminho like tarefa_id::text || '/%') not valid;
  end if;
end $$;

-- Histórico e fila de saída (para o "Minhas tarefas" do Zapp, §2.4), em ordem por `seq`.
create table if not exists public.tarefa_eventos (
  seq        bigint generated always as identity primary key,
  tarefa_id  uuid not null references public.tarefas(id),
  tipo       text not null,                              -- tarefa.criada | tarefa.atualizada | tarefa.concluida | ...
  versao     bigint not null,
  autor_id   uuid,                                       -- null = regra/evento
  dados      jsonb not null default '{}'::jsonb,
  criado_em  timestamptz not null default now()
);
create index if not exists tarefa_eventos_tarefa_idx on public.tarefa_eventos (tarefa_id, seq);

-- Trava 1 contra duplicata: cada evento recebido uma vez só.
create table if not exists public.tarefa_inbox (
  evento_id      uuid primary key,
  tipo           text not null,
  origem         text,
  dados          jsonb not null default '{}'::jsonb,
  recebido_em    timestamptz not null default now(),
  processado_em  timestamptz,
  resultado      jsonb
);

-- -----------------------------------------------------------------------------
-- 5. Gatilhos da tarefa: carimbos, versão, histórico e a trava de conclusão
-- -----------------------------------------------------------------------------
create or replace function public.tarefas_antes_de_gravar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- A coerência coluna × quadro × status (A-02) e os limites (A-05) moram em
  -- tarefas_conferir_coluna (abaixo), que lê a configuração como dono: a coluna
  -- de um quadro que a pessoa não vê (A-03) não pode virar "incoerente" só por isso.
  -- A-08..A-10: responsável escolhido pela pessoa (tela, criar ou trocar) é 'manual';
  -- o que a regra e o robô resolvem eles mesmos gravam (o app não tem GRANT na coluna).
  if current_user in ('authenticated', 'anon')
     and (tg_op = 'INSERT' or new.responsavel_id is distinct from old.responsavel_id) then
    new.responsavel_origem := 'manual';
  end if;
  if tg_op = 'UPDATE' then
    -- "Fechar por evento" só fecha quando o evento chega (ex.: pagamento.efetuado):
    -- ninguém marca feito à mão, nem admin, nem API. Só a função do inbox liga a chave.
    if new.status = 'done' and old.status <> 'done' and old.conclusao = 'por_evento'
       and coalesce(current_setting('promo_tarefas.via_evento', true), '') <> 'sim' then
      raise exception 'tarefa % só conclui pelo evento %', old.id, old.evento_conclusao
        using errcode = 'P0001', hint = 'conclusao_por_evento';
    end if;
    -- Trava do prazo (0.15.1): pelo app (authenticated/anon) so muda quem criou ou o
    -- chefe do responsavel. Servidor (service_role, funcao do dono, regra) passa.
    if new.prazo is distinct from old.prazo
       and current_user in ('authenticated', 'anon')
       and not public.tarefas_pode_mudar_prazo(old.responsavel_id, old.criado_por_id) then
      raise exception 'prazo da tarefa % so muda por quem criou ou pelo chefe do responsavel', old.id
        using errcode = '42501', hint = 'prazo_travado';
    end if;
    if new.status is distinct from old.status then
      new.status_mudou_em := now();
      if new.status = 'doing' and old.iniciada_em is null then new.iniciada_em := now(); end if;
      if new.status in ('done', 'cancelled') then
        -- Troca direta entre done e cancelled: a data e a da NOVA transicao, nao a
        -- da anterior (a ponte mede o atraso por ela). Data informada no update vale.
        if old.status in ('done', 'cancelled') and new.concluida_em is not distinct from old.concluida_em then
          new.concluida_em := now();
        end if;
        new.concluida_em := coalesce(new.concluida_em, now());
        new.lembrar_em := null;
        new.avisado_em := null;
      elsif old.status in ('done', 'cancelled') then
        new.concluida_em := null;
      end if;
      if new.status <> 'waiting' then new.motivo_espera := null; end if;
    end if;
    new.versao := old.versao + 1;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

-- Ponte para a outbox do kit de eventos (0.15.0): a mudanca de status vira evento
-- para quem pontua (Task_Gifts_V2, direto do dono) e para o Zapp, na MESMA
-- transacao da mudanca (padrao outbox). Contratos: tarefa.concluida v2,
-- tarefa.cancelada v2 e tarefa.reaberta v1 (contratos/eventos/).
--   - status sai de done/cancelled         -> tarefa.reaberta (v1)
--   - status vai para done/cancelled      -> tarefa.concluida | tarefa.cancelada (v2)
-- Troca direta entre done e cancelled publica as DUAS (reaberta e o novo final),
-- com o mesmo versao_dono: quem pontuou o final anterior estorna antes do novo.
-- Chave de negocio tarefa:{id}:v{versao}: reabrir e concluir de novo e fato NOVO.
-- O atraso e medido contra o prazo de ANTES do update (p_prazo_anterior): mudar o
-- prazo no mesmo update que conclui nao zera o atraso. Prazo sem medida (janela
-- longe demais) sai sem atraso_horas_uteis em vez de travar a conclusao.
-- Sem o kit (ou com o kit antigo, sem p_versao) nao publica nada e devolve null:
-- o sistema segue so com o historico local, como antes. Tarefa que ja NASCE
-- done/cancelled nao publica (o carimbo concluida_em so existe no UPDATE).
-- Origem da tarefa para quem pontua (0.15.1). Tarefa que a pessoa cria para si
-- mesma ('propria') nao da ponto nem penalidade no Task Gifts.
--   regra     -> nasceu de regra (regra_id) ou sem criador (criado_por_id null)
--   propria   -> criado_por_id = responsavel_id (no momento do evento)
--   atribuida -> criada por uma pessoa para outra (ou para a fila do time)
create or replace function public.tarefas_origem(p_regra_id uuid, p_criado_por_id uuid, p_responsavel_id uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_regra_id is not null or p_criado_por_id is null then 'regra'
    when p_criado_por_id = p_responsavel_id then 'propria'
    else 'atribuida'
  end
$$;

-- 0.19.30: eventos_publicar devolve TEXT (o id do outbox ou 'sem_destino_ativo'),
-- nao mais uuid nulo, para o painel distinguir "sem assinante" de "nao publicou".
-- Esta funcao traduz isso no status que o robo e a ponte devolvem ao chamador.
create or replace function public.tarefas_status_publicacao(p_retorno text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_retorno is null then 'sem_destino'
    when p_retorno = 'sem_destino_ativo' then 'sem_destino'
    else 'ok'
  end
$$;

-- O tipo de retorno já foi uuid em banco antigo; `create or replace` não troca
-- tipo de retorno, então a função sai antes (o revoke volta logo abaixo).
drop function if exists public.tarefas_publicar_ponte(public.tarefas, text, timestamptz);
create or replace function public.tarefas_publicar_ponte(
  t public.tarefas,
  p_status_anterior text,
  p_prazo_anterior timestamptz
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base   jsonb;
  v_ids    jsonb;
  v_chave  text;
  v_prazo  timestamptz;
  v_atraso numeric;
  v_id     text;                       -- eventos_publicar devolve TEXT (id ou 'sem_destino_ativo')
begin
  if p_status_anterior is null or t.status = p_status_anterior
     or not (t.status in ('done', 'cancelled') or p_status_anterior in ('done', 'cancelled')) then
    return null;
  end if;
  if to_regprocedure('public.eventos_publicar(text,text,jsonb,jsonb,text,integer)') is null then
    return null;
  end if;

  v_base := jsonb_build_object(
    'sistema_dono', t.sistema,
    'versao_dono', t.versao,
    'titulo', t.titulo,
    'tipo', t.tipo,
    'origem', public.tarefas_origem(t.regra_id, t.criado_por_id, t.responsavel_id),
    'responsavel_colaborador_id', t.responsavel_id);
  v_ids := jsonb_strip_nulls(jsonb_build_object('tarefa_dono_id', t.id, 'dp_colaborador_id', t.responsavel_id));
  v_chave := 'tarefa:' || t.id || ':v' || t.versao;

  if p_status_anterior in ('done', 'cancelled') then
    v_id := public.eventos_publicar(
      'tarefa.reaberta', t.sistema,
      jsonb_strip_nulls(v_base || jsonb_build_object(
        'prazo', case when isfinite(t.prazo) then t.prazo end,
        'reaberta_em', t.status_mudou_em,
        'status_anterior', p_status_anterior)),
      v_ids, v_chave, 1);
  end if;

  if t.status in ('done', 'cancelled') then
    -- Atraso medido aqui, no dono, na regua de horas uteis; o consumidor nao recalcula.
    v_prazo := coalesce(p_prazo_anterior, t.prazo);
    if not isfinite(v_prazo) then
      v_prazo := null;
    end if;
    begin
      v_atraso := round(public.tarefas_horas_uteis_entre(v_prazo, t.concluida_em), 2);
    exception when sqlstate '22023' then
      v_atraso := null;
    end;
    v_id := public.eventos_publicar(
      case t.status when 'done' then 'tarefa.concluida' else 'tarefa.cancelada' end, t.sistema,
      jsonb_strip_nulls(v_base || jsonb_build_object(
        'prazo', v_prazo,
        'concluida_em', t.concluida_em,
        'atraso_horas_uteis', v_atraso,
        'regra_id', t.regra_id,
        'motivo_cancelamento', case when t.status = 'cancelled' then nullif(btrim(t.motivo_cancelamento), '') end)),
      v_ids, v_chave, 2);
  end if;
  return v_id;
end;
$$;
revoke all on function public.tarefas_publicar_ponte(public.tarefas, text, timestamptz) from public, anon, authenticated;

-- Histórico gravado como dono (o app não escreve em tarefa_eventos direto).
create or replace function public.tarefas_registrar_evento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo text;
begin
  if tg_op = 'INSERT' then
    v_tipo := 'tarefa.criada';
  elsif new.status is distinct from old.status and new.status = 'done' then
    v_tipo := 'tarefa.concluida';
  elsif new.status is distinct from old.status and new.status = 'cancelled' then
    v_tipo := 'tarefa.cancelada';
  else
    v_tipo := 'tarefa.atualizada';
  end if;
  insert into public.tarefa_eventos (tarefa_id, tipo, versao, autor_id, dados)
  values (new.id, v_tipo, new.versao, public.tarefas_meu_colaborador_id(),
          jsonb_strip_nulls(jsonb_build_object(
            'status', new.status, 'responsavel_id', new.responsavel_id, 'prazo', new.prazo,
            -- A-03/A-04/A-06: o histórico do painel mostra a coluna, o motivo da perda,
            -- o resultado e o cronômetro sem ler outra tabela.
            'coluna_id', new.coluna_id,
            'motivo_cancelamento', case when new.status = 'cancelled' then new.motivo_cancelamento end,
            'resultado', case when new.status = 'done' then new.resultado end,
            'cronometro', case when tg_op = 'UPDATE'
                                and (new.cronometro_iniciado_em is null) <> (old.cronometro_iniciado_em is null)
                               then case when new.cronometro_iniciado_em is null then 'pausado' else 'iniciado' end end,
            'tempo_gasto_minutos', case when tg_op = 'UPDATE'
                                         and new.tempo_gasto_minutos is distinct from old.tempo_gasto_minutos
                                        then new.tempo_gasto_minutos end)));
  if tg_op = 'UPDATE' then
    perform public.tarefas_publicar_ponte(new, old.status, old.prazo);
  end if;
  return new;
end;
$$;
revoke all on function public.tarefas_registrar_evento() from public, anon, authenticated;

drop trigger if exists tarefas_antes_de_gravar on public.tarefas;
create trigger tarefas_antes_de_gravar before insert or update on public.tarefas
  for each row execute function public.tarefas_antes_de_gravar();
drop trigger if exists tarefas_registrar_evento on public.tarefas;
create trigger tarefas_registrar_evento after insert or update on public.tarefas
  for each row execute function public.tarefas_registrar_evento();

-- Item obrigatório pendente impede concluir.
create or replace function public.tarefas_conferir_checklist()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Conclusão por evento (o fato já aconteceu lá fora) não é barrada: travar aqui
  -- faria o remetente reenviar para sempre. O checklist vale para quem fecha à mão.
  if coalesce(current_setting('promo_tarefas.via_evento', true), '') = 'sim' then
    return new;
  end if;
  if new.status = 'done' and old.status <> 'done' and exists (
       select 1 from public.tarefa_checklist c
        where c.tarefa_id = new.id and c.obrigatorio and not c.feito) then
    raise exception 'tarefa % tem item obrigatório pendente no checklist', new.id
      using errcode = 'P0001', hint = 'checklist_obrigatorio';
  end if;
  return new;
end;
$$;
revoke all on function public.tarefas_conferir_checklist() from public, anon, authenticated;
drop trigger if exists tarefas_conferir_checklist on public.tarefas;
create trigger tarefas_conferir_checklist before update on public.tarefas
  for each row execute function public.tarefas_conferir_checklist();

-- Fechamento (A-04 e A-06), na tela, na API, na regra e no robô:
--   - cancelar exige motivo da lista FECHADA do quadro (a própria, ou a padrão
--     quando o quadro não tem lista ou a tarefa não tem quadro):
--     motivo_cancelamento_obrigatorio (vazio) / motivo_cancelamento_invalido (fora da lista).
--     O motivo é gravado com a grafia da lista. Reabrir limpa o motivo.
--   - concluir exige resultado quando o quadro manda (exigir_resultado; padrão
--     'regra' = tarefa de regra exige, a própria não): resultado_obrigatorio.
--     Conclusão pelo evento grava o resultado sozinha (tarefas_processar_evento).
--   - concluir ou cancelar pausa o cronômetro e soma o tempo.
-- SECURITY DEFINER para ler a lista e o quadro que a RLS pode esconder de quem fecha.
create or replace function public.tarefas_conferir_fechamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_motivo text;
  v_exigir text;
begin
  if new.status = 'cancelled' and (tg_op = 'INSERT' or old.status is distinct from 'cancelled') then
    if length(btrim(coalesce(new.motivo_cancelamento, ''))) = 0 then
      raise exception 'tarefa % só cancela com motivo', new.id
        using errcode = 'P0001', hint = 'motivo_cancelamento_obrigatorio';
    end if;
    select m.motivo into v_motivo
      from public.tarefa_motivos_cancelamento m
     where m.ativo
       and lower(btrim(m.motivo)) = lower(btrim(new.motivo_cancelamento))
       and m.quadro_id is not distinct from (
             case when new.quadro_id is not null and exists (
                    select 1 from public.tarefa_motivos_cancelamento p
                     where p.quadro_id = new.quadro_id and p.ativo)
                  then new.quadro_id end);
    if v_motivo is null then
      raise exception 'motivo "%" não está na lista do quadro', new.motivo_cancelamento
        using errcode = 'P0001', hint = 'motivo_cancelamento_invalido';
    end if;
    new.motivo_cancelamento := v_motivo;
  elsif new.status <> 'cancelled' and tg_op = 'UPDATE' and old.status = 'cancelled' then
    new.motivo_cancelamento := null;
  end if;

  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done')
     and length(btrim(coalesce(new.resultado, ''))) = 0 then
    select q.exigir_resultado into v_exigir from public.tarefa_quadros q where q.id = new.quadro_id;
    v_exigir := coalesce(v_exigir, 'regra');
    if v_exigir = 'sempre' or (v_exigir = 'regra' and new.regra_id is not null) then
      raise exception 'tarefa % só conclui com o resultado escrito', new.id
        using errcode = 'P0001', hint = 'resultado_obrigatorio';
    end if;
  end if;

  if new.status in ('done', 'cancelled') and new.cronometro_iniciado_em is not null then
    new.tempo_gasto_minutos := new.tempo_gasto_minutos
      + greatest(0, round(extract(epoch from (now() - new.cronometro_iniciado_em)) / 60))::int;
    new.cronometro_iniciado_em := null;
  end if;
  return new;
end;
$$;
revoke all on function public.tarefas_conferir_fechamento() from public, anon, authenticated;
drop trigger if exists tarefas_conferir_fechamento on public.tarefas;
create trigger tarefas_conferir_fechamento before insert or update on public.tarefas
  for each row execute function public.tarefas_conferir_fechamento();

-- Coluna da tarefa: reposição, coerência (A-02) e limites (A-05), na tela, na API,
-- na regra e no robô. SECURITY DEFINER porque conta cartões que a RLS esconde de
-- quem move (a coluna enche com cartões de todo o time) e lê a configuração de
-- quadros que a pessoa não vê. É função de gatilho: o Postgres não deixa chamá-la
-- fora do gatilho, então quem chega aqui já passou pela RLS da própria tarefa.
--   1. reposição: UPDATE que muda só o status (concluir pela lista, a API, a regra
--      que fecha por evento) leva o cartão para a 1ª coluna ativa do MESMO quadro
--      com o status novo; sem coluna assim, o cartão sai da coluna (coluna_id nulo).
--   2. coerência: a coluna tem o status da tarefa e é do quadro dela (coluna_incoerente).
--   3. coluna_cheia: entrar (INSERT ou troca de coluna_id) numa coluna com
--      limite_cartoes que já tem esse número de cartões. Coluna de done/cancelled
--      não enche (é histórico). Reordenar dentro da coluna não conta.
--   4. limite_por_pessoa: o quadro com limite_por_pessoa recusa o responsável que
--      PUXA (UPDATE para 'doing', troca de responsável ou de quadro) o cartão a mais
--      em 'doing' NAQUELE quadro. A tarefa que a regra já cria em 'doing' não é
--      barrada: quem puxa trabalho é a pessoa, não o evento.
-- As contagens rodam com trava de transação por coluna e por (quadro, pessoa):
-- dois cartões entrando ao mesmo tempo não passam juntos pelo último lugar.
create or replace function public.tarefas_conferir_coluna()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.tarefa_colunas%rowtype;
  v_quadro uuid;
  v_limite int;
  v_n int;
begin
  if tg_op = 'UPDATE' and new.coluna_id is not null and new.coluna_id is not distinct from old.coluna_id
     and new.status is distinct from old.status then
    select * into c from public.tarefa_colunas where id = new.coluna_id;
    if found and c.status <> new.status then
      new.coluna_id := (select c2.id from public.tarefa_colunas c2
                         where c2.quadro_id = c.quadro_id and c2.ativo and c2.status = new.status
                         order by c2.posicao, c2.nome, c2.id limit 1);
    end if;
  end if;

  if new.coluna_id is not null then
    select * into c from public.tarefa_colunas where id = new.coluna_id;
    if not found or c.status <> new.status or (new.quadro_id is not null and c.quadro_id <> new.quadro_id) then
      raise exception 'coluna % nao pertence ao quadro % ou tem status diferente de %',
        new.coluna_id, new.quadro_id, new.status
        using errcode = 'P0001', hint = 'coluna_incoerente';
    end if;
    if (tg_op = 'INSERT' or new.coluna_id is distinct from old.coluna_id)
       and c.limite_cartoes is not null and c.status not in ('done', 'cancelled') then
      perform pg_advisory_xact_lock(hashtextextended('promo_tarefas:coluna:' || new.coluna_id::text, 0));
      select count(*) into v_n from public.tarefas t where t.coluna_id = new.coluna_id and t.id <> new.id;
      if v_n >= c.limite_cartoes then
        raise exception 'coluna % (%) cheia: % de % cartoes', c.nome, new.coluna_id, v_n, c.limite_cartoes
          using errcode = 'P0001', hint = 'coluna_cheia';
      end if;
    end if;
    new.coluna_retida_id := null;                  -- o cartão retido entrou numa coluna
  end if;

  v_quadro := coalesce(new.quadro_id, c.quadro_id);
  if tg_op = 'UPDATE' and new.status = 'doing' and new.responsavel_id is not null and v_quadro is not null
     and (old.status <> 'doing' or new.responsavel_id is distinct from old.responsavel_id
          or new.quadro_id is distinct from old.quadro_id) then
    select q.limite_por_pessoa into v_limite from public.tarefa_quadros q where q.id = v_quadro;
    if v_limite is not null then
      perform pg_advisory_xact_lock(
        hashtextextended('promo_tarefas:pessoa:' || v_quadro::text || ':' || new.responsavel_id::text, 0));
      select count(*) into v_n
        from public.tarefas t
       where t.id <> new.id and t.status = 'doing' and t.responsavel_id = new.responsavel_id
         and (t.quadro_id = v_quadro
              or t.coluna_id in (select c3.id from public.tarefa_colunas c3 where c3.quadro_id = v_quadro));
      if v_n >= v_limite then
        raise exception 'responsavel % ja tem % de % cartoes em andamento no quadro %',
          new.responsavel_id, v_n, v_limite, v_quadro
          using errcode = 'P0001', hint = 'limite_por_pessoa';
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.tarefas_conferir_coluna() from public, anon, authenticated;
drop trigger if exists tarefas_conferir_coluna on public.tarefas;
create trigger tarefas_conferir_coluna before insert or update on public.tarefas
  for each row execute function public.tarefas_conferir_coluna();

-- -----------------------------------------------------------------------------
-- 5.1 Penalidade diaria por atraso (0.15.0): tarefa.atrasada v1
-- -----------------------------------------------------------------------------
-- Uma vez por dia UTIL, cada tarefa aberta (status fora de done/cancelled) com
-- prazo vencido vira um evento tarefa.atrasada para quem pontua tirar pontos
-- naquele dia. Fim de semana e feriado do espelho nao publicam nada.
--   chave  tarefa:{id}:atraso:{AAAA-MM-DD}  -> rodar 2x no mesmo dia nao duplica
--   dia                 00:00 (America/Sao_Paulo) do dia apurado
--   dias_uteis_atraso   dias uteis D, ate o dia apurado inclusive, cuja abertura
--                       (D 08:00) ja e depois do prazo. Sobe 1 por dia util e so
--                       publica quando da 1 ou mais: prazo vencido antes das 08:00
--                       conta o proprio dia; vencido depois das 08:00 (mesmo antes
--                       da hora da varredura) so comeca no dia util seguinte, com 1.
--   atraso_horas_uteis  tarefas_horas_uteis_entre(prazo, p_agora), 2 casas
-- Devolve quantos eventos NOVOS publicou. Sem o kit de eventos, ou sem destino
-- ativo que assine tarefa.atrasada, devolve 0. Cada tarefa e apurada no proprio
-- bloco: uma linha que falha (ex.: prazo longe demais) e pulada com aviso e nao
-- derruba a penalidade das outras.
create or replace function public.tarefas_varrer_atrasos(p_agora timestamptz default now())
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_fuso  constant text := 'America/Sao_Paulo';
  c_abre  constant interval := interval '8 hours';   -- 08:00
  v_hoje  date;
  v_dia   timestamptz;
  v_chave text;
  v_dias  int;
  v_horas numeric;
  v_id    text;                        -- id do outbox ou 'sem_destino_ativo'
  v_n     int := 0;
  t       public.tarefas%rowtype;
begin
  if p_agora is null then
    raise exception 'varrer_atrasos_sem_data' using errcode = '22023';
  end if;
  if to_regprocedure('public.eventos_publicar(text,text,jsonb,jsonb,text,integer)') is null then
    return 0;
  end if;
  -- Ninguem assina tarefa.atrasada: nao publica. Sem isto cada tarefa atrasada
  -- viraria 1 linha por dia em evento_publicacao_falha (sem_destino).
  if not exists (select 1 from public.evento_destinos d
                  where d.ativo and ('tarefa.atrasada' = any (d.tipos) or '*' = any (d.tipos))) then
    return 0;
  end if;
  v_hoje := (p_agora at time zone c_fuso)::date;
  if not public.tarefas_eh_dia_util(v_hoje) then
    return 0;
  end if;
  v_dia := v_hoje::timestamp at time zone c_fuso;

  for t in
    select * from public.tarefas
     where status not in ('done', 'cancelled') and prazo is not null and isfinite(prazo) and prazo < p_agora
     order by prazo, id
  loop
    v_chave := 'tarefa:' || t.id || ':atraso:' || to_char(v_hoje, 'YYYY-MM-DD');
    -- Ja publicado hoje: eventos_publicar devolveria o mesmo id; aqui so conta o novo.
    continue when exists (select 1 from public.outbox o where o.tipo = 'tarefa.atrasada' and o.chave_unica = v_chave);

    begin
      -- Primeiro as horas: levanta 22023 se o prazo e longe demais, antes do laco por dia.
      v_horas := round(public.tarefas_horas_uteis_entre(t.prazo, p_agora), 2);
      select count(*) into v_dias
        from generate_series((t.prazo at time zone c_fuso)::date, v_hoje, interval '1 day') as d
       where d::date + c_abre > (t.prazo at time zone c_fuso)
         and public.tarefas_eh_dia_util(d::date);
      continue when v_dias < 1;     -- venceu hoje depois da abertura: conta a partir de amanha

      v_id := public.eventos_publicar(
        'tarefa.atrasada', t.sistema,
        jsonb_strip_nulls(jsonb_build_object(
          'sistema_dono', t.sistema,
          'versao_dono', t.versao,
          'titulo', t.titulo,
          'tipo', t.tipo,
          'prazo', t.prazo,
          'dia', v_dia,
          'dias_uteis_atraso', v_dias,
          'atraso_horas_uteis', v_horas,
          'origem', public.tarefas_origem(t.regra_id, t.criado_por_id, t.responsavel_id),
          'responsavel_colaborador_id', t.responsavel_id)),
        jsonb_strip_nulls(jsonb_build_object('tarefa_dono_id', t.id, 'dp_colaborador_id', t.responsavel_id)),
        v_chave,
        1);
      if v_id is not null and v_id <> 'sem_destino_ativo' then
        v_n := v_n + 1;
      end if;
    exception when others then
      raise warning 'promo-tarefas: atraso da tarefa % nao publicado: %', t.id, sqlerrm;
    end;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.tarefas_varrer_atrasos(timestamptz) from public, anon, authenticated;
grant execute on function public.tarefas_varrer_atrasos(timestamptz) to service_role;

-- Agenda: 11:15 UTC de seg a sex = 08:15 em Brasilia, logo depois da abertura do
-- expediente (feriado a propria funcao pula). So se o pg_cron existir; sem ele,
-- nada e agendado e quem quiser chama tarefas_varrer_atrasos() por outro cron.
-- cron.schedule com nome substitui o job de mesmo nome (reaplicavel).
-- Com pg_cron presente, erro ao agendar DERRUBA a migration (E093): antes virava
-- aviso e o motor ficava parado calado. Consulta: promo_tarefas_agenda_saude().
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('promo-tarefas-varrer-atrasos', '15 11 * * 1-5', 'select public.tarefas_varrer_atrasos()');
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 5.2 Quem recebe a tarefa: papel, chefe imediato, rodízio e carteira (A-08..A-10)
-- -----------------------------------------------------------------------------
-- A regra (e o robô, A-20) aponta para um PAPEL, nunca para uma pessoa: quem sai
-- de férias ou muda de cargo deixa de receber, e a próxima tarefa vai para quem
-- ocupa o papel (DIV-AU03). `regras_tarefa.responsavel`:
--   {"tipo":"fixo","colaborador_id":"..."} | {"tipo":"campo","campo":"..."} | {"tipo":"fila"}  (como antes)
--   {"tipo":"papel","papel":"analista_financeiro"
--      [,"do_time":true | "departamento_id":"..."] [,"sistema":"..."] [,"criterio":"vez"|"menor_carga"]}
--   {"tipo":"chefe_imediato"[,"campo":"dp_colaborador_id"]}   chefe de quem está no campo
--                                                              (no robô: do responsável atual)
--   {"tipo":"rodizio"[,"time_id":"..."][,"papel":"..."][,"criterio":"vez"|"menor_carga"]}
--   {"tipo":"carteira"[,"campo_empresa":"singu_empresa_id"]}  vendedor dono da empresa no Singu
-- Quem OCUPA um papel: colaborador disponível (tarefas_disponivel) com o cargo do
-- DP igual ao papel (acesso_usuario.cargo_id, eventos colaborador.*) OU com o papel
-- provisionado (acesso_papeis, eventos acesso.provisionar/revogar). Papel com mais
-- de um ocupante reveza entre eles. Papel vago: a tarefa fica na fila do time e
-- abre UMA tarefa "Papel X sem ocupante" para o coordenador do time, que fecha
-- sozinha quando o papel ganha ocupante.
-- O que é decisão do dono fica em tarefa_config (nunca no código): o papel do
-- coordenador e o prazo da tarefa de papel vago; o de-para dos departamentos do DP
-- para os times fica em tarefa_times_dp.

-- 0.19.30: `acesso_papeis` NAO nasce mais aqui — o dono e o promo-acessos
-- (sql/promo_acessos_modelo.sql). Duas copias da mesma tabela divergiram em
-- producao (uma com valido_ate, outra sem); a guarda do topo ja exige a tabela
-- irma, esta confere a de papeis.
do $$
begin
  if to_regclass('public.acesso_papeis') is null then
    raise exception 'ERRO acesso_papeis_ausente'
      using hint = 'aplique antes a copia de promo_acessos_modelo.sql (dono de acesso_papeis)';
  end if;
end
$$;

-- De-para do departamento do DP V3 (departamentos.id ou o nome em minúsculas) para
-- o time_id dos quadros e regras ('financeiro', 'compras'...). Configuração da TI
-- (decisão do dono sobre a taxonomia); sem linha aqui o evento colaborador.* não
-- troca o departamento que a TI carregou.
create table if not exists public.tarefa_times_dp (
  dp_departamento text primary key check (length(btrim(dp_departamento)) > 0),
  time_id         text not null check (length(btrim(time_id)) > 0),
  atualizado_em   timestamptz not null default now()
);

-- Configuração do motor que depende de decisão do dono. Valor em JSON.
create table if not exists public.tarefa_config (
  chave         text primary key check (chave ~ '^[a-z0-9_]+$'),
  valor         jsonb not null,
  descricao     text,
  atualizado_em timestamptz not null default now()
);
insert into public.tarefa_config (chave, valor, descricao) values
  ('papel_coordenador', '"coordenador"'::jsonb,
   'Papel (cargo do DP ou perfil do promo-acessos) do coordenador do time dono do quadro: recebe "Papel X sem ocupante" e "Tratar robô parado". Proposta do plano 200; o dono confirma o nome.'),
  ('papel_vago_sla_horas_uteis', '4'::jsonb,
   'Prazo, em horas úteis, da tarefa "Papel X sem ocupante". Proposta do plano 200 (A-08).')
on conflict (chave) do nothing;

-- Posição do rodízio (A-09): o último que recebeu em cada fila. Lida com trava de
-- linha (FOR UPDATE): dois eventos ao mesmo tempo nunca caem na mesma pessoa na mesma vez.
create table if not exists public.tarefa_rodizio_posicao (
  chave                 text primary key,               -- 'time:<time_id>[:<papel>]' | 'papel:<papel>:<escopo>'
  ultimo_colaborador_id uuid,
  atualizado_em         timestamptz not null default now()
);

-- Carteira (A-10): espelho local do dono da empresa no Singu V2, alimentado só pelo
-- evento singu.carteira.transferida. Nenhuma regra nem robô escreve aqui (trava-K2):
-- o vendedor só muda pelo Singu. vendedor nulo = empresa sem dono (vai para a fila).
create table if not exists public.tarefa_carteira (
  singu_empresa_id        text primary key,
  vendedor_colaborador_id uuid,
  transferida_em          timestamptz not null,
  origem_evento_id        uuid,
  atualizado_em           timestamptz not null default now()
);

-- Papel vago (A-08): uma tarefa aberta por papel e escopo; fecha quando o papel ganha ocupante.
create table if not exists public.tarefa_papeis_vagos (
  tarefa_id  uuid primary key references public.tarefas(id),
  papel      text not null,
  escopo     text not null,                               -- departamento do papel; '*' = qualquer
  sistema    text,                                        -- filtro de sistema do papel; null = qualquer
  aberta_em  timestamptz not null default now(),
  fechada_em timestamptz
);
create unique index if not exists tarefa_papeis_vagos_aberta_uidx
  on public.tarefa_papeis_vagos (papel, escopo) where fechada_em is null;

-- Ferias (0.23.0): espelho do periodo marcado no DP V3, alimentado por ferias.*. A
-- pessoa fica indisponivel pela DATA, nao pela situacao do cadastro: o DP nao muda
-- colaboradores.status quando as ferias comecam, e um colaborador.atualizado no meio
-- delas (troca de telefone) diria 'ativo'. Um colaborador pode ter varios periodos.
create table if not exists public.tarefa_ferias (
  dp_ferias_id   text primary key,
  colaborador_id uuid not null,
  inicio         date not null,
  fim            date not null,
  situacao       text not null check (situacao in ('marcada', 'encerrada', 'cancelada')),
  ocorrido_em    timestamptz not null,                    -- do evento: o mais velho nao desfaz o novo
  atualizado_em  timestamptz not null default now(),
  check (fim >= inicio)
);
create index if not exists tarefa_ferias_colaborador_idx
  on public.tarefa_ferias (colaborador_id, inicio, fim) where situacao = 'marcada';

alter table public.tarefa_ferias          enable row level security;
revoke all on public.tarefa_ferias from anon, authenticated;
grant all on public.tarefa_ferias to service_role;
-- Sem policy: ferias de colega nao e dado de tela; so o servidor e as funcoes do dono leem.
alter table public.tarefa_times_dp        enable row level security;
alter table public.tarefa_config          enable row level security;
alter table public.tarefa_rodizio_posicao enable row level security;
alter table public.tarefa_carteira        enable row level security;
alter table public.tarefa_papeis_vagos    enable row level security;
revoke all on public.tarefa_times_dp, public.tarefa_config,
              public.tarefa_rodizio_posicao, public.tarefa_carteira, public.tarefa_papeis_vagos
  from anon, authenticated;
grant all on public.tarefa_times_dp, public.tarefa_config,
             public.tarefa_rodizio_posicao, public.tarefa_carteira, public.tarefa_papeis_vagos
  to service_role;
-- O colaborador vê os próprios papéis; a configuração e o de-para, qualquer
-- colaborador ativo (não é dado de ninguém). Rodízio, carteira e vagas: só o
-- servidor (a carteira diz quem é dono de qual cliente; o resolvedor lê como dono).
grant select on public.tarefa_times_dp, public.tarefa_config to authenticated;
drop policy if exists tarefa_times_dp_ler on public.tarefa_times_dp;
create policy tarefa_times_dp_ler on public.tarefa_times_dp
  for select to authenticated using (public.tarefas_meu_colaborador_id() is not null);
drop policy if exists tarefa_config_ler on public.tarefa_config;
create policy tarefa_config_ler on public.tarefa_config
  for select to authenticated using (public.tarefas_meu_colaborador_id() is not null);
-- tarefa_rodizio_posicao, tarefa_carteira, tarefa_papeis_vagos: sem policy para
-- authenticated/anon (só service_role e as funções do dono).

create or replace function public.tarefas_config(p_chave text, p_padrao jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select c.valor from public.tarefa_config c where c.chave = p_chave), p_padrao)
$$;

-- Disponível para receber tarefa: conta ativa e no prazo, situação do DP fora de
-- férias, afastado e desligado E hoje fora de um período de férias marcado (0.23.0).
create or replace function public.tarefas_disponivel(p_colaborador_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select u.ativo and (u.valido_ate is null or u.valido_ate > now())
           and coalesce(u.situacao, 'ativo') not in ('ferias', 'afastado', 'desligado')
           and not exists (select 1 from public.tarefa_ferias f
                            where f.colaborador_id = p_colaborador_id and f.situacao = 'marcada'
                              and (now() at time zone 'America/Sao_Paulo')::date between f.inicio and f.fim)
      from public.acesso_usuario u
       where coalesce(u.dp_colaborador_id, u.colaborador_id) = p_colaborador_id), false)
$$;

-- Ocupantes disponíveis de um papel (null = qualquer papel) num departamento
-- (null = qualquer), em ordem estável.
create or replace function public.tarefas_ocupantes(p_papel text, p_departamento text default null, p_sistema text default null)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  -- `coalesce`: a linha do DP sempre tem os dois; a da TI pode ter so um.
  select coalesce(array_agg(coalesce(u.dp_colaborador_id, u.colaborador_id)
                            order by coalesce(u.dp_colaborador_id, u.colaborador_id)), '{}'::uuid[])
    from public.acesso_usuario u
   where public.tarefas_disponivel(coalesce(u.dp_colaborador_id, u.colaborador_id))
     and (p_departamento is null or u.departamento_id = p_departamento)
     and (p_papel is null
          or u.cargo_id = p_papel
          or exists (select 1 from public.acesso_papeis ap
                      where ap.colaborador_id = coalesce(u.dp_colaborador_id, u.colaborador_id)
                        and ap.papel = p_papel and ap.ativo
                        and (ap.desde is null or ap.desde <= now())
                        and (ap.valido_ate is null or ap.valido_ate > now())
                        and (p_sistema is null or ap.sistema = p_sistema)))
$$;

-- Rodízio (A-09): escolhe o próximo da fila `p_chave` entre `p_membros`.
--   'vez' (padrão)  o primeiro depois do último que recebeu (em ordem de id), dando a volta;
--   'menor_carga'   quem tem menos tarefas abertas no quadro (sem quadro: no time); empate vai pela vez.
-- A linha da posição fica travada até o fim da transação: o segundo evento simultâneo
-- espera e lê a posição já andada.
create or replace function public.tarefas_rodizio_escolher(
  p_chave text, p_membros uuid[], p_criterio text, p_quadro_id uuid, p_time_id text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ultimo uuid;
  v_escolhido uuid;
begin
  if coalesce(cardinality(p_membros), 0) = 0 then
    return null;
  end if;
  insert into public.tarefa_rodizio_posicao (chave) values (p_chave) on conflict (chave) do nothing;
  select r.ultimo_colaborador_id into v_ultimo
    from public.tarefa_rodizio_posicao r where r.chave = p_chave for update;
  select m.id into v_escolhido
    from unnest(p_membros) as m(id)
   order by case when p_criterio = 'menor_carga' then
              (select count(*) from public.tarefas t
                where t.responsavel_id = m.id and t.status not in ('done', 'cancelled')
                  and case when p_quadro_id is not null then t.quadro_id = p_quadro_id
                           else t.time_id is not distinct from p_time_id end)
            else 0 end,
            (v_ultimo is not null and m.id <= v_ultimo),
            m.id
   limit 1;
  update public.tarefa_rodizio_posicao
     set ultimo_colaborador_id = v_escolhido, atualizado_em = now()
   where chave = p_chave;
  return v_escolhido;
end;
$$;

-- O responsável que a regra (ou o robô) pede, resolvido agora. Devolve
-- {colaborador_id, origem[, motivo][, papel_vago, escopo, sistema_papel]}; colaborador_id
-- nulo = fila do time. p_base = de quem é o chefe quando o chefe_imediato não traz
-- campo (no robô, o responsável atual). Tipo desconhecido segue como antes: fila.
create or replace function public.tarefas_resolver_responsavel(
  p_resp jsonb, p_dados jsonb, p_time_id text, p_quadro_id uuid default null, p_base uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo    text := coalesce(p_resp->>'tipo', 'fila');
  v_id      uuid;
  v_membros uuid[];
  v_dep     text;
  v_papel   text;
  v_base    uuid;
  v_empresa text;
  v_dist    text;
begin
  if v_tipo = 'fixo' then
    return jsonb_build_object('colaborador_id', nullif(p_resp->>'colaborador_id', '')::uuid, 'origem', 'fixo');
  elsif v_tipo = 'campo' then
    return jsonb_build_object('colaborador_id',
      nullif(public.tarefas_valor(p_dados, p_resp->>'campo') #>> '{}', '')::uuid, 'origem', 'campo');

  elsif v_tipo = 'papel' then
    v_papel := nullif(btrim(p_resp->>'papel'), '');
    v_dep := case when coalesce((p_resp->>'do_time')::boolean, false) then p_time_id
                  else nullif(p_resp->>'departamento_id', '') end;
    v_membros := public.tarefas_ocupantes(v_papel, v_dep, nullif(p_resp->>'sistema', ''));
    if v_papel is null or cardinality(v_membros) = 0 then
      return jsonb_strip_nulls(jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'papel_vago',
        'papel_vago', v_papel, 'escopo', coalesce(v_dep, '*'), 'sistema_papel', nullif(p_resp->>'sistema', '')));
    end if;
    v_id := case when cardinality(v_membros) = 1 then v_membros[1]
                 else public.tarefas_rodizio_escolher('papel:' || v_papel || ':' || coalesce(v_dep, '*'),
                                                       v_membros, p_resp->>'criterio', p_quadro_id, p_time_id) end;
    return jsonb_build_object('colaborador_id', v_id, 'origem', 'papel');

  elsif v_tipo = 'chefe_imediato' then
    v_base := coalesce(case when p_resp ? 'campo'
                            then nullif(public.tarefas_valor(p_dados, p_resp->>'campo') #>> '{}', '')::uuid end,
                       p_base);
    select u.chefe_id into v_id from public.acesso_usuario u
     where coalesce(u.dp_colaborador_id, u.colaborador_id) = v_base;
    if v_id is null or not public.tarefas_disponivel(v_id) then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'sem_chefe');
    end if;
    return jsonb_build_object('colaborador_id', v_id, 'origem', 'chefe_imediato');

  elsif v_tipo = 'rodizio' then
    v_dep := coalesce(nullif(p_resp->>'time_id', ''), p_time_id);
    v_papel := nullif(btrim(p_resp->>'papel'), '');
    if v_dep is null then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'rodizio_sem_time');
    end if;
    v_id := public.tarefas_rodizio_escolher('time:' || v_dep || coalesce(':' || v_papel, ''),
                                            public.tarefas_ocupantes(v_papel, v_dep, null),
                                            p_resp->>'criterio', p_quadro_id, v_dep);
    if v_id is null then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'time_sem_membro');
    end if;
    return jsonb_build_object('colaborador_id', v_id, 'origem', 'rodizio');

  elsif v_tipo = 'carteira' then
    v_empresa := nullif(public.tarefas_valor(p_dados, coalesce(nullif(p_resp->>'campo_empresa', ''), 'singu_empresa_id')) #>> '{}', '');
    select k.vendedor_colaborador_id into v_id from public.tarefa_carteira k where k.singu_empresa_id = v_empresa;
    if v_id is null then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'empresa_sem_dono');
    end if;
    if not public.tarefas_disponivel(v_id) then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'vendedor_indisponivel');
    end if;
    return jsonb_build_object('colaborador_id', v_id, 'origem', 'carteira');

  elsif v_tipo = 'fila' then
    select q.distribuicao into v_dist from public.tarefa_quadros q where q.id = p_quadro_id;
    if v_dist in ('rodizio', 'menor_carga') then
      return public.tarefas_resolver_responsavel(
        jsonb_build_object('tipo', 'rodizio', 'criterio', case when v_dist = 'menor_carga' then 'menor_carga' else 'vez' end),
        p_dados, p_time_id, p_quadro_id, p_base);
    end if;
    return jsonb_build_object('colaborador_id', null, 'origem', 'fila');
  end if;
  return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'tipo_desconhecido');
end;
$$;

-- O responsável que se grava é conferido ao gravar a regra (e o robô): tipo
-- conhecido e o que cada tipo exige. not valid: regra antiga não barra a reaplicação.
create or replace function public.tarefas_responsavel_valido(p_resp jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_resp) = 'object'
     and case coalesce(p_resp->>'tipo', '')
           when 'fila' then true
           when 'fixo' then coalesce(p_resp->>'colaborador_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           when 'campo' then length(btrim(coalesce(p_resp->>'campo', ''))) > 0
           when 'papel' then length(btrim(coalesce(p_resp->>'papel', ''))) > 0
           when 'chefe_imediato' then true
           when 'rodizio' then true
           when 'carteira' then true
           else false
         end
     and coalesce(p_resp->>'criterio', 'vez') in ('vez', 'menor_carga')
$$;
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.regras_tarefa'::regclass and conname = 'regras_tarefa_responsavel_valido') then
    alter table public.regras_tarefa add constraint regras_tarefa_responsavel_valido
      check (public.tarefas_responsavel_valido(responsavel)) not valid;
  end if;
end $$;

-- Papel vago (A-08): abre (uma só) "Papel X sem ocupante: definir responsável" para
-- o coordenador do time (tarefa_config.papel_coordenador). Coordenador também vago
-- (ou é o próprio papel vago) = fila do time, sem abrir outra vaga em cascata.
create or replace function public.tarefas_abrir_papel_vago(
  p_papel text, p_escopo text, p_sistema_papel text, p_sistema text, p_time_id text, p_evento_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- Fecha as tarefas de papel vago cujo papel já tem ocupante (depois de um
-- colaborador.* ou acesso.*). Conclusão pelo evento: grava o resultado sozinha.
create or replace function public.tarefas_fechar_papeis_preenchidos(p_tipo text)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_fechadas uuid[] := '{}';
begin
  for v in select pv.* from public.tarefa_papeis_vagos pv where pv.fechada_em is null order by pv.aberta_em loop
    continue when cardinality(public.tarefas_ocupantes(v.papel, nullif(v.escopo, '*'), v.sistema)) = 0;
    perform set_config('promo_tarefas.via_evento', 'sim', true);
    update public.tarefas t
       set status = 'done',
           resultado = coalesce(nullif(btrim(t.resultado), ''), 'Papel ' || v.papel || ' ganhou ocupante (evento ' || p_tipo || ')')
     where t.id = v.tarefa_id and t.status not in ('done', 'cancelled');
    perform set_config('promo_tarefas.via_evento', '', true);
    update public.tarefa_papeis_vagos set fechada_em = now() where tarefa_id = v.tarefa_id;
    v_fechadas := v_fechadas || v.tarefa_id;
  end loop;
  return v_fechadas;
end;
$$;

-- colaborador.criado | atualizado | cargo.alterado | desligado (DP V3) -> acesso_usuario.
-- Cargo e chefe vêm como o DP mandou (nulo = não casado). Departamento: pelo de-para
-- tarefa_times_dp; sem de-para, fica o que a TI carregou (colaborador novo fica com o
-- id do DP).
-- 0.23.0: `colaborador.cargo.alterado` (o DP manda este NO LUGAR do atualizado quando
-- cargo ou departamento muda) entra pelo mesmo caminho, e o de-para passa a gravar
-- também `time_id`, que é a coluna que a fila do time compara (tarefas_pode): sem ela
-- a pessoa trocava de time e continuava vendo a fila do antigo. Departamento que mudou
-- e não tem de-para tira a pessoa do time antigo (aviso departamento_sem_de_para).
-- auth_user_id (o login deste sistema) nunca vem do DP. Evento mais velho que o último
-- aplicado (atualizado_em) é ignorado: colaborador.atualizado não tem chave de negócio.
-- E027 §1/§2: a pessoa do DP é `dp_colaborador_id`; `chefe_id` recebe a PESSOA que o
-- DP manda, direto, porque a coluna e `references acesso_usuario(colaborador_id)`.
create or replace function public.tarefas_aplicar_colaborador(p_tipo text, p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u        public.acesso_usuario%rowtype;
  v_achou  boolean;
  v_id     uuid := coalesce(nullif(p_dados->>'colaborador_id', ''), nullif(p_dados->>'dp_colaborador_id', ''))::uuid;
  v_em     timestamptz := nullif(p_dados->>'atualizado_em', '')::timestamptz;
  v_time   text;
  v_dep    text;
  v_cargo  text;
  v_chefe  uuid;
  -- Só o cargo.alterado traz o anterior; nos outros não há como saber se mudou.
  v_mudou_dep boolean := p_tipo = 'colaborador.cargo.alterado'
    and (nullif(p_dados->>'departamento_id', '') is distinct from nullif(p_dados->>'departamento_id_anterior', '')
         or lower(btrim(coalesce(p_dados->>'departamento', ''))) <> lower(btrim(coalesce(p_dados->>'departamento_anterior', ''))));
begin
  if v_id is null then
    raise exception 'colaborador_sem_id' using errcode = '22023';
  end if;
  select * into u from public.acesso_usuario where dp_colaborador_id = v_id for update;
  v_achou := found;
  if v_achou and u.dp_atualizado_em is not null and v_em is not null and v_em < u.dp_atualizado_em then
    return jsonb_build_object('colaborador_id', v_id, 'aplicado', false, 'motivo', 'evento_mais_velho');
  end if;

  select d.time_id into v_time from public.tarefa_times_dp d
   where d.dp_departamento in (nullif(p_dados->>'departamento_id', ''), nullif(p_dados->>'dp_departamento_id', ''),
                               lower(btrim(nullif(p_dados->>'departamento', ''))))
   order by (d.dp_departamento = lower(btrim(coalesce(p_dados->>'departamento', '')))), d.dp_departamento
   limit 1;
  v_dep := coalesce(v_time,
                    case when v_achou and not v_mudou_dep then u.departamento_id end,
                    nullif(p_dados->>'departamento_id', ''), nullif(p_dados->>'dp_departamento_id', ''));
  v_cargo := case when p_dados ? 'cargo_id' or p_dados ? 'dp_cargo_id'
                  then coalesce(nullif(p_dados->>'cargo_id', ''), nullif(p_dados->>'dp_cargo_id', ''))
                  else u.cargo_id end;
  if p_dados ? 'chefe_id' then
    v_chefe := nullif(p_dados->>'chefe_id', '')::uuid;   -- chefe_id e pessoa, como no DP
  else
    v_chefe := u.chefe_id;
  end if;

  insert into public.acesso_usuario (colaborador_id, dp_colaborador_id, email, ativo, departamento_id, time_id, chefe_id,
                                     cargo_id, situacao, dp_atualizado_em, atualizado_em)
  values (v_id, v_id,
          coalesce(nullif(p_dados->>'email_corporativo', ''), u.email, ''),
          case when p_tipo = 'colaborador.desligado' then false
               else coalesce((p_dados->>'ativo')::boolean, u.ativo, true) end,
          v_dep, coalesce(v_time, case when not v_mudou_dep then u.time_id end), v_chefe, v_cargo,
          case when p_tipo = 'colaborador.desligado' then 'desligado'
               else coalesce(nullif(p_dados->>'status', ''), u.situacao) end,
          coalesce(v_em, u.dp_atualizado_em), now())
  on conflict (colaborador_id) do update set
    -- Espelho, nao sobrescrita: linha da TI pode ter so `auth_user_id` (login) ou so
    -- `colaborador_id`; o evento do DP nao pode apagar o que o outro lado gravou.
    dp_colaborador_id = coalesce(excluded.dp_colaborador_id, acesso_usuario.dp_colaborador_id),
    email = excluded.email, ativo = excluded.ativo, departamento_id = excluded.departamento_id,
    time_id = excluded.time_id,
    chefe_id = excluded.chefe_id, cargo_id = excluded.cargo_id, situacao = excluded.situacao,
    dp_atualizado_em = excluded.dp_atualizado_em, atualizado_em = now();
  return jsonb_strip_nulls(jsonb_build_object('colaborador_id', v_id, 'aplicado', true,
    'aviso', case when v_time is null and coalesce(p_dados->>'departamento_id', p_dados->>'departamento') is not null
                  then 'departamento_sem_de_para' end));
end;
$$;

-- ferias.* (DP V3, 0.23.0) -> tarefa_ferias. Vale o período aprovado; pedido que ainda
-- não foi aprovado não muda nada. O `status` destes eventos é o das FÉRIAS e o DP hoje
-- manda a entrada em férias como ferias.alterada com status em_gozo: por isso o que
-- decide no alterada é o status, não o nome do evento.
create or replace function public.tarefas_aplicar_ferias(p_tipo text, p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id     text := coalesce(nullif(p_dados->>'dp_ferias_id', ''), nullif(p_dados->>'ferias_id', ''));
  v_col    uuid := coalesce(nullif(p_dados->>'dp_colaborador_id', ''), nullif(p_dados->>'colaborador_id', ''))::uuid;
  v_inicio date := nullif(p_dados->>'data_inicio', '')::date;
  v_fim    date := nullif(p_dados->>'data_fim', '')::date;
  v_em     timestamptz := coalesce(nullif(p_dados->>'ocorrido_em', '')::timestamptz, now());
  v_status text := coalesce(p_dados->>'status', '');
  v_sit    text;
  v_n      int;
begin
  if v_id is null or v_col is null then
    raise exception 'ferias_sem_id_ou_colaborador' using errcode = '22023';
  end if;
  v_sit := case
    when p_tipo = 'ferias.cancelada' or p_dados->>'cancelado' = 'true' then 'cancelada'
    when p_tipo = 'ferias.concluida' then 'encerrada'
    when p_tipo in ('ferias.aprovada', 'ferias.iniciada') then 'marcada'
    when p_tipo = 'ferias.alterada' and v_status in ('aprovada', 'agendada', 'em_gozo', 'em_andamento') then 'marcada'
    when p_tipo = 'ferias.alterada' and v_status in ('concluida', 'vencida') then 'encerrada'
    when p_tipo = 'ferias.alterada' and v_status in ('cancelada', 'rejeitada') then 'cancelada'
  end;
  if v_sit is null then
    -- Pedido ainda em análise. Se já valia e voltou para análise, deixa de valer.
    update public.tarefa_ferias set situacao = 'cancelada', ocorrido_em = v_em, atualizado_em = now()
     where dp_ferias_id = v_id and situacao = 'marcada' and ocorrido_em <= v_em and p_tipo = 'ferias.alterada';
    get diagnostics v_n = row_count;
    return jsonb_strip_nulls(jsonb_build_object('colaborador_id', v_col, 'aplicado', v_n > 0,
      'motivo', case when v_n = 0 then 'ferias_nao_aprovadas' end));
  end if;
  if v_inicio is null or v_fim is null then
    if v_sit = 'marcada' then
      raise exception 'ferias_sem_periodo' using errcode = '22023';
    end if;
    update public.tarefa_ferias set situacao = v_sit, ocorrido_em = v_em, atualizado_em = now()
     where dp_ferias_id = v_id and ocorrido_em <= v_em;
  else
    -- Cancelada que chega antes da aprovada também grava: senão a aprovada atrasada valeria.
    insert into public.tarefa_ferias (dp_ferias_id, colaborador_id, inicio, fim, situacao, ocorrido_em)
    values (v_id, v_col, v_inicio, v_fim, v_sit, v_em)
    on conflict (dp_ferias_id) do update set
      colaborador_id = excluded.colaborador_id, inicio = excluded.inicio, fim = excluded.fim,
      situacao = excluded.situacao, ocorrido_em = excluded.ocorrido_em, atualizado_em = now()
    where public.tarefa_ferias.ocorrido_em <= excluded.ocorrido_em;
  end if;
  get diagnostics v_n = row_count;
  return jsonb_strip_nulls(jsonb_build_object('colaborador_id', v_col, 'aplicado', v_n > 0, 'situacao', v_sit,
    'motivo', case when v_n = 0 then 'evento_mais_velho' end));
end;
$$;

-- acesso.provisionar | acesso.revogar (Central de Acessos do DP) -> acesso_papeis.
-- Provisionar garante a linha do colaborador em acesso_usuario (sem login ainda).
create or replace function public.tarefas_aplicar_acesso(p_tipo text, p_evento_id uuid, p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id      uuid := coalesce(nullif(p_dados->>'dp_colaborador_id', ''), nullif(p_dados->>'colaborador_id', ''))::uuid;
  v_sistema text := nullif(btrim(p_dados->>'sistema'), '');
  v_papel   text := nullif(btrim(p_dados->>'perfil'), '');
  v_n       int;
begin
  if v_id is null or v_sistema is null or (p_tipo = 'acesso.provisionar' and v_papel is null) then
    raise exception 'acesso_sem_colaborador_sistema_ou_perfil' using errcode = '22023';
  end if;
  if p_tipo = 'acesso.provisionar' then
    -- `colaborador_id` e a pessoa (DP) e `auth_user_id`/`user_id` sao a conta desta
    -- aplicacao (E027). O papel e da pessoa, entao `acesso_papeis.colaborador_id`
    -- segue com o id do DP. A linha nasce pelo evento do DP (que traz e-mail e
    -- situacao); aqui so garantir que ela exista sem apagar o que ja veio.
    insert into public.acesso_usuario (colaborador_id, dp_colaborador_id, email)
    values (v_id, v_id, '') on conflict (colaborador_id) do
      update set dp_colaborador_id = coalesce(public.acesso_usuario.dp_colaborador_id, excluded.dp_colaborador_id);
    insert into public.acesso_papeis (colaborador_id, sistema, papel, ativo, desde, valido_ate, origem_evento_id)
    values (v_id, v_sistema, v_papel, true,
            nullif(p_dados #>> '{vigencia,inicio}', '')::timestamptz,
            nullif(p_dados #>> '{vigencia,fim}', '')::timestamptz, p_evento_id)
    on conflict (colaborador_id, sistema, papel) do update set
      ativo = true, desde = excluded.desde, valido_ate = excluded.valido_ate,
      origem_evento_id = excluded.origem_evento_id, atualizado_em = now();
    return jsonb_build_object('colaborador_id', v_id, 'papel', v_papel, 'aplicado', true);
  end if;
  update public.acesso_papeis set ativo = false, atualizado_em = now(), origem_evento_id = p_evento_id
   where colaborador_id = v_id and sistema = v_sistema and (v_papel is null or papel = v_papel) and ativo;
  get diagnostics v_n = row_count;
  return jsonb_strip_nulls(jsonb_build_object('colaborador_id', v_id, 'papel', v_papel, 'revogados', v_n));
end;
$$;

-- singu.carteira.transferida (Singu V2) -> tarefa_carteira. Transferência mais
-- velha que a gravada não desfaz a nova.
create or replace function public.tarefas_aplicar_carteira(p_evento_id uuid, p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa text := coalesce(nullif(p_dados->>'singu_empresa_id', ''), nullif(p_dados->>'empresa_id', ''));
  v_vend    uuid := nullif(p_dados->>'vendedor_colaborador_id', '')::uuid;
  v_em      timestamptz := coalesce(nullif(p_dados->>'transferida_em', '')::timestamptz, now());
  v_n       int;
begin
  if v_empresa is null then
    raise exception 'carteira_sem_empresa' using errcode = '22023';
  end if;
  insert into public.tarefa_carteira (singu_empresa_id, vendedor_colaborador_id, transferida_em, origem_evento_id)
  values (v_empresa, v_vend, v_em, p_evento_id)
  on conflict (singu_empresa_id) do update set
    vendedor_colaborador_id = excluded.vendedor_colaborador_id, transferida_em = excluded.transferida_em,
    origem_evento_id = excluded.origem_evento_id, atualizado_em = now()
  where public.tarefa_carteira.transferida_em <= excluded.transferida_em;
  get diagnostics v_n = row_count;
  return jsonb_build_object('singu_empresa_id', v_empresa, 'aplicado', v_n > 0);
end;
$$;

revoke all on function public.tarefas_config(text, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_disponivel(uuid) from public, anon, authenticated;
revoke all on function public.tarefas_ocupantes(text, text, text) from public, anon, authenticated;
revoke all on function public.tarefas_rodizio_escolher(text, uuid[], text, uuid, text) from public, anon, authenticated;
revoke all on function public.tarefas_resolver_responsavel(jsonb, jsonb, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.tarefas_abrir_papel_vago(text, text, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.tarefas_fechar_papeis_preenchidos(text) from public, anon, authenticated;
revoke all on function public.tarefas_aplicar_colaborador(text, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_aplicar_ferias(text, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_aplicar_acesso(text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_aplicar_carteira(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.tarefas_config(text, jsonb) to service_role;
grant execute on function public.tarefas_disponivel(uuid) to service_role;
grant execute on function public.tarefas_ocupantes(text, text, text) to service_role;
grant execute on function public.tarefas_resolver_responsavel(jsonb, jsonb, text, uuid, uuid) to service_role;

-- -----------------------------------------------------------------------------
-- 6. Funções de regra (puras) e o processamento do evento
-- -----------------------------------------------------------------------------
-- Valor de `dados` por caminho com pontos ('fornecedor.nome').
create or replace function public.tarefas_valor(p_dados jsonb, p_campo text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select p_dados #> string_to_array(p_campo, '.')
$$;

-- Troca {campo} pelo valor em `dados` (texto); marcador sem valor vira vazio.
create or replace function public.tarefas_preencher_modelo(p_modelo text, p_dados jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_saida text := p_modelo;
  v_marcador text;
  v_valor jsonb;
begin
  if p_modelo is null then return null; end if;
  for v_marcador in select distinct m[1] from regexp_matches(p_modelo, '\{([A-Za-z0-9_.]+)\}', 'g') as m loop
    v_valor := public.tarefas_valor(p_dados, v_marcador);
    v_saida := replace(v_saida, '{' || v_marcador || '}',
                       coalesce(case jsonb_typeof(v_valor) when 'string' then v_valor #>> '{}' else v_valor::text end, ''));
  end loop;
  return v_saida;
end;
$$;

-- Condição (A-21): árvore sem fórmula livre, para regras e robôs.
--   grupo  [ ... ]                 (lista antiga = "todos", continua valendo)
--          {"todos": [ ... ]}      E lógico     |  {"algum": [ ... ]}  OU lógico
--   folha  {"campo": "a.b", "op": "...", "valor": ...}
--   op     eq, neq, in, existe, gt, gte, lt, lte (número, como antes)
--          contem, comeca_com (texto, sem diferença de maiúscula; contem em lista = tem o item)
--          vazio (ausente, nulo, texto em branco ou lista vazia)
--          antes_de, depois_de (data ISO ou {"hoje_mais_horas_uteis": N}, na régua de horas úteis)
--          entre ([min, max], números ou datas, inclusive)
-- No máximo 3 níveis de grupo: a condição com 4 é recusada ao gravar.
create or replace function public.tarefas_condicao_valida(p_cond jsonb, p_nivel int default 1)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_itens jsonb;
  i jsonb;
begin
  if p_cond is null or p_nivel > 3 then
    return false;
  end if;
  if jsonb_typeof(p_cond) = 'array' then
    v_itens := p_cond;
  elsif jsonb_typeof(p_cond) = 'object' and (p_cond ? 'todos') <> (p_cond ? 'algum')
        and (select count(*) from jsonb_object_keys(p_cond)) = 1 then
    v_itens := coalesce(p_cond->'todos', p_cond->'algum');
    if jsonb_typeof(v_itens) <> 'array' then
      return false;
    end if;
  else
    return false;
  end if;
  for i in select * from jsonb_array_elements(v_itens) loop
    if jsonb_typeof(i) = 'array' or (jsonb_typeof(i) = 'object' and (i ? 'todos' or i ? 'algum')) then
      if not public.tarefas_condicao_valida(i, p_nivel + 1) then
        return false;
      end if;
    elsif jsonb_typeof(i) <> 'object'
          or length(btrim(coalesce(i->>'campo', ''))) = 0
          or coalesce(i->>'op', '') not in ('eq', 'neq', 'in', 'existe', 'gt', 'gte', 'lt', 'lte', 'contem',
                                            'comeca_com', 'vazio', 'antes_de', 'depois_de', 'entre')
          or (i->>'op' = 'entre' and not (jsonb_typeof(i->'valor') = 'array' and jsonb_array_length(i->'valor') = 2)) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- Data da condição: texto ISO ou {"hoje_mais_horas_uteis": N} (agora + N horas úteis).
create or replace function public.tarefas_condicao_data(p_valor jsonb)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(p_valor) = 'object' and p_valor ? 'hoje_mais_horas_uteis' then
    return public.tarefas_prazo_horas_uteis(now(), (p_valor->>'hoje_mais_horas_uteis')::numeric);
  elsif jsonb_typeof(p_valor) = 'string' then
    return (p_valor #>> '{}')::timestamptz;
  end if;
  return null;
exception when others then
  return null;                                         -- texto que não é data: a folha não vale
end;
$$;

create or replace function public.tarefas_avaliar_folha(c jsonb, p_dados jsonb)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  op text := c->>'op';
  v jsonb := public.tarefas_valor(p_dados, c->>'campo');
  esperado jsonb := c->'valor';
  v_texto text;
  v_data timestamptz;
begin
  if op = 'existe' then
    return v is not null and v <> 'null'::jsonb;
  end if;
  if op = 'vazio' then
    return v is null or v = 'null'::jsonb
        or (jsonb_typeof(v) = 'string' and btrim(v #>> '{}') = '')
        or (jsonb_typeof(v) = 'array' and jsonb_array_length(v) = 0);
  end if;
  if v is null or v = 'null'::jsonb then
    return false;
  end if;
  v_texto := case jsonb_typeof(v) when 'string' then v #>> '{}' else v::text end;
  if op = 'eq' then
    return v = esperado;
  elsif op = 'neq' then
    return v <> esperado;
  elsif op = 'in' then
    return jsonb_typeof(esperado) = 'array' and esperado @> jsonb_build_array(v);
  elsif op in ('gt', 'gte', 'lt', 'lte') then
    if jsonb_typeof(v) <> 'number' or jsonb_typeof(esperado) <> 'number' then
      return false;
    end if;
    return case op when 'gt' then v::numeric > esperado::numeric when 'gte' then v::numeric >= esperado::numeric
                   when 'lt' then v::numeric < esperado::numeric else v::numeric <= esperado::numeric end;
  elsif op = 'contem' then
    if jsonb_typeof(v) = 'array' then
      return v @> jsonb_build_array(esperado);
    end if;
    return jsonb_typeof(esperado) = 'string' and position(lower(esperado #>> '{}') in lower(v_texto)) > 0;
  elsif op = 'comeca_com' then
    return jsonb_typeof(esperado) = 'string' and starts_with(lower(v_texto), lower(esperado #>> '{}'));
  elsif op in ('antes_de', 'depois_de') then
    v_data := public.tarefas_condicao_data(v);
    if v_data is null or public.tarefas_condicao_data(esperado) is null then
      return false;
    end if;
    return case op when 'antes_de' then v_data < public.tarefas_condicao_data(esperado)
                   else v_data > public.tarefas_condicao_data(esperado) end;
  elsif op = 'entre' then
    if jsonb_typeof(esperado) <> 'array' or jsonb_array_length(esperado) <> 2 then
      return false;
    end if;
    if jsonb_typeof(v) = 'number' and jsonb_typeof(esperado->0) = 'number' and jsonb_typeof(esperado->1) = 'number' then
      return v::numeric between (esperado->0)::numeric and (esperado->1)::numeric;
    end if;
    v_data := public.tarefas_condicao_data(v);
    return v_data is not null
       and v_data between public.tarefas_condicao_data(esperado->0) and public.tarefas_condicao_data(esperado->1);
  end if;
  raise exception 'operador de condição desconhecido: %', op using errcode = '22023';
end;
$$;

-- Avalia a árvore. Lista vazia ou "todos" vazio = verdadeiro; "algum" vazio = falso.
create or replace function public.tarefas_avaliar_condicao(p_condicao jsonb, p_dados jsonb)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_todos boolean := true;
  v_itens jsonb := coalesce(p_condicao, '[]'::jsonb);
  i jsonb;
  v_ok boolean;
begin
  if jsonb_typeof(v_itens) = 'object' then
    if v_itens ? 'algum' then
      v_todos := false;
      v_itens := v_itens->'algum';
    elsif v_itens ? 'todos' then
      v_itens := v_itens->'todos';
    else
      v_itens := jsonb_build_array(v_itens);          -- folha sozinha
    end if;
  end if;
  for i in select * from jsonb_array_elements(v_itens) loop
    v_ok := case when jsonb_typeof(i) = 'array' or i ? 'todos' or i ? 'algum'
                 then public.tarefas_avaliar_condicao(i, p_dados)
                 else public.tarefas_avaliar_folha(i, p_dados) end;
    if v_todos and not v_ok then
      return false;
    elsif not v_todos and v_ok then
      return true;
    end if;
  end loop;
  return v_todos;
end;
$$;

-- A condição da regra passa a aceitar a árvore (o check antigo só aceitava lista).
-- not valid: regra antiga não barra a reaplicação; toda regra gravada daqui em diante é conferida.
do $$ begin
  if exists (select 1 from pg_constraint
              where conrelid = 'public.regras_tarefa'::regclass and conname = 'regras_tarefa_condicao_check') then
    alter table public.regras_tarefa drop constraint regras_tarefa_condicao_check;
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.regras_tarefa'::regclass and conname = 'regras_tarefa_condicao_valida') then
    alter table public.regras_tarefa add constraint regras_tarefa_condicao_valida
      check (public.tarefas_condicao_valida(condicao)) not valid;
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.regras_tarefa'::regclass and conname = 'regras_tarefa_condicao_conclusao_valida') then
    alter table public.regras_tarefa add constraint regras_tarefa_condicao_conclusao_valida
      check (public.tarefas_condicao_valida(condicao_conclusao)) not valid;
  end if;
end $$;
revoke all on function public.tarefas_condicao_data(jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_avaliar_folha(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_avaliar_condicao(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.tarefas_avaliar_condicao(jsonb, jsonb) to service_role;

-- Prazo da tarefa que a regra cria (0.23.0), na ordem: data pronta no evento
-- (`prazo_campo`; data sem hora vale até o fim do expediente daquele dia), horas úteis,
-- dias úteis (0 = no mesmo dia útil) e horas corridas. Data ausente no evento cai no
-- prazo da regra: antes a tarefa nascia sem prazo nenhum.
create or replace function public.tarefas_prazo_da_regra(
  p_regra public.regras_tarefa, p_dados jsonb, p_agora timestamptz default now())
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_fuso  constant text := 'America/Sao_Paulo';
  v_texto text;
  v_local timestamp := p_agora at time zone c_fuso;
  v_dia   date;
  v_fer   date[];
begin
  if p_regra.prazo_campo is not null then
    v_texto := nullif(btrim(public.tarefas_valor(p_dados, p_regra.prazo_campo) #>> '{}'), '');
    if v_texto ~ '^\d{4}-\d{2}-\d{2}$' then
      return (v_texto::date + time '18:00') at time zone c_fuso;
    elsif v_texto is not null then
      return v_texto::timestamptz;
    end if;
  end if;
  if p_regra.sla_horas_uteis is not null then
    return public.tarefas_prazo_horas_uteis(p_agora, p_regra.sla_horas_uteis);
  elsif p_regra.prazo_dias_uteis is not null then
    -- Depois das 18:00 o expediente acabou: conta a partir do próximo dia útil.
    v_fer := public.tarefas_feriados_do_espelho();
    v_dia := public.tarefas_proximo_dia_util(
      v_local::date + case when v_local::time >= time '18:00' then 1 else 0 end, v_fer);
    return (public.tarefas_somar_dias_uteis(v_dia, p_regra.prazo_dias_uteis, v_fer) + time '18:00') at time zone c_fuso;
  elsif p_regra.prazo_horas_corridas is not null then
    return p_agora + p_regra.prazo_horas_corridas * interval '1 hour';
  end if;
  return null;
end;
$$;
revoke all on function public.tarefas_prazo_da_regra(public.regras_tarefa, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.tarefas_prazo_da_regra(public.regras_tarefa, jsonb, timestamptz) to service_role;

-- Os dados de cada tarefa que a regra cria: os do evento ou, com `para_cada`, um por
-- elemento da lista, com o elemento em `item` (e a posição, de 1 em diante).
create or replace function public.tarefas_dados_por_item(p_para_cada text, p_dados jsonb)
returns setof jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_lista jsonb;
begin
  if p_para_cada is null then
    return next p_dados;
    return;
  end if;
  v_lista := public.tarefas_valor(p_dados, p_para_cada);
  if jsonb_typeof(v_lista) = 'array' then
    return query select p_dados || jsonb_build_object('item', t.valor, 'item_posicao', t.ord)
                   from jsonb_array_elements(v_lista) with ordinality as t(valor, ord) order by t.ord;
  end if;
end;
$$;

-- Este sistema sabe o que fazer com o tipo? (0.23.0) Espelhos que o kit mantém, regra
-- ATIVA que abre ou fecha tarefa, ou robô ativo. Falso = o evento fica guardado com o
-- motivo `sem_tratador`, à espera da regra, em vez de sumir como se tivesse sido tratado.
create or replace function public.tarefas_trata_tipo(p_tipo text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return p_tipo in ('kit.rota.teste', 'tarefa.solicitada', 'singu.carteira.transferida',
                    'acesso.provisionar', 'acesso.revogar',
                    'calendario.feriado.criado', 'calendario.feriado.alterado', 'calendario.feriado.removido',
                    'colaborador.criado', 'colaborador.atualizado', 'colaborador.cargo.alterado', 'colaborador.desligado',
                    'ferias.solicitada', 'ferias.aprovada', 'ferias.iniciada', 'ferias.concluida', 'ferias.cancelada', 'ferias.alterada')
      or exists (select 1 from public.regras_tarefa r where r.ativa and (r.evento = p_tipo or r.evento_conclusao = p_tipo))
      or exists (select 1 from public.tarefa_robos b where b.ativo and b.gatilho = 'evento' and b.evento = p_tipo);
end;
$$;
revoke all on function public.tarefas_trata_tipo(text) from public, anon, authenticated;
grant execute on function public.tarefas_trata_tipo(text) to service_role;

-- Recebe um evento da malha e cria/conclui tarefas pelas regras ativas.
-- Chamada só pela edge `tarefas-inbox` (service_role), depois de conferir a assinatura.
create or replace function public.tarefas_processar_evento(
  p_evento_id uuid,
  p_tipo text,
  p_origem text,
  p_dados jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.regras_tarefa%rowtype;
  v_chave text;
  v_id uuid;
  v_resp uuid;
  v_prazo timestamptz;
  v_criadas uuid[] := '{}';
  v_concluidas uuid[] := '{}';
  v_retidas jsonb := '[]'::jsonb;
  v_avisos jsonb := '[]'::jsonb;
  v_item jsonb;                                        -- dados desta tarefa (com `item`, na regra para_cada)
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
    -- 0.23.0: o que ninguém tratou da primeira vez pode ser processado de novo.
    update public.tarefa_inbox set resultado = null
     where evento_id = p_evento_id and processado_em is null and resultado->>'sem_tratador' = 'true';
    if not found then
      return jsonb_build_object('repetido', true, 'criadas', '[]'::jsonb, 'concluidas', '[]'::jsonb);
    end if;
  end if;

  -- 0.23.0: tipo que nada aqui usa fica guardado COM motivo e sem processado_em
  -- (tarefa_inbox_sem_tratador). Antes saía carimbado como processado, sem criar nada.
  if not public.tarefas_trata_tipo(p_tipo) then
    v_resultado := jsonb_build_object('repetido', false, 'criadas', '[]'::jsonb, 'concluidas', '[]'::jsonb,
                                      'sem_tratador', true);
    update public.tarefa_inbox set resultado = v_resultado where evento_id = p_evento_id;
    return v_resultado;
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
  if p_tipo in ('colaborador.criado', 'colaborador.atualizado', 'colaborador.cargo.alterado', 'colaborador.desligado') then
    v_aplicado := public.tarefas_aplicar_colaborador(p_tipo, p_dados);
  elsif p_tipo like 'ferias.%' then
    v_aplicado := public.tarefas_aplicar_ferias(p_tipo, p_dados);
  elsif p_tipo in ('acesso.provisionar', 'acesso.revogar') then
    v_aplicado := public.tarefas_aplicar_acesso(p_tipo, p_evento_id, p_dados);
  elsif p_tipo = 'singu.carteira.transferida' then
    v_aplicado := public.tarefas_aplicar_carteira(p_evento_id, p_dados);
  end if;
  if p_tipo like 'colaborador.%' or p_tipo like 'acesso.%' or p_tipo like 'ferias.%' then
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
    -- 0.23.0: uma tarefa por elemento da lista (para_cada). Lista que não veio não pode
    -- passar calada: ex.: pedido.formalizado v1, que não traz itens.
    if r.para_cada is not null and coalesce(jsonb_typeof(public.tarefas_valor(p_dados, r.para_cada)), '') <> 'array' then
      v_avisos := v_avisos || jsonb_build_object('regra_id', r.id, 'motivo', 'lista_ausente', 'campo', r.para_cada);
    end if;
    for v_item in select d from public.tarefas_dados_por_item(r.para_cada, p_dados) as d loop
      continue when not public.tarefas_avaliar_condicao(r.condicao, v_item);
      v_chave := r.id::text || ':' || coalesce(nullif(public.tarefas_preencher_modelo(r.chave_negocio, v_item), ''), p_evento_id::text);
      -- Mesmo fato já virou tarefa: nem resolve o responsável (o rodízio não anda à toa).
      continue when exists (select 1 from public.tarefas t where t.chave_idempotencia = v_chave);
      -- A-08..A-10: fixo, campo, papel, chefe imediato, rodízio, carteira ou fila
      -- (e a distribuição do quadro, quando a regra manda para a fila).
      v_quem := public.tarefas_resolver_responsavel(r.responsavel, v_item, r.time_id, r.quadro_id);
      v_resp := nullif(v_quem->>'colaborador_id', '')::uuid;
      -- Prazo: data pronta no evento vence; senão, o prazo da regra (RB-005 · DD-89, §0.1).
      v_prazo := public.tarefas_prazo_da_regra(r, v_item);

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
            public.tarefas_preencher_modelo(r.titulo_modelo, v_item),
            public.tarefas_preencher_modelo(r.descricao_modelo, v_item),
            v_resp, v_quem->>'origem', r.time_id, r.quadro_id, v_coluna, v_retida,
            coalesce((select c.status from public.tarefa_colunas c where c.id = r.coluna_id), 'todo'),
            r.prioridade, v_prazo, r.sla_horas_uteis, p_tipo, p_evento_id,
            v_item->>'ref_tipo',
            nullif(v_item->>'ref_id', '')::uuid, nullif(v_item->>'pedido_id', '')::uuid,
            nullif(v_item->>'item_id', '')::uuid, nullif(v_item->>'os_id', '')::uuid,
            nullif(v_item->>'compra_id', '')::uuid,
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
  end loop;

  -- Concluir (trava 3: tarefa já concluída ignora o evento repetido do mesmo fato).
  perform set_config('promo_tarefas.via_evento', 'sim', true);
  for r in select * from public.regras_tarefa where ativa and evento_conclusao = p_tipo loop
    continue when not public.tarefas_avaliar_condicao(r.condicao_conclusao, p_dados);   -- 0.23.0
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
  if jsonb_array_length(v_avisos) > 0 then
    v_resultado := v_resultado || jsonb_build_object('avisos', v_avisos);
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
$$;
-- 0.23.0: o que chegou pelo tarefas-inbox e nada aqui trata, por tipo e origem.
create or replace view public.tarefa_inbox_sem_tratador with (security_invoker = true) as
select i.tipo, i.origem, count(*)::bigint as quantidade,
       min(i.recebido_em) as mais_antigo, max(i.recebido_em) as mais_recente
  from public.tarefa_inbox i
 where i.processado_em is null and i.resultado->>'sem_tratador' = 'true'
 group by i.tipo, i.origem;
revoke all on public.tarefa_inbox_sem_tratador from public, anon, authenticated;
grant select on public.tarefa_inbox_sem_tratador to service_role;
revoke all on function public.tarefas_processar_evento(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.tarefas_processar_evento(uuid, text, text, jsonb) to service_role;

-- Atualização vinda de fora (edge `tarefas-api`, ex.: "Minhas tarefas" do Zapp, §2.4):
-- confere a versão (quem tem a versão velha perde: 409) e os campos travados.
create or replace function public.tarefas_api_atualizar(
  p_tarefa_id uuid,
  p_versao bigint,
  p_patch jsonb,
  p_autor_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tarefas%rowtype;
  -- coluna_id (A-05): mover de coluna pela API passa pelas MESMAS travas da tela
  -- (coluna_cheia, limite_por_pessoa, coluna_incoerente); sem `status` no patch,
  -- o status é o da coluna de destino.
  -- motivo_cancelamento (A-04) e resultado (A-06) passam pelas travas do gatilho de fechamento.
  v_permitidos constant text[] := array['status','motivo_espera','prioridade','prazo','lembrar_em','descricao','titulo','posicao','coluna_id',
                                        'motivo_cancelamento','resultado'];
  k text;
  v_coluna uuid;
  v_status text;
begin
  select * into t from public.tarefas where id = p_tarefa_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'nao_encontrada');
  end if;
  if t.versao <> p_versao then
    return jsonb_build_object('ok', false, 'erro', 'versao_desatualizada', 'versao', t.versao);
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if not (k = any (v_permitidos)) then
      return jsonb_build_object('ok', false, 'erro', 'campo_nao_permitido', 'campo', k);
    end if;
    if k = any (t.campos_travados) then
      return jsonb_build_object('ok', false, 'erro', 'campo_travado', 'campo', k);
    end if;
  end loop;

  v_coluna := case when p_patch ? 'coluna_id' then nullif(p_patch->>'coluna_id', '')::uuid else t.coluna_id end;
  v_status := coalesce(p_patch->>'status',
                       case when p_patch ? 'coluna_id' and v_coluna is not null
                            then (select c.status from public.tarefa_colunas c where c.id = v_coluna) end,
                       t.status);
  update public.tarefas set
    status        = v_status,
    coluna_id     = v_coluna,
    motivo_espera = case when p_patch ? 'motivo_espera' then p_patch->>'motivo_espera' else motivo_espera end,
    prioridade    = coalesce(p_patch->>'prioridade', prioridade),
    prazo         = case when p_patch ? 'prazo' then (p_patch->>'prazo')::timestamptz else prazo end,
    lembrar_em    = case when p_patch ? 'lembrar_em' then (p_patch->>'lembrar_em')::timestamptz else lembrar_em end,
    descricao     = case when p_patch ? 'descricao' then p_patch->>'descricao' else descricao end,
    titulo        = coalesce(p_patch->>'titulo', titulo),
    posicao       = coalesce((p_patch->>'posicao')::int, posicao),
    motivo_cancelamento = case when p_patch ? 'motivo_cancelamento' then p_patch->>'motivo_cancelamento' else motivo_cancelamento end,
    resultado     = case when p_patch ? 'resultado' then p_patch->>'resultado' else resultado end
  where id = p_tarefa_id
  returning * into t;

  update public.tarefa_eventos set autor_id = p_autor_id
   where tarefa_id = p_tarefa_id and versao = t.versao and autor_id is null;
  return jsonb_build_object('ok', true, 'versao', t.versao);
end;
$$;
revoke all on function public.tarefas_api_atualizar(uuid, bigint, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.tarefas_api_atualizar(uuid, bigint, jsonb, uuid) to service_role;

-- Leitura para outro sistema (edge `tarefas-api`): tarefas do colaborador
-- (abertas + fechadas nos últimos 30 dias) e o histórico depois de `p_desde_seq`.
create or replace function public.tarefas_api_listar(p_responsavel_id uuid, p_desde_seq bigint default 0)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'tarefas', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.prazo nulls last, t.created_at)
        from public.tarefas t
       where t.responsavel_id = p_responsavel_id
         and (t.status not in ('done', 'cancelled') or t.updated_at > now() - interval '30 days')
    ), '[]'::jsonb),
    'eventos', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.seq)
        from (select ev.* from public.tarefa_eventos ev
                join public.tarefas t on t.id = ev.tarefa_id
               where t.responsavel_id = p_responsavel_id and ev.seq > coalesce(p_desde_seq, 0)
               order by ev.seq limit 500) e
    ), '[]'::jsonb),
    'ultimo_seq', (select coalesce(max(ev.seq), 0) from public.tarefa_eventos ev)
  )
$$;
revoke all on function public.tarefas_api_listar(uuid, bigint) from public, anon, authenticated;
grant execute on function public.tarefas_api_listar(uuid, bigint) to service_role;

-- -----------------------------------------------------------------------------
-- 7. GRANT + RLS + policy (nada de DELETE para o app; anon não vê nada)
-- -----------------------------------------------------------------------------
alter table public.tarefa_quadros     enable row level security;
alter table public.tarefa_colunas     enable row level security;
alter table public.regras_tarefa      enable row level security;
alter table public.tarefas            enable row level security;
alter table public.tarefa_checklist   enable row level security;
alter table public.tarefa_comentarios enable row level security;
alter table public.tarefa_anexos      enable row level security;
alter table public.tarefa_eventos     enable row level security;
alter table public.tarefa_inbox       enable row level security;
alter table public.tarefa_motivos_cancelamento enable row level security;

revoke all on public.tarefa_quadros, public.tarefa_colunas, public.regras_tarefa, public.tarefas,
              public.tarefa_checklist, public.tarefa_comentarios, public.tarefa_anexos,
              public.tarefa_eventos, public.tarefa_inbox
  from anon, authenticated;
grant all on public.tarefa_quadros, public.tarefa_colunas, public.regras_tarefa, public.tarefas,
             public.tarefa_checklist, public.tarefa_comentarios, public.tarefa_anexos,
             public.tarefa_eventos, public.tarefa_inbox
  to service_role;
revoke all on public.tarefa_motivos_cancelamento from anon, authenticated;
grant all on public.tarefa_motivos_cancelamento to service_role;

-- Quem vê o quadro (A-03): 'time' e 'rotina' para quem é do time_id; 'cargo'
-- para quem tem o cargo_id; 'departamento' para quem é do departamento_id. Conta
-- inativa ou vencida não vê nenhum. As colunas seguem o quadro. A visão de outro
-- departamento (diretoria) nasce com o promo-acessos, como em tarefas_pode.
create or replace function public.tarefas_pode_ver_quadro(p_quadro_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case q.tipo
             when 'cargo'        then u.cargo_id is not null and u.cargo_id = q.cargo_id
             when 'departamento' then u.departamento_id is not null and u.departamento_id = q.departamento_id
             else u.departamento_id is not null and u.departamento_id = q.time_id
           end
      from public.tarefa_quadros q
      join public.acesso_usuario u on u.colaborador_id = public.tarefas_meu_colaborador_id()
     where q.id = p_quadro_id), false)
$$;
revoke all on function public.tarefas_pode_ver_quadro(uuid) from public, anon;
grant execute on function public.tarefas_pode_ver_quadro(uuid) to authenticated, service_role;

-- Configuração (quadros, colunas, regras): quadro e coluna, quem vê o quadro (acima);
-- regra, qualquer colaborador ativo. Mudar é do coordenador do time pela ação
-- "Robôs/Configurar" do promo-acessos (por enquanto, TI via service_role).
grant select on public.tarefa_quadros, public.tarefa_colunas, public.regras_tarefa to authenticated;
drop policy if exists tarefa_quadros_ler on public.tarefa_quadros;
create policy tarefa_quadros_ler on public.tarefa_quadros
  for select to authenticated using (public.tarefas_pode_ver_quadro(id));
drop policy if exists tarefa_colunas_ler on public.tarefa_colunas;
create policy tarefa_colunas_ler on public.tarefa_colunas
  for select to authenticated using (public.tarefas_pode_ver_quadro(quadro_id));
-- Motivos (A-04): a lista padrão para qualquer colaborador ativo; a do quadro, para
-- quem vê o quadro. Mudar a lista é configuração (TI via service_role, depois o
-- coordenador pelo promo-acessos).
grant select on public.tarefa_motivos_cancelamento to authenticated;
drop policy if exists tarefa_motivos_cancelamento_ler on public.tarefa_motivos_cancelamento;
create policy tarefa_motivos_cancelamento_ler on public.tarefa_motivos_cancelamento
  for select to authenticated
  using (case when quadro_id is null then public.tarefas_meu_colaborador_id() is not null
              else public.tarefas_pode_ver_quadro(quadro_id) end);
drop policy if exists regras_tarefa_ler on public.regras_tarefa;
create policy regras_tarefa_ler on public.regras_tarefa
  for select to authenticated using (public.tarefas_meu_colaborador_id() is not null);

-- -----------------------------------------------------------------------------
-- Configurar regra pela tela (RG-01)
--
-- Até aqui `regras_tarefa` só tinha SELECT: a escrita era "TI via service_role"
-- (comentário acima), e sem nenhuma linha o motor fica inerte — a edge
-- `tarefas-inbox` grava o evento em `tarefa_inbox` e `tarefas_processar_evento`
-- não acha regra para casar, então nenhuma tarefa nasce.
--
-- O desenho já diz de quem é a ação: "do coordenador do time pela ação
-- Robôs/Configurar do promo-acessos". Como `acesso_pode(...)` ainda não existe,
-- o gancho abaixo deriva coordenador do dado que já existe (`acesso_usuario.chefe_id`)
-- e aceita, além dele, os papéis que o dono listar em `tarefa_config` — padrão
-- `[]`, fail-closed, para ligar papel novo sem DDL. Quando `acesso_pode` existir,
-- o corpo vira `select public.acesso_pode('tarefa_regra', 'configurar', p_time_id)`.
--
-- A escrita entra por RPC `security definer`, não por GRANT em `authenticated`:
-- assim a tabela continua fechada e a validação roda num lugar só.
create or replace function public.tarefas_pode_configurar(p_time_id text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
  v_papeis text[];
begin
  if v_eu is null or p_time_id is null then
    return false;                                   -- sem login, inativo, vencido ou sem time
  end if;
  -- Coordenador do time: chefia ao menos uma pessoa lotada nesse departamento.
  if exists (
       select 1
         from public.acesso_usuario u
        where u.chefe_id = v_eu
          and u.departamento_id = p_time_id) then
    return true;
  end if;
  -- Papel administrativo, se o dono tiver ligado algum.
  select array(select jsonb_array_elements_text(
           public.tarefas_config('papeis_configuram_regra', '[]'::jsonb)))
    into v_papeis;
  if array_length(v_papeis, 1) is null then
    return false;
  end if;
  return exists (
    select 1
      from public.acesso_papeis p
     where p.colaborador_id = v_eu
       and p.ativo
       and (p.valido_ate is null or p.valido_ate > now())
       and p.papel = any (v_papeis));
end;
$$;

revoke all on function public.tarefas_pode_configurar(text) from public;
grant execute on function public.tarefas_pode_configurar(text) to authenticated, service_role;

-- Grava (cria ou altera) uma regra. Devolve {ok, id} ou {ok:false, error}, o
-- mesmo contrato das outras RPCs de tela. Valida com as MESMAS funções que os
-- checks da tabela usam (`tarefas_condicao_valida`, `tarefas_responsavel_valido`),
-- para a tela nunca gravar algo que o check da tabela recusaria depois.
create or replace function public.tarefas_regra_salvar(p_regra jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
  -- 0.23.0. A tela antiga não manda estes quatro: ausente = fica como está.
  v_dias integer := nullif(p_regra->>'prazo_dias_uteis', '')::integer;
  v_corridas numeric := nullif(p_regra->>'prazo_horas_corridas', '')::numeric;
  v_para_cada text := nullif(btrim(coalesce(p_regra->>'para_cada', '')), '');
  v_cond_concl jsonb := coalesce(p_regra->'condicao_conclusao', '[]'::jsonb);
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
  if v_sla <= 0 or v_dias < 0 or v_corridas <= 0 then
    return jsonb_build_object('ok', false, 'error', 'sla_invalido');
  end if;
  if not public.tarefas_condicao_valida(v_cond_concl) then
    return jsonb_build_object('ok', false, 'error', 'condicao_invalida');
  end if;
  -- Os dois checks de coerência da tabela, antecipados com nome de erro legível.
  if v_concl = 'por_evento' and v_evento_concl is null then
    return jsonb_build_object('ok', false, 'error', 'evento_conclusao_obrigatorio');
  end if;
  if v_chave is null and (v_evento_concl is not null or v_para_cada is not null
       or (not p_regra ? 'para_cada' and exists (select 1 from public.regras_tarefa r where r.id = v_id and r.para_cada is not null))) then
    return jsonb_build_object('ok', false, 'error', 'chave_negocio_obrigatoria');
  end if;

  if v_id is null then
    insert into public.regras_tarefa (
      sistema, nome, evento, condicao, tipo, titulo_modelo, descricao_modelo, time_id,
      quadro_id, coluna_id, responsavel, sla_horas_uteis, prazo_campo, checklist_modelo,
      chave_negocio, conclusao, evento_conclusao, prioridade, campos_travados, ativa, chave_regra,
      prazo_dias_uteis, prazo_horas_corridas, para_cada, condicao_conclusao)
    values (
      btrim(p_regra->>'sistema'), btrim(p_regra->>'nome'), btrim(p_regra->>'evento'),
      v_cond, btrim(p_regra->>'tipo'), btrim(p_regra->>'titulo_modelo'),
      nullif(btrim(coalesce(p_regra->>'descricao_modelo', '')), ''), v_time,
      nullif(p_regra->>'quadro_id', '')::uuid, nullif(p_regra->>'coluna_id', '')::uuid,
      v_resp, v_sla, nullif(btrim(coalesce(p_regra->>'prazo_campo', '')), ''), v_check,
      v_chave, v_concl, v_evento_concl,
      coalesce(nullif(p_regra->>'prioridade', ''), 'medium'),
      coalesce((select array(select jsonb_array_elements_text(p_regra->'campos_travados'))), '{}'),
      coalesce((p_regra->>'ativa')::boolean, true),
      nullif(btrim(coalesce(p_regra->>'chave_regra', '')), ''),
      v_dias, v_corridas, v_para_cada, v_cond_concl)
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
      prazo_dias_uteis = case when p_regra ? 'prazo_dias_uteis' then v_dias else prazo_dias_uteis end,
      prazo_horas_corridas = case when p_regra ? 'prazo_horas_corridas' then v_corridas else prazo_horas_corridas end,
      para_cada = case when p_regra ? 'para_cada' then v_para_cada else para_cada end,
      condicao_conclusao = case when p_regra ? 'condicao_conclusao' then v_cond_concl else condicao_conclusao end,
      atualizado_em = now()
    where id = v_id;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

revoke all on function public.tarefas_regra_salvar(jsonb) from public;
grant execute on function public.tarefas_regra_salvar(jsonb) to authenticated, service_role;

-- Desligar é o caminho normal (`ativa=false`): a regra fica no histórico e as
-- tarefas que ela gerou continuam apontando para ela (`tarefas.regra_id`).
-- Apagar de verdade só quando a regra nunca gerou tarefa — senão o FK barraria
-- e o histórico perderia a origem.
create or replace function public.tarefas_regra_remover(p_id uuid, p_apagar boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_time text;
  v_usos integer;
begin
  select r.time_id into v_time from public.regras_tarefa r where r.id = p_id;
  if v_time is null then
    return jsonb_build_object('ok', false, 'error', 'regra_nao_encontrada');
  end if;
  if not public.tarefas_pode_configurar(v_time) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  if not p_apagar then
    update public.regras_tarefa set ativa = false, atualizado_em = now() where id = p_id;
    return jsonb_build_object('ok', true, 'desligada', true);
  end if;
  select count(*) into v_usos from public.tarefas t where t.regra_id = p_id;
  if v_usos > 0 then
    return jsonb_build_object('ok', false, 'error', 'regra_com_tarefas', 'tarefas', v_usos);
  end if;
  delete from public.regras_tarefa where id = p_id;
  return jsonb_build_object('ok', true, 'apagada', true);
end;
$$;

revoke all on function public.tarefas_regra_remover(uuid, boolean) from public;
grant execute on function public.tarefas_regra_remover(uuid, boolean) to authenticated, service_role;

-- Tarefas: o app grava só as colunas de trabalho; origem, regra, conclusão,
-- travas e versão são da regra/gatilho. A chave idempotente da tela (duplo envio
-- do "+") entra só no espaço `tela:<criado_por_id>:` (policy abaixo): a chave de
-- regra é `<regra_id>:<chave de negócio>` e a tela não consegue ocupá-la.
grant select on public.tarefas to authenticated;
grant insert (sistema, tipo, titulo, descricao, responsavel_id, time_id, criado_por_id, quadro_id, coluna_id,
              posicao, status, motivo_espera, prioridade, etiquetas, prazo, lembrar_em, inicio_previsto,
              fim_previsto, recurso_id, ref_tipo, ref_id, pedido_id, item_id, os_id, compra_id,
              estimativa_minutos, chave_idempotencia)
  on public.tarefas to authenticated;
drop policy if exists tarefas_ler on public.tarefas;
create policy tarefas_ler on public.tarefas
  for select to authenticated
  using (public.tarefas_pode('ler', responsavel_id, criado_por_id, time_id));
drop policy if exists tarefas_criar on public.tarefas;
create policy tarefas_criar on public.tarefas
  for insert to authenticated
  with check (
    criado_por_id = public.tarefas_meu_colaborador_id()
    and regra_id is null and conclusao = 'manual'
    and (chave_idempotencia is null
         or starts_with(chave_idempotencia, 'tela:' || criado_por_id::text || ':'))
  );
drop policy if exists tarefas_editar on public.tarefas;
create policy tarefas_editar on public.tarefas
  for update to authenticated
  using (public.tarefas_pode('editar', responsavel_id, criado_por_id, time_id))
  with check (public.tarefas_pode('editar', responsavel_id, criado_por_id, time_id));

grant update (titulo, descricao, responsavel_id, quadro_id, coluna_id, posicao, status, motivo_espera,
              prioridade, etiquetas, prazo, lembrar_em, avisado_em, inicio_previsto, fim_previsto,
              recurso_id, motivo_cancelamento, resultado, estimativa_minutos)
  on public.tarefas to authenticated;

-- Checklist, comentários e anexos seguem a tarefa.
create or replace function public.tarefas_pode_na_tarefa(p_acao text, p_tarefa_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select public.tarefas_pode(p_acao, t.responsavel_id, t.criado_por_id, t.time_id)
      from public.tarefas t where t.id = p_tarefa_id), false)
$$;
revoke all on function public.tarefas_pode_na_tarefa(text, uuid) from public, anon;
grant execute on function public.tarefas_pode_na_tarefa(text, uuid) to authenticated, service_role;

grant select, insert on public.tarefa_checklist to authenticated;
grant update (feito, feito_por_id, feito_em, item, posicao) on public.tarefa_checklist to authenticated;
drop policy if exists tarefa_checklist_ler on public.tarefa_checklist;
create policy tarefa_checklist_ler on public.tarefa_checklist
  for select to authenticated using (public.tarefas_pode_na_tarefa('ler', tarefa_id));
drop policy if exists tarefa_checklist_criar on public.tarefa_checklist;
create policy tarefa_checklist_criar on public.tarefa_checklist
  for insert to authenticated with check (public.tarefas_pode_na_tarefa('editar', tarefa_id));
drop policy if exists tarefa_checklist_editar on public.tarefa_checklist;
create policy tarefa_checklist_editar on public.tarefa_checklist
  for update to authenticated
  using (public.tarefas_pode_na_tarefa('editar', tarefa_id))
  with check (public.tarefas_pode_na_tarefa('editar', tarefa_id)
              and (feito_por_id is null or feito_por_id = public.tarefas_meu_colaborador_id()));

grant select, insert on public.tarefa_comentarios to authenticated;
drop policy if exists tarefa_comentarios_ler on public.tarefa_comentarios;
create policy tarefa_comentarios_ler on public.tarefa_comentarios
  for select to authenticated using (public.tarefas_pode_na_tarefa('ler', tarefa_id));
drop policy if exists tarefa_comentarios_criar on public.tarefa_comentarios;
create policy tarefa_comentarios_criar on public.tarefa_comentarios
  for insert to authenticated
  with check (autor_tipo = 'pessoa' and robo_id is null
              and autor_id = public.tarefas_meu_colaborador_id() and public.tarefas_pode_na_tarefa('comentar', tarefa_id));

grant select, insert on public.tarefa_anexos to authenticated;
drop policy if exists tarefa_anexos_ler on public.tarefa_anexos;
create policy tarefa_anexos_ler on public.tarefa_anexos
  for select to authenticated using (public.tarefas_pode_na_tarefa('ler', tarefa_id));
drop policy if exists tarefa_anexos_criar on public.tarefa_anexos;
create policy tarefa_anexos_criar on public.tarefa_anexos
  for insert to authenticated
  with check (enviado_por_id = public.tarefas_meu_colaborador_id() and public.tarefas_pode_na_tarefa('editar', tarefa_id));

-- Cronômetro (A-06): iniciar, pausar e lançar minutos à mão. Tempo gasto só muda
-- por aqui (o app não tem GRANT na coluna); cada passo entra no histórico pelo
-- gatilho (dados.cronometro / tempo_gasto_minutos). Não mexe em pontos.
create or replace function public.tarefas_cronometro(p_tarefa_id uuid, p_acao text, p_minutos int default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tarefas%rowtype;
begin
  if public.tarefas_meu_colaborador_id() is null or not public.tarefas_pode_na_tarefa('editar', p_tarefa_id) then
    raise exception 'sem permissão na tarefa %', p_tarefa_id using errcode = '42501', hint = 'sem_permissao';
  end if;
  select * into t from public.tarefas where id = p_tarefa_id for update;
  if p_acao = 'iniciar' then
    if t.status in ('done', 'cancelled') then
      raise exception 'tarefa % está fechada', p_tarefa_id using errcode = 'P0001', hint = 'tarefa_fechada';
    end if;
    update public.tarefas set cronometro_iniciado_em = coalesce(cronometro_iniciado_em, now())
     where id = p_tarefa_id and cronometro_iniciado_em is null;
  elsif p_acao = 'pausar' then
    update public.tarefas
       set tempo_gasto_minutos = tempo_gasto_minutos
             + greatest(0, round(extract(epoch from (now() - cronometro_iniciado_em)) / 60))::int,
           cronometro_iniciado_em = null
     where id = p_tarefa_id and cronometro_iniciado_em is not null;
  elsif p_acao = 'lancar' then
    if p_minutos is null or p_minutos not between 1 and 1440 then
      raise exception 'minutos fora de 1..1440' using errcode = 'P0001', hint = 'minutos_invalidos';
    end if;
    update public.tarefas set tempo_gasto_minutos = tempo_gasto_minutos + p_minutos where id = p_tarefa_id;
  else
    raise exception 'ação % desconhecida', p_acao using errcode = 'P0001', hint = 'acao_invalida';
  end if;
  select * into t from public.tarefas where id = p_tarefa_id;
  return jsonb_build_object('tempo_gasto_minutos', t.tempo_gasto_minutos,
                            'cronometro_iniciado_em', t.cronometro_iniciado_em, 'versao', t.versao);
end;
$$;
revoke all on function public.tarefas_cronometro(uuid, text, int) from public, anon;
grant execute on function public.tarefas_cronometro(uuid, text, int) to authenticated, service_role;

-- Anexos no Storage (A-06): bucket privado `tarefas-anexos`, até 25 MB, caminho
-- `<tarefa_id>/<sha256>-<nome>`. Lê quem vê a tarefa; envia quem edita; ninguém
-- troca nem apaga pelo app (sem policy de update/delete). Só onde há Storage.
create or replace function public.tarefas_pode_no_anexo(p_acao text, p_caminho text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_caminho ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$'
              then public.tarefas_pode_na_tarefa(p_acao, split_part(p_caminho, '/', 1)::uuid)
              else false end
$$;
revoke all on function public.tarefas_pode_no_anexo(text, text) from public, anon;
grant execute on function public.tarefas_pode_no_anexo(text, text) to authenticated, service_role;
do $$ begin
  if to_regclass('storage.objects') is not null then
    execute $q$insert into storage.buckets (id, name, public, file_size_limit)
               values ('tarefas-anexos', 'tarefas-anexos', false, 26214400)
               on conflict (id) do update set public = false, file_size_limit = 26214400$q$;
    execute 'drop policy if exists tarefas_anexos_ler on storage.objects';
    execute $q$create policy tarefas_anexos_ler on storage.objects for select to authenticated
               using (bucket_id = 'tarefas-anexos' and public.tarefas_pode_no_anexo('ler', name))$q$;
    execute 'drop policy if exists tarefas_anexos_enviar on storage.objects';
    execute $q$create policy tarefas_anexos_enviar on storage.objects for insert to authenticated
               with check (bucket_id = 'tarefas-anexos' and public.tarefas_pode_no_anexo('editar', name))$q$;
  end if;
end $$;

-- Histórico: só leitura para quem vê a tarefa (escrita pelo gatilho).
grant select on public.tarefa_eventos to authenticated;
drop policy if exists tarefa_eventos_ler on public.tarefa_eventos;
create policy tarefa_eventos_ler on public.tarefa_eventos
  for select to authenticated using (public.tarefas_pode_na_tarefa('ler', tarefa_id));

-- tarefa_inbox: sem policy para authenticated/anon (só service_role, que ignora RLS).

-- ---------------------------------------------------------------------------
-- 8. Robôs por coluna (plano 200, A-19 a A-22)
-- ---------------------------------------------------------------------------
-- Robô = gatilho + condição (árvore do A-21) + lista de ações, configurado por
-- quadro (o Bitrix tinha ~300 robôs de estágio; aqui eles viram linhas, sem código).
--   gatilho        entrar_coluna | sair_coluna (coluna_id), criada, comentario,
--                  campo_mudou (campo), prazo_vencido, evento (evento + regra_id +
--                  chave_negocio: "mover por evento", A-22)
--   acoes          [{"acao":"mover","coluna_id":...}, {"acao":"avisar","modelo_id":...},
--                   {"acao":"atribuir","responsavel":{...}}, {"acao":"comentar","texto":...},
--                   {"acao":"cancelar","motivo":...}, {"acao":"criar_tarefa","titulo":...,
--                   "sistema"?: outro sistema vira o evento tarefa.solicitada}]
-- Disparo na MESMA transação da mudança (fila tarefa_robo_execucoes, chave única):
-- o mesmo fato nunca dispara duas vezes, sair e voltar à coluna é fato novo (versão
-- da tarefa na chave). Cascata: o robô que mexe na tarefa dispara outros até o 3º
-- nível; o 4º é gravado como ignorado (profundidade_maxima), não roda.
-- Execução: tarefas_robos_rodar() (pg_cron a cada minuto, se existir). Cada execução
-- roda num subbloco: falhou, desfaz TODAS as ações dela, grava os passos e o erro e
-- tenta de novo em 30 s, 1, 2 e 4 min; na 5ª falha vira 'morta' e abre "Tratar robô
-- parado" para o coordenador do time (tarefa_config). A tarefa nunca se perde: ela
-- fica onde estava. Robô não se apaga: desliga (ativo = false); toda versão é copiada.

-- Modelos de aviso (A-20, "avisar"): só modelo aprovado sai. Quem aprova é decisão
-- do dono (aprovado_por_id/aprovado_em, gravados pelo servidor).
create table if not exists public.tarefa_modelos_aviso (
  id               uuid primary key default gen_random_uuid(),
  sistema          text not null,
  nome             text not null check (length(btrim(nome)) > 0),
  canal            text not null default 'interno' check (canal in ('interno', 'whatsapp', 'email')),
  texto            text not null check (length(btrim(texto)) between 1 and 2000),
  ativo            boolean not null default true,
  aprovado_por_id  uuid,
  aprovado_em      timestamptz,
  criado_em        timestamptz not null default now()
);

-- Ação válida (o robô inválido é recusado ao gravar, não descoberto ao rodar).
create or replace function public.tarefas_robo_acao_valida(a jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(a) = 'object' and case a->>'acao'
    when 'mover'        then (a->>'coluna_id') ~* '^[0-9a-f-]{36}$'
    when 'avisar'       then (a->>'modelo_id') ~* '^[0-9a-f-]{36}$'
                             and coalesce(a->>'para', 'responsavel') in ('responsavel', 'criador')
    when 'atribuir'     then public.tarefas_responsavel_valido(a->'responsavel')
    when 'comentar'     then length(btrim(coalesce(a->>'texto', ''))) between 1 and 2000
    when 'cancelar'     then length(btrim(coalesce(a->>'motivo', ''))) > 0
    when 'criar_tarefa' then length(btrim(coalesce(a->>'titulo', ''))) > 0
                             and (a->'responsavel' is null or public.tarefas_responsavel_valido(a->'responsavel'))
                             and (a->'prazo_horas_uteis' is null or jsonb_typeof(a->'prazo_horas_uteis') = 'number')
    else false end
$$;

create table if not exists public.tarefa_robos (
  id             uuid primary key default gen_random_uuid(),
  sistema        text not null,
  quadro_id      uuid references public.tarefa_quadros(id),
  nome           text not null check (length(btrim(nome)) > 0),
  gatilho        text not null check (gatilho in ('entrar_coluna', 'sair_coluna', 'criada', 'comentario',
                                                  'campo_mudou', 'prazo_vencido', 'evento')),
  coluna_id      uuid references public.tarefa_colunas(id),
  campo          text,
  evento         text,
  regra_id       uuid references public.regras_tarefa(id),
  chave_negocio  text,
  condicao       jsonb not null default '[]'::jsonb check (public.tarefas_condicao_valida(condicao)),
  acoes          jsonb not null check (jsonb_typeof(acoes) = 'array' and jsonb_array_length(acoes) between 1 and 10),
  ativo          boolean not null default true,
  versao         int not null default 1,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  check (gatilho not in ('entrar_coluna', 'sair_coluna') or coluna_id is not null),
  check (gatilho = 'evento' or quadro_id is not null),
  check (gatilho <> 'campo_mudou' or campo in ('status', 'prioridade', 'responsavel_id', 'prazo', 'etiquetas',
                                                'titulo', 'descricao', 'coluna_id', 'motivo_espera', 'resultado')),
  check (gatilho <> 'evento' or (length(btrim(coalesce(evento, ''))) > 0 and regra_id is not null
                                 and length(btrim(coalesce(chave_negocio, ''))) > 0))
);
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_robos'::regclass and conname = 'tarefa_robos_acoes_validas') then
    alter table public.tarefa_robos add constraint tarefa_robos_acoes_validas
      check (jsonb_typeof(acoes) = 'array'
             and public.tarefas_robo_acao_valida(acoes->0)
             and (jsonb_array_length(acoes) < 2 or public.tarefas_robo_acao_valida(acoes->1))
             and (jsonb_array_length(acoes) < 3 or public.tarefas_robo_acao_valida(acoes->2))
             and (jsonb_array_length(acoes) < 4 or public.tarefas_robo_acao_valida(acoes->3))
             and (jsonb_array_length(acoes) < 5 or public.tarefas_robo_acao_valida(acoes->4))
             and (jsonb_array_length(acoes) < 6 or public.tarefas_robo_acao_valida(acoes->5))
             and (jsonb_array_length(acoes) < 7 or public.tarefas_robo_acao_valida(acoes->6))
             and (jsonb_array_length(acoes) < 8 or public.tarefas_robo_acao_valida(acoes->7))
             and (jsonb_array_length(acoes) < 9 or public.tarefas_robo_acao_valida(acoes->8))
             and (jsonb_array_length(acoes) < 10 or public.tarefas_robo_acao_valida(acoes->9)));
  end if;
end $$;
create index if not exists tarefa_robos_quadro_idx on public.tarefa_robos (quadro_id, gatilho) where ativo;
create index if not exists tarefa_robos_evento_idx on public.tarefa_robos (evento) where ativo and gatilho = 'evento';
-- tarefa_robos_quadro_idx é parcial (where ativo): não serve à conferência da chave estrangeira.
create index if not exists tarefa_robos_quadro_id_idx on public.tarefa_robos (quadro_id);
create index if not exists tarefa_robos_coluna_id_idx on public.tarefa_robos (coluna_id);
create index if not exists tarefa_robos_regra_id_idx on public.tarefa_robos (regra_id);

-- Cada versão do robô fica guardada (quem mudou o quê, e qual versão rodou cada execução).
create table if not exists public.tarefa_robo_versoes (
  robo_id    uuid not null references public.tarefa_robos(id),
  versao     int not null,
  dados      jsonb not null,
  gravado_em timestamptz not null default now(),
  primary key (robo_id, versao)
);

create table if not exists public.tarefa_robo_execucoes (
  id               uuid primary key default gen_random_uuid(),
  robo_id          uuid not null references public.tarefa_robos(id),
  robo_versao      int not null,
  tarefa_id        uuid not null references public.tarefas(id),
  gatilho          text not null,
  chave_unica      text not null unique,
  profundidade     int not null default 1,
  status           text not null default 'pendente'
                   check (status in ('pendente', 'ok', 'erro', 'morta', 'ignorada')),
  tentativas       int not null default 0,
  proxima_em       timestamptz not null default now(),
  ultimo_erro      text,
  dados            jsonb not null default '{}'::jsonb,
  tarefa_alerta_id uuid references public.tarefas(id),
  criado_em        timestamptz not null default now(),
  terminada_em     timestamptz
);
create index if not exists tarefa_robo_execucoes_fila_idx
  on public.tarefa_robo_execucoes (proxima_em) where status in ('pendente', 'erro');
create index if not exists tarefa_robo_execucoes_tarefa_idx on public.tarefa_robo_execucoes (tarefa_id, criado_em);
create index if not exists tarefa_robo_execucoes_robo_id_idx on public.tarefa_robo_execucoes (robo_id);
create index if not exists tarefa_robo_execucoes_tarefa_alerta_id_idx on public.tarefa_robo_execucoes (tarefa_alerta_id);

create table if not exists public.tarefa_robo_passos (
  id           bigint generated always as identity primary key,
  execucao_id  uuid not null references public.tarefa_robo_execucoes(id),
  tentativa    int not null,
  ordem        int not null,
  acao         text,
  status       text not null check (status in ('ok', 'pulado', 'sem_destino', 'erro', 'desfeito')),
  detalhe      jsonb not null default '{}'::jsonb,
  erro         text,
  criado_em    timestamptz not null default now()
);
create index if not exists tarefa_robo_passos_execucao_idx on public.tarefa_robo_passos (execucao_id, tentativa, ordem);

alter table public.tarefa_modelos_aviso enable row level security;
alter table public.tarefa_robos enable row level security;
alter table public.tarefa_robo_versoes enable row level security;
alter table public.tarefa_robo_execucoes enable row level security;
alter table public.tarefa_robo_passos enable row level security;
revoke all on public.tarefa_modelos_aviso, public.tarefa_robos, public.tarefa_robo_versoes,
              public.tarefa_robo_execucoes, public.tarefa_robo_passos from anon, authenticated;
grant all on public.tarefa_modelos_aviso, public.tarefa_robos, public.tarefa_robo_versoes,
             public.tarefa_robo_execucoes, public.tarefa_robo_passos to service_role;
-- O app LÊ os robôs, execuções e passos dos quadros que vê (tela "robôs" e o histórico do
-- cartão); quem grava é o servidor (configuração do coordenador passa por função/edge).
grant select on public.tarefa_modelos_aviso, public.tarefa_robos, public.tarefa_robo_versoes,
                public.tarefa_robo_execucoes, public.tarefa_robo_passos to authenticated;
drop policy if exists tarefa_modelos_aviso_ler on public.tarefa_modelos_aviso;
create policy tarefa_modelos_aviso_ler on public.tarefa_modelos_aviso
  for select to authenticated using (public.tarefas_meu_colaborador_id() is not null);
drop policy if exists tarefa_robos_ler on public.tarefa_robos;
create policy tarefa_robos_ler on public.tarefa_robos
  for select to authenticated using (quadro_id is not null and public.tarefas_pode_ver_quadro(quadro_id));
drop policy if exists tarefa_robo_versoes_ler on public.tarefa_robo_versoes;
create policy tarefa_robo_versoes_ler on public.tarefa_robo_versoes
  for select to authenticated using (exists (select 1 from public.tarefa_robos r where r.id = robo_id));
drop policy if exists tarefa_robo_execucoes_ler on public.tarefa_robo_execucoes;
create policy tarefa_robo_execucoes_ler on public.tarefa_robo_execucoes
  for select to authenticated using (exists (select 1 from public.tarefa_robos r where r.id = robo_id));
drop policy if exists tarefa_robo_passos_ler on public.tarefa_robo_passos;
create policy tarefa_robo_passos_ler on public.tarefa_robo_passos
  for select to authenticated using (exists (select 1 from public.tarefa_robo_execucoes e where e.id = execucao_id));

-- RG-02 — configurar robô pela tela. A tabela só tem policy de SELECT (o comentário
-- acima diz "quem grava é o servidor: configuração do coordenador passa por
-- função/edge"), então a escrita vem por estas funções, com a mesma permissão das
-- regras (`tarefas_pode_configurar`, seção 7). Robô NÃO se apaga — o desenho do
-- motor (comentário da seção 8) manda desligar, para o histórico de versões e de
-- execuções continuar fazendo sentido; por isso aqui só há ligar/desligar.
create or replace function public.tarefas_robo_salvar(p_robo jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
$$;
revoke all on function public.tarefas_robo_salvar(jsonb) from public;
grant execute on function public.tarefas_robo_salvar(jsonb) to authenticated, service_role;

-- Ligar/desligar. Não há apagar de propósito: ver o comentário acima.
create or replace function public.tarefas_robo_ligar(p_id uuid, p_ativo boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_time text;
begin
  select q.time_id into v_time
    from public.tarefa_robos r join public.tarefa_quadros q on q.id = r.quadro_id
   where r.id = p_id;
  if v_time is null then
    return jsonb_build_object('ok', false, 'error', 'robo_nao_encontrado');
  end if;
  if not public.tarefas_pode_configurar(v_time) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  update public.tarefa_robos set ativo = p_ativo where id = p_id;
  return jsonb_build_object('ok', true, 'ativo', p_ativo);
end;
$$;
revoke all on function public.tarefas_robo_ligar(uuid, boolean) from public;
grant execute on function public.tarefas_robo_ligar(uuid, boolean) to authenticated, service_role;

-- Modelos de aviso pela tela (RG-04). `tarefa_modelos_aviso` só tem GRANT de
-- `select`: sem estas funções, o único jeito de cadastrar um modelo era
-- `service_role`, e por isso a tabela está vazia e a ação "avisar" do robô é
-- inalcançável — o formulário do robô desabilita "+ avisar" quando não há
-- modelo aprovado, que é sempre.
--
-- São DUAS permissões diferentes de propósito:
--  - ESCREVER o modelo é de quem configura robô (coordenador de algum time);
--  - APROVAR é do dono, porque o texto aprovado sai da empresa por WhatsApp ou
--    e-mail. O comentário da tabela já dizia isso ("quem aprova é decisão do
--    dono"); aqui o critério é `tarefa_config('papeis_aprovam_aviso')`,
--    fail-closed como `papeis_configuram_regra`: enquanto o dono não listar um
--    papel, ninguém aprova pela tela e o cadastro fica "aguardando aprovação".

-- Configura robô/regra em ALGUM time: o modelo de aviso é por sistema, não por
-- time, então não há `p_time_id` para perguntar.
create or replace function public.tarefas_pode_configurar_algum()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
  v_papeis text[];
begin
  if v_eu is null then
    return false;
  end if;
  -- Coordenador de qualquer time: chefia ao menos uma pessoa lotada em algum.
  if exists (select 1 from public.acesso_usuario u
              where u.chefe_id = v_eu and u.departamento_id is not null) then
    return true;
  end if;
  select array(select jsonb_array_elements_text(
           public.tarefas_config('papeis_configuram_regra', '[]'::jsonb)))
    into v_papeis;
  if array_length(v_papeis, 1) is null then
    return false;
  end if;
  return exists (
    select 1 from public.acesso_papeis p
     where p.colaborador_id = v_eu
       and p.ativo
       and (p.valido_ate is null or p.valido_ate > now())
       and p.papel = any (v_papeis));
end;
$$;
revoke all on function public.tarefas_pode_configurar_algum() from public;
grant execute on function public.tarefas_pode_configurar_algum() to authenticated, service_role;

-- Aprova texto de aviso. Fail-closed: sem papel listado pelo dono, ninguém.
create or replace function public.tarefas_pode_aprovar_aviso()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
  v_papeis text[];
begin
  if v_eu is null then
    return false;
  end if;
  select array(select jsonb_array_elements_text(
           public.tarefas_config('papeis_aprovam_aviso', '[]'::jsonb)))
    into v_papeis;
  if array_length(v_papeis, 1) is null then
    return false;                                   -- o dono ainda não ligou ninguém
  end if;
  return exists (
    select 1 from public.acesso_papeis p
     where p.colaborador_id = v_eu
       and p.ativo
       and (p.valido_ate is null or p.valido_ate > now())
       and p.papel = any (v_papeis));
end;
$$;
revoke all on function public.tarefas_pode_aprovar_aviso() from public;
grant execute on function public.tarefas_pode_aprovar_aviso() to authenticated, service_role;

-- Grava (cria ou altera) um modelo de aviso. Valida com os MESMOS limites dos
-- checks da tabela, para a tela nunca gravar o que o check recusaria depois.
-- Mexer no texto ou no canal de um modelo JÁ APROVADO derruba a aprovação: do
-- contrário bastaria aprovar "oi" e depois trocar o texto por qualquer coisa.
create or replace function public.tarefas_modelo_aviso_salvar(p_modelo jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id      uuid := nullif(p_modelo->>'id', '')::uuid;
  v_sistema text := btrim(coalesce(p_modelo->>'sistema', ''));
  v_nome    text := btrim(coalesce(p_modelo->>'nome', ''));
  v_canal   text := coalesce(nullif(btrim(coalesce(p_modelo->>'canal', '')), ''), 'interno');
  v_texto   text := btrim(coalesce(p_modelo->>'texto', ''));
  v_ativo   boolean := coalesce((p_modelo->>'ativo')::boolean, true);
  v_antes   public.tarefa_modelos_aviso%rowtype;
  v_caiu    boolean := false;
begin
  if not public.tarefas_pode_configurar_algum() then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  if v_sistema = '' or v_nome = '' or v_texto = '' then
    return jsonb_build_object('ok', false, 'error', 'campo_obrigatorio_vazio');
  end if;
  if v_canal not in ('interno', 'whatsapp', 'email') then
    return jsonb_build_object('ok', false, 'error', 'canal_invalido');
  end if;
  if length(v_texto) > 2000 then
    return jsonb_build_object('ok', false, 'error', 'texto_longo_demais');
  end if;

  if v_id is null then
    insert into public.tarefa_modelos_aviso (sistema, nome, canal, texto, ativo)
    values (v_sistema, v_nome, v_canal, v_texto, v_ativo)
    returning id into v_id;
    -- Nasce sem aprovação: o robô não pode usá-lo ainda, e a tela diz isso.
    return jsonb_build_object('ok', true, 'id', v_id, 'aprovado', false);
  end if;

  select * into v_antes from public.tarefa_modelos_aviso where id = v_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'modelo_nao_encontrado');
  end if;
  v_caiu := v_antes.aprovado_em is not null
            and (v_antes.texto is distinct from v_texto or v_antes.canal is distinct from v_canal);

  update public.tarefa_modelos_aviso
     set sistema = v_sistema,
         nome    = v_nome,
         canal   = v_canal,
         texto   = v_texto,
         ativo   = v_ativo,
         aprovado_em     = case when v_caiu then null else aprovado_em end,
         aprovado_por_id = case when v_caiu then null else aprovado_por_id end
   where id = v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'aprovacao_caiu', v_caiu,
                            'aprovado', not v_caiu and v_antes.aprovado_em is not null);
end;
$$;
revoke all on function public.tarefas_modelo_aviso_salvar(jsonb) from public;
grant execute on function public.tarefas_modelo_aviso_salvar(jsonb) to authenticated, service_role;

-- Aprova ou tira a aprovação. Guarda QUEM aprovou, que é o ponto da coluna
-- `aprovado_por_id`: o texto sai para fora da empresa com um nome por trás.
create or replace function public.tarefas_modelo_aviso_aprovar(p_id uuid, p_aprovar boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
begin
  if not public.tarefas_pode_aprovar_aviso() then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao_aprovar');
  end if;
  if not exists (select 1 from public.tarefa_modelos_aviso where id = p_id) then
    return jsonb_build_object('ok', false, 'error', 'modelo_nao_encontrado');
  end if;
  update public.tarefa_modelos_aviso
     set aprovado_em     = case when p_aprovar then now() end,
         aprovado_por_id = case when p_aprovar then v_eu end
   where id = p_id;
  return jsonb_build_object('ok', true, 'aprovado', p_aprovar);
end;
$$;
revoke all on function public.tarefas_modelo_aviso_aprovar(uuid, boolean) from public;
grant execute on function public.tarefas_modelo_aviso_aprovar(uuid, boolean) to authenticated, service_role;

-- Liga/desliga sem mexer no texto (um clique na lista). Desligar NÃO derruba a
-- aprovação: o modelo volta a valer ao ser religado.
create or replace function public.tarefas_modelo_aviso_ligar(p_id uuid, p_ativo boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.tarefas_pode_configurar_algum() then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  if not exists (select 1 from public.tarefa_modelos_aviso where id = p_id) then
    return jsonb_build_object('ok', false, 'error', 'modelo_nao_encontrado');
  end if;
  update public.tarefa_modelos_aviso set ativo = p_ativo where id = p_id;
  return jsonb_build_object('ok', true, 'ativo', p_ativo);
end;
$$;
revoke all on function public.tarefas_modelo_aviso_ligar(uuid, boolean) from public;
grant execute on function public.tarefas_modelo_aviso_ligar(uuid, boolean) to authenticated, service_role;

insert into public.tarefa_config (chave, valor, descricao)
values ('papeis_aprovam_aviso', '[]'::jsonb,
        'Papéis (acesso_papeis.papel) que podem APROVAR texto de aviso do robô. Vazio = ninguém aprova pela tela; o dono liga o papel sem DDL.')
on conflict (chave) do nothing;

-- Versão do robô: muda a configuração, sobe a versão e guarda a cópia.
create or replace function public.tarefas_robo_antes_de_gravar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.coluna_id is not null and not exists (
       select 1 from public.tarefa_colunas c where c.id = new.coluna_id and c.quadro_id = new.quadro_id) then
    raise exception 'coluna % não é do quadro % do robô', new.coluna_id, new.quadro_id
      using errcode = '23514', hint = 'robo_coluna_de_outro_quadro';
  end if;
  if tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'versao' - 'atualizado_em') is distinct from (to_jsonb(old) - 'versao' - 'atualizado_em') then
      new.versao := old.versao + 1;
      new.atualizado_em := now();
    else
      new.versao := old.versao;
    end if;
  end if;
  return new;
end;
$$;
create or replace function public.tarefas_robo_guardar_versao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.tarefa_robo_versoes (robo_id, versao, dados)
  values (new.id, new.versao, to_jsonb(new))
  on conflict (robo_id, versao) do nothing;
  return null;
end;
$$;
revoke all on function public.tarefas_robo_antes_de_gravar() from public, anon, authenticated;
revoke all on function public.tarefas_robo_guardar_versao() from public, anon, authenticated;
drop trigger if exists tarefas_robo_antes_de_gravar on public.tarefa_robos;
create trigger tarefas_robo_antes_de_gravar before insert or update on public.tarefa_robos
  for each row execute function public.tarefas_robo_antes_de_gravar();
drop trigger if exists tarefas_robo_guardar_versao on public.tarefa_robos;
create trigger tarefas_robo_guardar_versao after insert or update on public.tarefa_robos
  for each row execute function public.tarefas_robo_guardar_versao();

-- Põe uma execução na fila (chave única: o mesmo fato não entra duas vezes).
-- Profundidade acima de 3 é gravada como ignorada: a cascata para e deixa registro.
create or replace function public.tarefas_robo_enfileirar(
  p_robo_id uuid, p_robo_versao int, p_tarefa_id uuid, p_gatilho text, p_chave text, p_dados jsonb default '{}'::jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prof int := coalesce(nullif(current_setting('promo_tarefas.robo_profundidade', true), '')::int, 0) + 1;
  v_id uuid;
begin
  insert into public.tarefa_robo_execucoes (robo_id, robo_versao, tarefa_id, gatilho, chave_unica, profundidade,
                                            status, ultimo_erro, dados, terminada_em)
  values (p_robo_id, p_robo_versao, p_tarefa_id, p_gatilho, p_chave, v_prof,
          case when v_prof > 3 then 'ignorada' else 'pendente' end,
          case when v_prof > 3 then 'profundidade_maxima' end,
          coalesce(p_dados, '{}'::jsonb),
          case when v_prof > 3 then now() end)
  on conflict (chave_unica) do nothing
  returning id into v_id;
  return v_id;
end;
$$;

-- Gatilho da tarefa: entrar/sair da coluna, criada e campo mudou (na mesma transação).
create or replace function public.tarefas_robos_disparar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quadro uuid := coalesce(new.quadro_id, (select c.quadro_id from public.tarefa_colunas c where c.id = new.coluna_id));
  v_quadro_antes uuid;
  rb public.tarefa_robos%rowtype;
  v_chave text;
begin
  if tg_op = 'UPDATE' then
    v_quadro_antes := coalesce(old.quadro_id, (select c.quadro_id from public.tarefa_colunas c where c.id = old.coluna_id));
  end if;
  if v_quadro is null and v_quadro_antes is null then
    return null;
  end if;
  for rb in
    select * from public.tarefa_robos r
     where r.ativo and r.quadro_id in (v_quadro, v_quadro_antes)
       and r.gatilho in ('entrar_coluna', 'sair_coluna', 'criada', 'campo_mudou')
     order by r.criado_em, r.id
  loop
    v_chave := null;
    if rb.gatilho = 'entrar_coluna' and new.coluna_id = rb.coluna_id
       and (tg_op = 'INSERT' or old.coluna_id is distinct from new.coluna_id) then
      v_chave := 'entrar:v' || new.versao;
    elsif rb.gatilho = 'sair_coluna' and tg_op = 'UPDATE' and old.coluna_id = rb.coluna_id
          and new.coluna_id is distinct from old.coluna_id then
      v_chave := 'sair:v' || new.versao;
    elsif rb.gatilho = 'criada' and tg_op = 'INSERT' and rb.quadro_id = v_quadro then
      v_chave := 'criada';
    elsif rb.gatilho = 'campo_mudou' and tg_op = 'UPDATE' and rb.quadro_id = v_quadro
          and (to_jsonb(new) -> rb.campo) is distinct from (to_jsonb(old) -> rb.campo) then
      v_chave := 'campo:' || rb.campo || ':v' || new.versao;
    end if;
    continue when v_chave is null;
    perform public.tarefas_robo_enfileirar(rb.id, rb.versao, new.id, rb.gatilho,
                                           'robo:' || rb.id || ':' || new.id || ':' || v_chave);
  end loop;
  return null;
end;
$$;

create or replace function public.tarefas_robos_disparar_comentario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quadro uuid;
  rb public.tarefa_robos%rowtype;
begin
  select coalesce(t.quadro_id, c.quadro_id) into v_quadro
    from public.tarefas t left join public.tarefa_colunas c on c.id = t.coluna_id
   where t.id = new.tarefa_id;
  for rb in select * from public.tarefa_robos r
             where r.ativo and r.gatilho = 'comentario' and r.quadro_id = v_quadro order by r.criado_em, r.id loop
    perform public.tarefas_robo_enfileirar(rb.id, rb.versao, new.tarefa_id, 'comentario',
      'robo:' || rb.id || ':' || new.tarefa_id || ':comentario:' || new.id,
      jsonb_build_object('comentario', jsonb_build_object('id', new.id, 'texto', new.texto, 'autor_tipo', new.autor_tipo)));
  end loop;
  return null;
end;
$$;
revoke all on function public.tarefas_robo_enfileirar(uuid, int, uuid, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_robos_disparar() from public, anon, authenticated;
revoke all on function public.tarefas_robos_disparar_comentario() from public, anon, authenticated;
drop trigger if exists tarefas_robos_disparar on public.tarefas;
create trigger tarefas_robos_disparar after insert or update on public.tarefas
  for each row execute function public.tarefas_robos_disparar();
drop trigger if exists tarefas_robos_disparar_comentario on public.tarefa_comentarios;
create trigger tarefas_robos_disparar_comentario after insert on public.tarefa_comentarios
  for each row execute function public.tarefas_robos_disparar_comentario();

-- Uma ação. Devolve o detalhe do passo; erro levanta exceção (a execução inteira desfaz).
create or replace function public.tarefas_robo_acao(
  p_exec public.tarefa_robo_execucoes, p_robo public.tarefa_robos, p_ordem int, a jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tarefas%rowtype;
  c public.tarefa_colunas%rowtype;
  m public.tarefa_modelos_aviso%rowtype;
  v_hint text;
  v_quem jsonb;
  v_dest uuid;
  v_chave text := 'robo:' || p_exec.id || ':' || p_ordem;
  v_sis text;
  v_id text;                          -- eventos_publicar devolve TEXT (id ou 'sem_destino_ativo')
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
    return jsonb_strip_nulls(jsonb_build_object('status', public.tarefas_status_publicacao(v_id),
                                                'outbox_id', case when v_id = 'sem_destino_ativo' then null else v_id end,
                                                'para', v_dest, 'canal', m.canal));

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
    return jsonb_strip_nulls(jsonb_build_object('status', public.tarefas_status_publicacao(v_id),
                                                'outbox_id', case when v_id = 'sem_destino_ativo' then null else v_id end,
                                                'sistema_destino', v_sis));
  end if;
  raise exception 'ação de robô desconhecida: %', a->>'acao' using errcode = '22023', hint = 'robo_acao_desconhecida';
end;
$$;

-- Executa uma execução da fila. Devolve o status final (null = não estava na vez).
create or replace function public.tarefas_robo_executar(p_execucao_id uuid, p_agora timestamptz default now())
returns text
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- Executor da fila (pg_cron a cada minuto). Põe também na fila os prazos vencidos.
create or replace function public.tarefas_robos_rodar(p_limite int default 100, p_agora timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_status text;
  v_conta jsonb := '{"ok":0,"erro":0,"morta":0,"ignorada":0}'::jsonb;
  v_prazos int := 0;
  v_n int := 0;
begin
  insert into public.tarefa_robo_execucoes (robo_id, robo_versao, tarefa_id, gatilho, chave_unica)
  select r.id, r.versao, t.id, 'prazo_vencido',
         'robo:' || r.id || ':' || t.id || ':prazo:' || floor(extract(epoch from t.prazo))::bigint
    from public.tarefa_robos r
    join public.tarefas t on coalesce(t.quadro_id, (select c.quadro_id from public.tarefa_colunas c where c.id = t.coluna_id)) = r.quadro_id
   where r.ativo and r.gatilho = 'prazo_vencido'
     and t.prazo < p_agora and t.status not in ('done', 'cancelled')
  on conflict (chave_unica) do nothing;
  get diagnostics v_prazos = row_count;

  loop
    exit when v_n >= p_limite;
    select e.id into v_id from public.tarefa_robo_execucoes e
     where e.status in ('pendente', 'erro') and e.proxima_em <= p_agora
     order by e.proxima_em, e.criado_em, e.id
     limit 1 for update skip locked;
    exit when v_id is null;
    v_status := public.tarefas_robo_executar(v_id, p_agora);
    v_n := v_n + 1;
    if v_status is not null then
      v_conta := jsonb_set(v_conta, array[v_status], to_jsonb((v_conta->>v_status)::int + 1));
    end if;
    v_id := null;
  end loop;
  return v_conta || jsonb_build_object('executadas', v_n, 'prazos_enfileirados', v_prazos);
end;
$$;

-- Reprocessar (depois de corrigir a causa): só o servidor. A tarefa "Tratar robô
-- parado" fecha sozinha quando a execução terminar bem.
create or replace function public.tarefas_robos_reprocessar(p_execucao_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.tarefa_robo_execucoes
     set status = 'pendente', tentativas = 0, proxima_em = now(), terminada_em = null
   where id = p_execucao_id and status in ('morta', 'erro');
  return found;
end;
$$;
revoke all on function public.tarefas_robo_acao(public.tarefa_robo_execucoes, public.tarefa_robos, int, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_robo_executar(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.tarefas_robos_rodar(int, timestamptz) from public, anon, authenticated;
revoke all on function public.tarefas_robos_reprocessar(uuid) from public, anon, authenticated;
grant execute on function public.tarefas_robos_rodar(int, timestamptz) to service_role;
grant execute on function public.tarefas_robos_reprocessar(uuid) to service_role;
insert into public.tarefa_config (chave, valor, descricao)
values ('robo_parado_sla_horas_uteis', '4'::jsonb,
        'Prazo (horas úteis) da tarefa "Tratar robô parado" que o coordenador recebe na 5ª falha (decisão do dono).')
on conflict (chave) do nothing;

-- Sem `exception`: com pg_cron presente, erro ao agendar derruba a migration (E093).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('promo-tarefas-robos', '* * * * *', 'select public.tarefas_robos_rodar()');
  end if;
end $$;

-- Saúde da agenda (E093): uma linha por job que o kit espera no pg_cron.
-- `agendado` = o job existe neste banco; `ativo` = existe e está ligado. Sem
-- pg_cron, devolve os jobs com agendado = false (é o sinal de que o hospedeiro
-- precisa chamar as funções por outro agendador). `ultima_execucao` e
-- `ultimo_status` vêm de cron.job_run_details, quando a tabela existe.
-- SECURITY DEFINER porque service_role não lê o schema `cron`; SQL dinâmico
-- porque o schema pode não existir. Só leitura, sem parâmetro e sem dado pessoal.
create or replace function public.promo_tarefas_agenda_saude()
returns table (nome text, agendado boolean, ativo boolean, ultima_execucao timestamptz, ultimo_status text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_jobs constant text[] := array['promo-tarefas-varrer-atrasos', 'promo-tarefas-robos'];
  v_historico text := 'null::timestamptz, null::text';
  v_juncao text := '';
begin
  if not exists (select 1 from pg_catalog.pg_extension e where e.extname = 'pg_cron')
     or pg_catalog.to_regclass('cron.job') is null then
    return query select u, false, false, null::timestamptz, null::text
                   from pg_catalog.unnest(v_jobs) as u;
    return;
  end if;
  if pg_catalog.to_regclass('cron.job_run_details') is not null then
    v_historico := 'r.start_time, r.status::text';
    v_juncao := 'left join lateral (select d.start_time, d.status from cron.job_run_details d
                                     where d.jobid = j.jobid order by d.runid desc limit 1) r on true';
  end if;
  return query execute
    'select u, j.jobid is not null, coalesce(j.active, false), ' || v_historico || '
       from pg_catalog.unnest($1) as u
       left join lateral (select c.jobid, c.active from cron.job c
                           where c.jobname = u and c.database = pg_catalog.current_database()
                           order by c.active desc, c.jobid desc limit 1) j on true ' || v_juncao
    using v_jobs;
end;
$$;
revoke all on function public.promo_tarefas_agenda_saude() from public, anon, authenticated;
grant execute on function public.promo_tarefas_agenda_saude() to service_role;

-- -----------------------------------------------------------------------------
-- Compatibilidade com o DP V3 (E027 §2, aplicada pelo E031/E072). O `acesso_usuario`
-- e do promo-acessos, mas a alimentacao dele hoje e o DP V3, que entrega o
-- colaborador como pessoa (`dp_colaborador_id`) e nao como conta desta aplicacao.
-- Estas tres colunas chegam por ALTER, como o E031/E072 fazem no Finance:
--   dp_colaborador_id  a pessoa no DP V3 (uuid de colaboradores.id), que o app ja
--                      mostrava em acesso_usuario.exibir como `colaborador_id` antigo
--   time_id            o time do DP (taxonomia Parte 4.0) que `tarefas_pode` compara
--   chefe_id           PESSOA do chefe do time (id do DP), como sempre foi
-- `add column if not exists` para a reaplicacao nao quebrar em banco que ja tem.
-- -----------------------------------------------------------------------------
alter table public.acesso_usuario add column if not exists dp_colaborador_id uuid;
alter table public.acesso_usuario add column if not exists time_id text;
alter table public.acesso_usuario add column if not exists chefe_id uuid;
create index if not exists acesso_usuario_time_idx on public.acesso_usuario (time_id);
create index if not exists acesso_usuario_dp_idx on public.acesso_usuario (dp_colaborador_id);

-- Sem chave estrangeira no chefe (0.23.1): o aviso de quem tem chefe ainda fora do espelho
-- tem de entrar. O motivo completo esta em promo_acessos_modelo.sql.
alter table public.acesso_usuario drop constraint if exists acesso_usuario_chefe_fk;

-- `tarefas_pode`: o chefe imediato do responsavel vem de `chefe_id` (o chefe do
-- time) e o time sem dono compara `time_id`, nao mais `departamento_id`. Mesmas
-- regras de antes (nivel P, chefe do responsavel, fila do meu time); so a coluna
-- que alimenta cada uma mudou com o E027 §1.
create or replace function public.tarefas_pode(
  p_acao text,
  p_responsavel_id uuid,
  p_criado_por_id uuid,
  p_time_id text
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();   -- pessoa (dp_colaborador_id)
  v_meu_time text;
begin
  if v_eu is null then
    return false;                                   -- sem login, inativo ou vencido
  end if;
  if p_acao not in ('ler', 'editar', 'comentar') then
    return false;                                   -- outras ações nascem com o promo-acessos
  end if;
  if p_responsavel_id = v_eu or p_criado_por_id = v_eu then
    return true;                                    -- nível P
  end if;
  if p_responsavel_id is not null and exists (
       select 1 from public.acesso_usuario r
        where r.colaborador_id = p_responsavel_id and r.chefe_id = v_eu) then
    return true;                                    -- chefe imediato do responsável
  end if;
  if p_responsavel_id is null and p_time_id is not null then
    select u.time_id into v_meu_time from public.acesso_usuario u where u.colaborador_id = v_eu;
    return v_meu_time is not null and v_meu_time = p_time_id;  -- fila sem dono do meu time
  end if;
  return false;
end;
$$;
revoke all on function public.tarefas_pode(text, uuid, uuid, text) from public, anon;
grant execute on function public.tarefas_pode(text, uuid, uuid, text) to authenticated, service_role;

-- #############################################################################
-- D. promo_tarefas_regras_semente.sql
-- #############################################################################

-- =============================================================================
-- promo-tarefas — SEMENTE das regras "aviso -> tarefa" do manual (0.23.0, E274)
--
-- As 31 regras do anexo TAREFAS-KANBAN-CALENDARIO §3, com os prazos aprovados pelo
-- dono: os 14 de 15/12/2026 (Q048), os 20 de 21/12/2026 (DD-159) e os da RN-16.
-- São 39 linhas porque algumas regras abrem tarefa em dois sistemas ou mudam de
-- responsável pela alçada. A regra 24 (pagar o saldo do fabricado) não tem linha: é a
-- própria R-01 "aguardando gatilho", que o Finance libera com conta_pagar.liberada.
--
-- Este arquivo NÃO liga nada e NÃO grava regra nenhuma ao ser aplicado: só cria três
-- funções. Cada sistema carrega as suas quando estiver pronto:
--
--   select public.tarefas_regras_semear('supply');          -- grava DESLIGADAS; repetir não duplica
--   select public.tarefas_regras_semente('supply');         -- ver o que viria (com `antes_de_ligar`)
--   select public.tarefas_regras_ligar('supply', array['R-20']);   -- ligar uma a uma, com prova
--
-- Prazo diferente do manual, por decisão mais nova: pós-venda em 3 horas úteis para o
-- vendedor (dono, 15/12/2026) e 1 dia útil para nota e boleto. Horas são úteis, menos
-- as 24 da expedição. Prazo se muda na tela de regras; a semente nunca reescreve o que
-- já foi gravado. Régua de atraso (coordenador, direção) ainda não existe no motor.
--
-- Papéis (coordenador_comercial, analista_credito...) são nomes de `acesso_papeis`. Papel
-- sem ocupante deixa a tarefa na fila do time e avisa o coordenador, como em toda regra.
-- Depende de promo_tarefas_modelo.sql.
-- =============================================================================

create or replace function public.tarefas_regras_semente(p_sistema text default null)
returns setof jsonb
language sql
immutable
set search_path = ''
as $$
  select r.regra
    from jsonb_array_elements($semente$[
    {"regra": 1, "chave_regra": "R-01a", "sistema": "finance", "nome": "R-01 Pagar fornecedor (liberada, até R$ 5.000)", "evento": "conta_pagar.criada", "tipo": "pagar_fornecedor", "titulo_modelo": "Pagar fornecedor {fornecedor} — OC {oc}, parcela {parcela} de {total_parcelas}", "time_id": "financeiro", "quadro": "contas-a-pagar", "responsavel": {"tipo": "papel", "papel": "analista_financeiro"}, "chave_negocio": "compra:{supply_pedido_compra_id}:parcela:{parcela}", "conclusao": "por_evento", "prioridade": "medium", "prazo_campo": "vencimento", "descricao_modelo": "Parcela de R$ {valor_parcela_texto}, vencimento em {vencimento_data}. Aprovar em até 2 horas úteis.", "condicao": {"todos": [{"campo": "liberada", "op": "eq", "valor": true}, {"campo": "valor_alcada", "op": "lte", "valor": 5000}, {"campo": "valor", "op": "gt", "valor": 0}]}, "evento_conclusao": "pagamento.efetuado", "coluna": "Pedidos de pagamento", "antes_de_ligar": "O Finance já tem esta regra ligada ao próprio contexto de pagamento (alçada pela OC e pela soma do dia); lá a semente é pulada."},
    {"regra": 1, "chave_regra": "R-01b", "sistema": "finance", "nome": "R-01 Pagar fornecedor (liberada, acima de R$ 5.000)", "evento": "conta_pagar.criada", "tipo": "pagar_fornecedor", "titulo_modelo": "Pagar fornecedor {fornecedor} — OC {oc}, parcela {parcela} de {total_parcelas}", "time_id": "financeiro", "quadro": "contas-a-pagar", "responsavel": {"tipo": "papel", "papel": "diretora_financeira"}, "chave_negocio": "compra:{supply_pedido_compra_id}:parcela:{parcela}", "conclusao": "por_evento", "prioridade": "medium", "prazo_campo": "vencimento", "descricao_modelo": "Parcela de R$ {valor_parcela_texto}, vencimento em {vencimento_data}. Aprovar em até 2 horas úteis.", "condicao": {"todos": [{"campo": "liberada", "op": "eq", "valor": true}, {"campo": "valor_alcada", "op": "gt", "valor": 5000}, {"campo": "valor", "op": "gt", "valor": 0}]}, "evento_conclusao": "pagamento.efetuado", "coluna": "Pedidos de pagamento", "antes_de_ligar": "O Finance já tem esta regra ligada ao próprio contexto de pagamento (alçada pela OC e pela soma do dia); lá a semente é pulada."},
    {"regra": 1, "chave_regra": "R-01c", "sistema": "finance", "nome": "R-01 Pagar fornecedor (aguardando gatilho, até R$ 5.000)", "evento": "conta_pagar.criada", "tipo": "pagar_fornecedor", "titulo_modelo": "Pagar fornecedor {fornecedor} — OC {oc}, parcela {parcela} de {total_parcelas}", "time_id": "financeiro", "quadro": "contas-a-pagar", "responsavel": {"tipo": "papel", "papel": "analista_financeiro"}, "chave_negocio": "compra:{supply_pedido_compra_id}:parcela:{parcela}", "conclusao": "por_evento", "prioridade": "medium", "prazo_campo": "vencimento", "descricao_modelo": "Parcela de R$ {valor_parcela_texto}, vencimento em {vencimento_data}. Aprovar em até 2 horas úteis.", "condicao": {"todos": [{"campo": "liberada", "op": "eq", "valor": false}, {"campo": "valor_alcada", "op": "lte", "valor": 5000}, {"campo": "valor", "op": "gt", "valor": 0}]}, "evento_conclusao": "pagamento.efetuado", "coluna": "Futuras / aguardando gatilho", "antes_de_ligar": "O Finance já tem esta regra ligada ao próprio contexto de pagamento (alçada pela OC e pela soma do dia); lá a semente é pulada."},
    {"regra": 1, "chave_regra": "R-01d", "sistema": "finance", "nome": "R-01 Pagar fornecedor (aguardando gatilho, acima de R$ 5.000)", "evento": "conta_pagar.criada", "tipo": "pagar_fornecedor", "titulo_modelo": "Pagar fornecedor {fornecedor} — OC {oc}, parcela {parcela} de {total_parcelas}", "time_id": "financeiro", "quadro": "contas-a-pagar", "responsavel": {"tipo": "papel", "papel": "diretora_financeira"}, "chave_negocio": "compra:{supply_pedido_compra_id}:parcela:{parcela}", "conclusao": "por_evento", "prioridade": "medium", "prazo_campo": "vencimento", "descricao_modelo": "Parcela de R$ {valor_parcela_texto}, vencimento em {vencimento_data}. Aprovar em até 2 horas úteis.", "condicao": {"todos": [{"campo": "liberada", "op": "eq", "valor": false}, {"campo": "valor_alcada", "op": "gt", "valor": 5000}, {"campo": "valor", "op": "gt", "valor": 0}]}, "evento_conclusao": "pagamento.efetuado", "coluna": "Futuras / aguardando gatilho", "antes_de_ligar": "O Finance já tem esta regra ligada ao próprio contexto de pagamento (alçada pela OC e pela soma do dia); lá a semente é pulada."},
    {"regra": 2, "chave_regra": "R-02", "sistema": "supply", "nome": "R-02 Enviar comprovante ao fornecedor pelo Zapp", "evento": "pagamento.efetuado", "tipo": "enviar_comprovante", "titulo_modelo": "Enviar comprovante ao fornecedor pelo Zapp (uma vez): compra {compra_numero}", "time_id": "compras", "quadro": "compras", "responsavel": {"tipo": "campo", "campo": "comprador_colaborador_id"}, "chave_negocio": "compra:{supply_pedido_compra_id}:parcela:{parcela_numero}:pagamento:{pagamento_id}", "conclusao": "manual", "prioridade": "medium", "sla_horas_uteis": 4, "descricao_modelo": "Parcela {parcela_numero}: enviar o comprovante uma única vez."},
    {"regra": 3, "chave_regra": "R-03", "sistema": "champions", "nome": "R-03 Distribuir lead", "evento": "lead.criado", "tipo": "distribuir_lead", "titulo_modelo": "Distribuir lead {empresa_nome}", "time_id": "comercial", "quadro": "leads", "responsavel": {"tipo": "papel", "papel": "coordenador_comercial"}, "chave_negocio": "lead:{singu_lead_id}", "conclusao": "manual", "prioridade": "high", "sla_horas_uteis": 1, "descricao_modelo": "Cliente que já tem vendedor na carteira do Singu não passa por aqui.", "condicao": {"campo": "dp_colaborador_id", "op": "vazio"}, "evento_conclusao": "lead.atribuido", "antes_de_ligar": "Fecha com lead.atribuido, que sai do próprio Champions: destino para a tarefas-inbox dele mesmo."},
    {"regra": 4, "chave_regra": "R-04", "sistema": "champions", "nome": "R-04 Primeiro contato com o lead", "evento": "lead.atribuido", "tipo": "primeiro_contato", "titulo_modelo": "Primeiro contato com {empresa_nome}", "time_id": "comercial", "quadro": "leads", "responsavel": {"tipo": "campo", "campo": "dp_colaborador_id"}, "chave_negocio": "lead:{singu_lead_id}:{dp_colaborador_id}", "conclusao": "manual", "prioridade": "high", "sla_horas_uteis": 1, "antes_de_ligar": "O próprio Champions publica lead.atribuido: cadastrar um destino para a tarefas-inbox dele mesmo."},
    {"regra": 5, "chave_regra": "R-05", "sistema": "design", "nome": "R-05 Criar layout", "evento": "layout.solicitado", "tipo": "criar_layout", "titulo_modelo": "Criar layout: {produto_nome} (orçamento {orcamento_numero})", "time_id": "criacao", "quadro": "criacao", "responsavel": {"tipo": "papel", "papel": "coordenador_criacao"}, "chave_negocio": "layout:{layout_id}", "conclusao": "manual", "prioridade": "medium", "sla_horas_uteis": 8, "descricao_modelo": "A coordenação de criação distribui ao designer. {instrucoes}", "evento_conclusao": "layout.entregue", "antes_de_ligar": "Fecha com layout.entregue, que sai do próprio Design: destino para a tarefas-inbox dele mesmo."},
    {"regra": 6, "chave_regra": "R-06a", "sistema": "design", "nome": "R-06a Revisar layout", "evento": "layout.entregue", "tipo": "revisar_layout", "titulo_modelo": "Revisar layout: {produto_nome} (orçamento {orcamento_numero})", "time_id": "criacao", "quadro": "criacao", "responsavel": {"tipo": "papel", "papel": "coordenador_criacao"}, "chave_negocio": "layout:{layout_id}:v{ciclo}", "conclusao": "manual", "prioridade": "medium", "sla_horas_uteis": 2, "condicao": {"campo": "situacao", "op": "eq", "valor": "aguardando_revisao"}, "evento_conclusao": "layout.entregue", "condicao_conclusao": {"campo": "situacao", "op": "eq", "valor": "revisado"}, "antes_de_ligar": "O próprio Design publica layout.entregue: cadastrar um destino para a tarefas-inbox dele mesmo."},
    {"regra": 6, "chave_regra": "R-06b", "sistema": "champions", "nome": "R-06b Conferir layout e enviar ao cliente", "evento": "layout.entregue", "tipo": "enviar_layout", "titulo_modelo": "Conferir layout e enviar ao cliente: {produto_nome} (orçamento {orcamento_numero})", "time_id": "comercial", "quadro": "orcamentos", "responsavel": {"tipo": "campo", "campo": "dp_colaborador_id"}, "chave_negocio": "layout:{layout_id}:v{ciclo}", "conclusao": "manual", "prioridade": "medium", "sla_horas_uteis": 4, "condicao": {"campo": "situacao", "op": "eq", "valor": "revisado"}},
    {"regra": 7, "chave_regra": "R-07", "sistema": "champions", "nome": "R-07 Aprovar desconto", "evento": "excecao_comercial.solicitada", "tipo": "aprovar_desconto", "titulo_modelo": "Aprovar desconto: orçamento {orcamento_numero}", "time_id": "comercial", "quadro": "orcamentos", "responsavel": {"tipo": "papel", "papel": "coordenador_comercial"}, "chave_negocio": "excecao:{gifts_excecao_id}", "conclusao": "no_dono", "prioridade": "high", "sla_horas_uteis": 2, "descricao_modelo": "Desconto pedido: {percentual_solicitado}%. A decisão é na tela de exceções do Champions.", "condicao": {"campo": "tipo", "op": "eq", "valor": "desconto"}, "evento_conclusao": "excecao_comercial.decidida", "antes_de_ligar": "A decisão sai do próprio Champions: destino para a tarefas-inbox dele mesmo, senão a tarefa só fecha à mão."},
    {"regra": 8, "chave_regra": "R-08", "sistema": "champions", "nome": "R-08 Follow-up do orçamento", "evento": "orcamento.enviado", "tipo": "followup_orcamento", "titulo_modelo": "Follow-up do orçamento {numero}", "time_id": "comercial", "quadro": "orcamentos", "responsavel": {"tipo": "campo", "campo": "dp_colaborador_id"}, "chave_negocio": "orcamento:{gifts_orcamento_id}", "conclusao": "manual", "prioridade": "medium", "sla_horas_uteis": 4, "descricao_modelo": "Só para orçamento sem cadência escolhida. O motor de cadência cuida de 24 h, 48 h, 5º e 7º dia.", "condicao": {"campo": "champions_cadencia_id", "op": "vazio"}, "antes_de_ligar": "Só ligar se a cadência padrão automática não estiver no ar: as duas juntas cobram o vendedor em dobro."},
    {"regra": 9, "chave_regra": "R-09", "sistema": "finance", "nome": "R-09 Analisar crédito", "evento": "credito.solicitado", "tipo": "analisar_credito", "titulo_modelo": "Analisar crédito: {razao_social} (pedido {pedido_numero})", "time_id": "financeiro", "quadro": "contas-a-receber", "responsavel": {"tipo": "papel", "papel": "analista_credito"}, "chave_negocio": "credito:{champions_credito_id}", "conclusao": "no_dono", "prioridade": "high", "sla_horas_uteis": 2, "descricao_modelo": "Definir limite, sinal e modo fiscal. A decisão é na tela Análise de crédito.", "evento_conclusao": "credito.decidido", "antes_de_ligar": "Crédito ainda sai do Champions por porta própria: passar para o kit antes. A decisão sai do próprio Finance: destino para a tarefas-inbox dele mesmo, para fechar sozinha."},
    {"regra": 10, "chave_regra": "R-10", "sistema": "champions", "nome": "R-10 Negociar pagamento antecipado", "evento": "credito.decidido", "tipo": "negociar_antecipado", "titulo_modelo": "Crédito reprovado: negociar pagamento antecipado (pedido {pedido_numero})", "time_id": "comercial", "quadro": "pedidos", "responsavel": {"tipo": "campo", "campo": "dp_colaborador_id"}, "chave_negocio": "credito:{champions_credito_id}", "conclusao": "manual", "prioridade": "high", "sla_horas_uteis": 4, "condicao": {"campo": "decisao", "op": "eq", "valor": "reprovado"}},
    {"regra": 11, "chave_regra": "R-11", "sistema": "champions", "nome": "R-11 Formalizar pedido por e-mail", "evento": "credito.decidido", "tipo": "formalizar_pedido", "titulo_modelo": "Formalizar pedido {pedido_numero} por e-mail corporativo", "time_id": "comercial", "quadro": "pedidos", "responsavel": {"tipo": "campo", "campo": "dp_colaborador_id"}, "chave_negocio": "pedido:{champions_pedido_id}", "conclusao": "manual", "prioridade": "high", "prazo_dias_uteis": 0, "descricao_modelo": "WhatsApp não formaliza. Sem o e-mail de aprovação do cliente não há venda.", "condicao": {"campo": "decisao", "op": "eq", "valor": "aprovado"}, "evento_conclusao": "pedido.formalizado", "antes_de_ligar": "pedido.formalizado sai do próprio Champions: destino para a tarefas-inbox dele mesmo, para fechar sozinha."},
    {"regra": 12, "chave_regra": "R-12", "sistema": "champions", "nome": "R-12 Completar dados do pedido", "evento": "pedido.dados_incompletos", "tipo": "completar_cadastro", "titulo_modelo": "Completar dados de faturamento e entrega: pedido {pedido_numero}", "time_id": "comercial", "quadro": "pedidos", "responsavel": {"tipo": "campo", "campo": "dp_colaborador_id"}, "chave_negocio": "pedido:{champions_pedido_id}", "conclusao": "manual", "prioridade": "medium", "sla_horas_uteis": 4, "descricao_modelo": "Falta: {faltas}.", "evento_conclusao": "pedido.formalizado", "antes_de_ligar": "O próprio Champions publica os dois avisos: destino para a tarefas-inbox dele mesmo."},
    {"regra": 13, "chave_regra": "R-13", "sistema": "finance", "nome": "R-13 Emitir boleto e cobrar o sinal", "evento": "pedido.formalizado", "tipo": "emitir_boleto_sinal", "titulo_modelo": "Emitir boleto e cobrar o sinal: pedido {numero}", "time_id": "financeiro", "quadro": "contas-a-receber", "responsavel": {"tipo": "fila"}, "chave_negocio": "pedido:{champions_pedido_id}", "conclusao": "manual", "prioridade": "medium", "prazo_dias_uteis": 1, "descricao_modelo": "Lançar os títulos a receber. A produção só começa com o sinal pago.", "condicao": {"algum": [{"campo": "valor_total", "op": "vazio"}, {"campo": "valor_total", "op": "gt", "valor": 0}]}},
    {"regra": 14, "chave_regra": "R-14", "sistema": "loggi", "nome": "R-14 Definir data-limite de despacho", "evento": "pedido.formalizado", "tipo": "definir_data_despacho", "titulo_modelo": "Definir data-limite de despacho: pedido {numero}", "time_id": "logistica", "quadro": "logistica", "responsavel": {"tipo": "fila"}, "chave_negocio": "pedido:{champions_pedido_id}", "conclusao": "manual", "prioridade": "medium", "prazo_dias_uteis": 1, "descricao_modelo": "Sugerida: {prazo.despacho_limite_sugerido}. Prometido ao cliente: {prazo.entrega_prometida_ate}.", "evento_conclusao": "despacho.data_confirmada", "antes_de_ligar": "Regras do pedido para a Logística ainda esperam o dono (PERGUNTAS-AO-DONO, item 1). Fecha com despacho.data_confirmada, que sai do próprio Loggi: destino para a tarefas-inbox dele mesmo."},
    {"regra": 15, "chave_regra": "R-15", "sistema": "design", "nome": "R-15 Fechar O.S.", "evento": "os.aberta", "tipo": "fechar_os", "titulo_modelo": "Fechar O.S.: {item_nome} (pedido {pedido_numero})", "time_id": "arte_final", "quadro": "ordens-de-servico", "responsavel": {"tipo": "papel", "papel": "coordenador_arte_final"}, "chave_negocio": "pedido:{champions_pedido_id}:item:{champions_item_id}", "conclusao": "manual", "prioridade": "medium", "prazo_dias_uteis": 0, "descricao_modelo": "Fabricado personalizado: fechar antes da compra.", "evento_conclusao": "os.fechada", "antes_de_ligar": "O próprio Design publica os.fechada: destino para a tarefas-inbox dele mesmo, para fechar sozinha."},
    {"regra": 16, "chave_regra": "R-16", "sistema": "supply", "nome": "R-16 Cotar e comprar item do pedido", "evento": "pedido.formalizado", "tipo": "cotar_comprar", "titulo_modelo": "Cotar e comprar {item.nome} (pedido {numero})", "time_id": "compras", "quadro": "compras", "responsavel": {"tipo": "fila"}, "chave_negocio": "pedido:{champions_pedido_id}:item:{item.champions_item_id}", "conclusao": "manual", "prioridade": "medium", "sla_horas_uteis": 8, "descricao_modelo": "Quantidade vendida: {item.quantidade}. Comprar 2% a mais (3% em vidro e porcelana). Fabricado espera a O.S. fechada (R-17).", "condicao": {"campo": "item.fornecimento", "op": "neq", "valor": "fabricado"}, "para_cada": "itens", "antes_de_ligar": "O Supply tem a R-16 antiga ligada a pedido.criado: desligar aquela ao ligar esta, senão o item é cotado duas vezes."},
    {"regra": 17, "chave_regra": "R-17", "sistema": "supply", "nome": "R-17 Liberar compra do fabricado", "evento": "os.fechada", "tipo": "liberar_compra_fabricado", "titulo_modelo": "Liberar compra do fabricado (pedido {pedido_numero})", "time_id": "compras", "quadro": "compras", "responsavel": {"tipo": "fila"}, "chave_negocio": "os:{design_os_id}", "conclusao": "manual", "prioridade": "medium", "prazo_dias_uteis": 0, "condicao": {"algum": [{"campo": "execucao", "op": "vazio"}, {"campo": "execucao", "op": "eq", "valor": "externa"}]}},
    {"regra": 18, "chave_regra": "R-18", "sistema": "fast", "nome": "R-18 Aceitar ou devolver O.S.", "evento": "os.fechada", "tipo": "aceitar_os", "titulo_modelo": "Aceitar ou devolver a O.S. do pedido {pedido_numero}", "time_id": "gravacao", "quadro": "gravacao", "responsavel": {"tipo": "papel", "papel": "coordenador_gravacao"}, "chave_negocio": "os:{design_os_id}", "conclusao": "no_dono", "prioridade": "medium", "sla_horas_uteis": 4, "descricao_modelo": "O.S. sem arte, cores ou quantidade volta ao Design.", "condicao": {"algum": [{"campo": "execucao", "op": "vazio"}, {"campo": "execucao", "op": "eq", "valor": "interna"}]}},
    {"regra": 19, "chave_regra": "R-19a", "sistema": "champions", "nome": "R-19a Aprovar primeira peça", "evento": "primeira_peca.registrada", "tipo": "aprovar_primeira_peca", "titulo_modelo": "Aprovar primeira peça: {item_nome} (pedido {pedido_numero})", "time_id": "comercial", "quadro": "pedidos", "responsavel": {"tipo": "campo", "campo": "dp_colaborador_id"}, "chave_negocio": "primeira_peca:{primeira_peca_id}", "conclusao": "manual", "prioridade": "high", "sla_horas_uteis": 4, "evento_conclusao": "primeira_peca.decidida", "condicao_conclusao": {"campo": "aprovador", "op": "eq", "valor": "vendedor"}, "antes_de_ligar": "A decisão do vendedor sai do próprio Champions: destino para a tarefas-inbox dele mesmo, para fechar sozinha."},
    {"regra": 19, "chave_regra": "R-19b", "sistema": "design", "nome": "R-19b Aprovar primeira peça", "evento": "primeira_peca.registrada", "tipo": "aprovar_primeira_peca", "titulo_modelo": "Aprovar primeira peça: {item_nome} (pedido {pedido_numero})", "time_id": "criacao", "quadro": "criacao", "responsavel": {"tipo": "papel", "papel": "coordenador_criacao"}, "chave_negocio": "primeira_peca:{primeira_peca_id}", "conclusao": "manual", "prioridade": "high", "sla_horas_uteis": 4, "evento_conclusao": "primeira_peca.decidida", "condicao_conclusao": {"campo": "aprovador", "op": "eq", "valor": "design"}, "antes_de_ligar": "A decisão da criação sai do próprio Design: destino para a tarefas-inbox dele mesmo, para fechar sozinha."},
    {"regra": 19, "chave_regra": "R-19c", "sistema": "champions", "nome": "R-19c Colher aprovação do cliente na primeira peça", "evento": "primeira_peca.registrada", "tipo": "aprovar_primeira_peca_cliente", "titulo_modelo": "Enviar a primeira peça ao cliente e colher a aprovação: {item_nome} (pedido {pedido_numero})", "time_id": "comercial", "quadro": "pedidos", "responsavel": {"tipo": "campo", "campo": "dp_colaborador_id"}, "chave_negocio": "primeira_peca:{primeira_peca_id}", "conclusao": "manual", "prioridade": "high", "sla_horas_uteis": 4, "condicao": {"campo": "exige_cliente", "op": "eq", "valor": true}, "evento_conclusao": "primeira_peca.decidida", "condicao_conclusao": {"campo": "aprovador", "op": "eq", "valor": "cliente"}, "antes_de_ligar": "A resposta do cliente é registrada no próprio Champions: destino para a tarefas-inbox dele mesmo, para fechar sozinha."},
    {"regra": 20, "chave_regra": "R-20", "sistema": "loggi", "nome": "R-20 Planejar coleta", "evento": "compra.coleta_autorizada", "tipo": "planejar_coleta", "titulo_modelo": "Planejar coleta da compra {compra_numero}", "time_id": "logistica", "quadro": "logistica", "responsavel": {"tipo": "fila"}, "chave_negocio": "compra:{supply_pedido_compra_id}", "conclusao": "manual", "prioridade": "medium", "sla_horas_uteis": 4, "descricao_modelo": "Volumes: {volumes}. Peso: {peso_kg} kg. Disponível a partir de {disponivel_a_partir_de}."},
    {"regra": 21, "chave_regra": "R-21", "sistema": "estoki", "nome": "R-21 Receber e conferir volumes", "evento": "coleta.realizada", "tipo": "recebimento", "titulo_modelo": "Receber e conferir os volumes da compra {compra_numero}", "time_id": "estoque", "quadro": "recebimento", "responsavel": {"tipo": "fila"}, "chave_negocio": "compra:{supply_pedido_compra_id}:coleta:{loggi_coleta_id}", "conclusao": "manual", "prioridade": "high", "sla_horas_uteis": 4, "checklist_modelo": [{"item": "Aceitar a remessa em até 15 minutos da chegada", "obrigatorio": true}, {"item": "Contar volumes e quantidades", "obrigatorio": true}, {"item": "Registrar divergência com foto, se houver", "obrigatorio": false}]},
    {"regra": 22, "chave_regra": "R-22", "sistema": "supply", "nome": "R-22 Comunicar OCF ao fornecedor", "evento": "ocorrencia.aberta", "tipo": "reclamar_fornecedor", "titulo_modelo": "Comunicar OCF ao fornecedor: compra {compra_numero}", "time_id": "compras", "quadro": "compras", "responsavel": {"tipo": "campo", "campo": "comprador_colaborador_id"}, "chave_negocio": "ocorrencia:{ocorrencia_id}", "conclusao": "manual", "prioridade": "high", "sla_horas_uteis": 4, "descricao_modelo": "Motivo: {motivo}. Quantidade divergente: {quantidade_divergente}."},
    {"regra": 23, "chave_regra": "R-23", "sistema": "estoki", "nome": "R-23 Triar e fazer o controle de qualidade", "evento": "recebimento.conferido", "tipo": "triagem", "titulo_modelo": "Triar a compra {compra_numero}", "time_id": "estoque", "quadro": "triagem", "responsavel": {"tipo": "fila"}, "chave_negocio": "recebimento:{estoki_recebimento_id}", "conclusao": "manual", "prioridade": "medium", "sla_horas_uteis": 8, "antes_de_ligar": "O próprio Estoki publica recebimento.conferido: destino para a tarefas-inbox dele mesmo."},
    {"regra": 25, "chave_regra": "R-25", "sistema": "fast", "nome": "R-25 Agendar gravação", "evento": "triagem.ok", "tipo": "agendar_gravacao", "titulo_modelo": "Agendar gravação (máquina e horário): {item_nome} (pedido {pedido_numero})", "time_id": "gravacao", "quadro": "gravacao", "responsavel": {"tipo": "papel", "papel": "coordenador_gravacao"}, "chave_negocio": "pedido:{champions_pedido_id}:item:{champions_item_id}", "conclusao": "manual", "prioridade": "medium", "prazo_dias_uteis": 1},
    {"regra": 26, "chave_regra": "R-26", "sistema": "fast", "nome": "R-26 Manusear, embalar e montar kit", "evento": "gravacao.concluida", "tipo": "manusear", "titulo_modelo": "Manusear, embalar e montar kit: {item_nome} (pedido {pedido_numero})", "time_id": "manuseio", "quadro": "manuseio", "responsavel": {"tipo": "fila"}, "chave_negocio": "ordem:{fast_ordem_id}", "conclusao": "manual", "prioridade": "medium", "sla_horas_uteis": 8, "evento_conclusao": "manuseio.concluido", "checklist_modelo": [{"item": "Conferir quantidade e gravação", "obrigatorio": true}, {"item": "Embalar conforme o pedido", "obrigatorio": true}, {"item": "Identificar as caixas", "obrigatorio": true}], "antes_de_ligar": "O próprio Fast publica os dois avisos: destino para a tarefas-inbox dele mesmo."},
    {"regra": 27, "chave_regra": "R-27a", "sistema": "loggi", "nome": "R-27a Programar a expedição", "evento": "manuseio.concluido", "tipo": "programar_expedicao", "titulo_modelo": "Programar a expedição (frete, coleta e romaneio): pedido {pedido_numero}", "time_id": "logistica", "quadro": "logistica", "responsavel": {"tipo": "fila"}, "chave_negocio": "pedido:{champions_pedido_id}", "conclusao": "manual", "prioridade": "medium", "prazo_horas_corridas": 24, "antes_de_ligar": "O Loggi ainda não é destino de manuseio.concluido no registro do Fast: cadastrar o destino."},
    {"regra": 27, "chave_regra": "R-27b", "sistema": "estoki", "nome": "R-27b Conferir pedido completo e separar volumes", "evento": "manuseio.concluido", "tipo": "conferir_expedicao", "titulo_modelo": "Conferir pedido completo e separar volumes: pedido {pedido_numero}", "time_id": "estoque", "quadro": "expedicao", "responsavel": {"tipo": "fila"}, "chave_negocio": "pedido:{champions_pedido_id}", "conclusao": "manual", "prioridade": "medium", "prazo_horas_corridas": 24, "evento_conclusao": "pedido.completo", "antes_de_ligar": "Fecha com pedido.completo, que sai do próprio Estoki: destino para a tarefas-inbox dele mesmo."},
    {"regra": 28, "chave_regra": "R-28", "sistema": "finance", "nome": "R-28 Faturar e emitir NF", "evento": "pedido.completo", "tipo": "faturar_nf", "titulo_modelo": "Faturar e emitir NF: pedido {pedido_numero}", "time_id": "financeiro", "quadro": "faturamento", "responsavel": {"tipo": "fila"}, "chave_negocio": "pedido:{champions_pedido_id}:remessa:{remessa_id}", "conclusao": "por_evento", "prioridade": "high", "prazo_dias_uteis": 0, "descricao_modelo": "Sem nota autorizada a expedição não sai.", "evento_conclusao": "nf.autorizada", "antes_de_ligar": "Só fecha com nf.autorizada levando a mesma remessa_id, e ninguém fecha à mão: ligar depois de o Finance publicar a nota para a própria tarefas-inbox."},
    {"regra": 29, "chave_regra": "R-29a", "sistema": "estoki", "nome": "R-29a Despachar pedido", "evento": "nf.autorizada", "tipo": "despachar", "titulo_modelo": "Despachar pedido {pedido_numero} (NF {numero})", "time_id": "estoque", "quadro": "expedicao", "responsavel": {"tipo": "fila"}, "chave_negocio": "nf:{finance_nf_id}", "conclusao": "manual", "prioridade": "high", "prazo_campo": "despacho_limite", "prazo_horas_corridas": 24, "descricao_modelo": "Prazo: data-limite de despacho; sem ela, 24 horas."},
    {"regra": 29, "chave_regra": "R-29b", "sistema": "loggi", "nome": "R-29b Contratar e acompanhar transporte", "evento": "nf.autorizada", "tipo": "contratar_transporte", "titulo_modelo": "Contratar e acompanhar o transporte: pedido {pedido_numero} (NF {numero})", "time_id": "logistica", "quadro": "logistica", "responsavel": {"tipo": "fila"}, "chave_negocio": "nf:{finance_nf_id}", "conclusao": "manual", "prioridade": "high", "prazo_campo": "despacho_limite", "prazo_horas_corridas": 24, "descricao_modelo": "Prazo: data-limite de despacho; sem ela, 24 horas."},
    {"regra": 30, "chave_regra": "R-30a", "sistema": "champions", "nome": "R-30a Pós-venda", "evento": "pedido.entregue", "tipo": "pos_venda", "titulo_modelo": "Pós-venda: confirmar a entrega e pedir a avaliação (pedido {pedido_numero})", "time_id": "comercial", "quadro": "pedidos", "responsavel": {"tipo": "carteira"}, "chave_negocio": "pedido:{champions_pedido_id}:remessa:{remessa_id}", "conclusao": "manual", "prioridade": "medium", "sla_horas_uteis": 3, "descricao_modelo": "Vale para qualquer entrega: pedido, amostra ou parcial.", "antes_de_ligar": "Vendedor vem da carteira do Singu: ligar singu.carteira.transferida antes, senão cai na fila."},
    {"regra": 30, "chave_regra": "R-30b", "sistema": "finance", "nome": "R-30b Enviar NF de venda e boleto", "evento": "pedido.entregue", "tipo": "enviar_nf_boleto", "titulo_modelo": "Enviar NF de venda e boleto: pedido {pedido_numero}", "time_id": "financeiro", "quadro": "faturamento", "responsavel": {"tipo": "fila"}, "chave_negocio": "pedido:{champions_pedido_id}:remessa:{remessa_id}", "conclusao": "manual", "prioridade": "medium", "prazo_dias_uteis": 1},
    {"regra": 31, "chave_regra": "R-31", "sistema": "finance", "nome": "R-31 Cobrar boleto", "evento": "aviso.financeiro.boleto", "tipo": "cobrar_boleto", "titulo_modelo": "Cobrar boleto {numero}: {cliente_nome}", "time_id": "financeiro", "quadro": "contas-a-receber", "responsavel": {"tipo": "fila"}, "chave_negocio": "titulo:{finance_titulo_id}", "conclusao": "manual", "prioridade": "medium", "prazo_campo": "vencimento", "evento_conclusao": "titulo.pago", "condicao_conclusao": {"campo": "quitado", "op": "eq", "valor": true}, "antes_de_ligar": "O próprio Finance publica os dois avisos: destino para a tarefas-inbox dele mesmo."}
  ]$semente$::jsonb) with ordinality as r(regra, ord)
   where p_sistema is null or r.regra->>'sistema' = lower(btrim(p_sistema))
   order by r.ord;
$$;

-- Grava as regras do sistema, sempre DESLIGADAS. Pula a que já existe: a mesma
-- chave_regra ou, na regra escrita à mão antes da semente (sem chave), o mesmo número
-- (R-nn) para o mesmo evento. Quadro pelo slug; o time vem do quadro, quando há.
create or replace function public.tarefas_regras_semear(p_sistema text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sis     text := lower(btrim(coalesce(p_sistema, '')));
  s         jsonb;
  v_quadro  public.tarefa_quadros%rowtype;
  v_coluna  uuid;
  v_criadas text[] := '{}';
  v_havia   text[] := '{}';
  v_sem_quadro text[] := '{}';
begin
  if not exists (select 1 from public.tarefas_regras_semente(v_sis)) then
    raise exception 'sistema_sem_regra_na_semente: %', p_sistema using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('promo_tarefas:semente:' || v_sis, 0));
  for s in select x from public.tarefas_regras_semente(v_sis) as x loop
    if exists (select 1 from public.regras_tarefa r
                where r.sistema = v_sis
                  and (r.chave_regra = s->>'chave_regra'
                       or (r.chave_regra is null and r.evento = s->>'evento'
                           and starts_with(r.nome, 'R-' || lpad(s->>'regra', 2, '0') || ' ')))) then
      v_havia := v_havia || (s->>'chave_regra');
      continue;
    end if;
    v_quadro := null;
    v_coluna := null;
    select q.* into v_quadro from public.tarefa_quadros q
     where q.sistema = v_sis and q.slug = s->>'quadro' and q.ativo;
    if v_quadro.id is null then
      v_sem_quadro := v_sem_quadro || (s->>'chave_regra');
    else
      select c.id into v_coluna from public.tarefa_colunas c
       where c.quadro_id = v_quadro.id and c.ativo and c.status in ('todo', 'backlog')
       order by (c.nome = s->>'coluna') desc nulls last, (c.status = 'todo') desc, c.posicao, c.id
       limit 1;
    end if;
    insert into public.regras_tarefa (
      sistema, chave_regra, nome, evento, condicao, tipo, titulo_modelo, descricao_modelo, time_id, quadro_id, coluna_id,
      responsavel, sla_horas_uteis, prazo_dias_uteis, prazo_horas_corridas, prazo_campo, checklist_modelo, chave_negocio,
      conclusao, evento_conclusao, condicao_conclusao, para_cada, prioridade, ativa)
    values (
      v_sis, s->>'chave_regra', s->>'nome', s->>'evento',
      -- Folha sozinha vira grupo: é o formato que o check da tabela aceita.
      case when s->'condicao' ? 'campo' then jsonb_build_array(s->'condicao') else coalesce(s->'condicao', '[]'::jsonb) end,
      s->>'tipo', s->>'titulo_modelo', s->>'descricao_modelo', coalesce(v_quadro.time_id, s->>'time_id'), v_quadro.id, v_coluna,
      s->'responsavel', (s->>'sla_horas_uteis')::numeric, (s->>'prazo_dias_uteis')::integer, (s->>'prazo_horas_corridas')::numeric,
      s->>'prazo_campo', coalesce(s->'checklist_modelo', '[]'::jsonb), s->>'chave_negocio',
      s->>'conclusao', s->>'evento_conclusao',
      case when s->'condicao_conclusao' ? 'campo' then jsonb_build_array(s->'condicao_conclusao') else coalesce(s->'condicao_conclusao', '[]'::jsonb) end,
      s->>'para_cada', s->>'prioridade', false);
    v_criadas := v_criadas || (s->>'chave_regra');
  end loop;
  return jsonb_build_object('sistema', v_sis, 'criadas_desligadas', to_jsonb(v_criadas), 'ja_existiam', to_jsonb(v_havia),
                            'sem_quadro', to_jsonb(v_sem_quadro));
end;
$$;

-- Liga (ou desliga) as regras da semente pelo código, só as informadas. Devolve quantas mudaram.
create or replace function public.tarefas_regras_ligar(p_sistema text, p_chaves text[], p_ligar boolean default true)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  if coalesce(cardinality(p_chaves), 0) = 0 then
    raise exception 'chaves_obrigatorias' using errcode = '22023',
      hint = 'diga quais: tarefas_regras_ligar(''supply'', array[''R-20''])';
  end if;
  update public.regras_tarefa r set ativa = p_ligar, atualizado_em = now()
   where r.sistema = lower(btrim(p_sistema)) and r.chave_regra = any (p_chaves) and r.ativa is distinct from p_ligar;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke all on function public.tarefas_regras_semente(text) from public, anon, authenticated;
revoke all on function public.tarefas_regras_semear(text) from public, anon, authenticated;
revoke all on function public.tarefas_regras_ligar(text, text[], boolean) from public, anon, authenticated;
grant execute on function public.tarefas_regras_semente(text) to service_role;
grant execute on function public.tarefas_regras_semear(text) to service_role;
grant execute on function public.tarefas_regras_ligar(text, text[], boolean) to service_role;

-- #############################################################################
-- E. Acrescimos do Zapp
-- #############################################################################

-- E.1 Espelho de colaboradores: o que `external_sync_colaborador` grava e producao nao tem.
-- As 19 linhas atuais (cadastro por projeto) ficam como estao, com dp_colaborador_id nulo.
alter table public.external_collaborators add column if not exists dp_colaborador_id text;
alter table public.external_collaborators add column if not exists source text;
alter table public.external_collaborators add column if not exists synced_at timestamptz;
-- Hora do fato no DP (`dados.atualizado_em`): aviso atrasado nao desfaz o mais novo.
alter table public.external_collaborators add column if not exists dp_atualizado_em timestamptz;

do $$
declare
  v_regra text;
begin
  -- Banco no formato antigo exige `project`; a linha que vem do DP nao tem projeto. A regra
  -- de producao aceita so quatro nomes: entra o quinto, e os quatro continuam.
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'external_collaborators'
                and column_name = 'project') then
    select pg_catalog.pg_get_constraintdef(c.oid) into v_regra
      from pg_catalog.pg_constraint c
     where c.conrelid = 'public.external_collaborators'::regclass
       and c.conname = 'external_collaborators_project_check';
    if v_regra is not null and position('departamento_pessoal' in v_regra) = 0 then
      if (select count(*) from regexp_matches(v_regra, '''[a-z_]+''::text', 'g')) <> 4
         or v_regra !~ 'promo_gifts' or v_regra !~ 'promo_champions'
         or v_regra !~ 'promo_zapp' or v_regra !~ 'promo_supply' then
        raise exception 'external_collaborators_project_check mudou (%): rever a lista antes de trocar', v_regra;
      end if;
      alter table public.external_collaborators drop constraint external_collaborators_project_check;
      alter table public.external_collaborators add constraint external_collaborators_project_check
        check (project in ('promo_gifts', 'promo_champions', 'promo_zapp', 'promo_supply', 'departamento_pessoal'));
    end if;
    alter table public.external_collaborators alter column project set default 'departamento_pessoal';
    -- E-mail unico so entre os ativos: quem saiu guarda a sua linha, e quem foi recontratado
    -- (ficha nova no DP, mesmo e-mail) entra com a dele.
    alter table public.external_collaborators drop constraint if exists external_collaborators_project_email_key;
    create unique index if not exists external_collaborators_email_ativo_key
      on public.external_collaborators (project, lower(email)) where active;
  else
    drop index if exists public.external_collaborators_email_key;
    create unique index if not exists external_collaborators_email_ativo_key
      on public.external_collaborators (lower(email)) where active;
  end if;
  -- Alvo do `on conflict (dp_colaborador_id)`. Nulo pode repetir.
  if not exists (
    select 1
      from pg_catalog.pg_index i
     where i.indrelid = 'public.external_collaborators'::regclass
       and i.indisunique and i.indpred is null and i.indnkeyatts = 1
       and pg_catalog.pg_get_indexdef(i.indexrelid, 1, true) = 'dp_colaborador_id'
  ) then
    create unique index external_collaborators_dp_id_key
      on public.external_collaborators (dp_colaborador_id);
  end if;
end;
$$;

-- E.1b Espelho. `p_active` nulo = o aviso nao disse: fica como esta (linha nova nasce ativa).
-- Dois ATIVOS com o mesmo e-mail e erro de cadastro e sobe: antes virava aviso no log, o evento
-- contava como tratado e a pessoa nunca entrava.
create or replace function public.external_sync_colaborador(
  p_dp_colaborador_id text, p_email text, p_full_name text, p_phone_e164 text, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fone text;
begin
  if p_dp_colaborador_id is null or length(btrim(p_dp_colaborador_id)) = 0 then
    return;
  end if;
  if p_email is null or length(btrim(p_email)) = 0 then
    return;
  end if;

  -- Regra do dono do dado: sem telefone o destinatario e pulado, nunca inferido
  -- do e-mail. 10/11 digitos (DDD + numero) recebem o DDI 55; fora de 12..15 fica nulo.
  v_fone := nullif(regexp_replace(coalesce(p_phone_e164, ''), '[^0-9]', '', 'g'), '');
  if v_fone is not null and length(v_fone) in (10, 11) then
    v_fone := '55' || v_fone;
  end if;
  if v_fone is not null and v_fone !~ '^[0-9]{12,15}$' then
    v_fone := null;
  end if;

  insert into public.external_collaborators as c
    (dp_colaborador_id, email, full_name, phone_e164, active, source, synced_at, updated_at)
  values
    (btrim(p_dp_colaborador_id), lower(btrim(p_email)), p_full_name, v_fone,
     coalesce(p_active, true), 'departamento_pessoal', now(), now())
  on conflict (dp_colaborador_id) do update set
    email      = excluded.email,
    full_name  = coalesce(excluded.full_name, c.full_name),
    -- telefone nunca e apagado por evento que veio sem ele
    phone_e164 = coalesce(excluded.phone_e164, c.phone_e164),
    active     = coalesce(p_active, c.active),
    synced_at  = now(),
    updated_at = now();
exception when unique_violation then
  raise exception 'espelho_email_em_uso: outro colaborador ativo tem o mesmo e-mail (dp=%)', btrim(p_dp_colaborador_id)
    using errcode = '23505';
end;
$$;
revoke all on function public.external_sync_colaborador(text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.external_sync_colaborador(text, text, text, text, boolean) to service_role;

-- O que diz se a pessoa esta ativa e `dados.ativo`, nao o nome do aviso: ficha de desligado
-- editada depois chega como colaborador.atualizado com ativo = false.
create or replace function public.eventos_aplicar_efeito_colaborador(p_tipo text, p_ids jsonb, p_dados jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids    jsonb := coalesce(p_ids, '{}'::jsonb);
  v_dados  jsonb := coalesce(p_dados, '{}'::jsonb);
  v_dp     text := nullif(btrim(coalesce(v_ids ->> 'dp_colaborador_id', v_dados ->> 'colaborador_id', '')), '');
  v_email  text := nullif(btrim(coalesce(v_dados ->> 'email_corporativo', '')), '');
  v_em     timestamptz := nullif(btrim(coalesce(v_dados ->> 'atualizado_em', '')), '')::timestamptz;
  v_ativo  boolean;
  v_ultimo timestamptz;
begin
  if p_tipo not in ('colaborador.criado', 'colaborador.atualizado', 'colaborador.desligado') or v_dp is null then
    return;
  end if;
  v_ativo := case when p_tipo = 'colaborador.desligado' then false else (v_dados ->> 'ativo')::boolean end;

  select c.dp_atualizado_em into v_ultimo
    from public.external_collaborators c where c.dp_colaborador_id = v_dp for update;
  if v_em < v_ultimo then
    return;
  end if;

  if v_email is null then
    -- Sem e-mail corporativo nao ha linha nova; quem ja esta no espelho ainda e desligado.
    update public.external_collaborators
       set active = coalesce(v_ativo, active), synced_at = now(), updated_at = now()
     where dp_colaborador_id = v_dp;
  else
    perform public.external_sync_colaborador(
      v_dp, v_email,
      coalesce(nullif(btrim(coalesce(v_dados ->> 'nome_social', '')), ''),
               nullif(btrim(coalesce(v_dados ->> 'nome', '')), '')),
      coalesce(v_dados ->> 'telefone', v_dados ->> 'phone', v_dados ->> 'whatsapp',
               v_dados ->> 'celular', v_dados ->> 'telefone_celular'),
      v_ativo);
  end if;
  update public.external_collaborators set dp_atualizado_em = v_em
   where dp_colaborador_id = v_dp and v_em is not null;
end;
$$;
revoke all on function public.eventos_aplicar_efeito_colaborador(text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.eventos_aplicar_efeito_colaborador(text, jsonb, jsonb) to service_role;

-- E.1c Funcoes de acesso: so quem entrou e o servidor executam.
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure::text as assinatura
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef
       and p.proname in ('acesso_auditar', 'acesso_chefe_id', 'acesso_meu_colaborador_id', 'acesso_meu_time_id',
                         'acesso_meus_papeis', 'acesso_minha_conta_id', 'acesso_pode', 'acesso_tem_papel')
       and pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
  loop
    execute 'revoke execute on function ' || r.assinatura || ' from public, anon';
  end loop;
end;
$$;

-- E.1d De-para de departamentos: o bloco C revoga tudo e devolve so leitura. A escrita do
-- administrador (20261227050000, tela em Configuracoes > Tarefas) continua valendo. E ele passa
-- a LER: a policy do modelo so mostra a quem tem ficha no DP ligada ao login, e sem enxergar a
-- linha alterar e apagar nao achavam nada e nao davam erro.
do $$
begin
  if exists (select 1 from pg_catalog.pg_policies
              where schemaname = 'public' and tablename = 'tarefa_times_dp'
                and policyname = 'tarefa_times_dp_admin_inserir') then
    grant insert, update, delete on public.tarefa_times_dp to authenticated;
    drop policy if exists tarefa_times_dp_admin_ler on public.tarefa_times_dp;
    create policy tarefa_times_dp_admin_ler on public.tarefa_times_dp
      for select to authenticated using (public.is_admin_or_supervisor((select auth.uid())));
  end if;
end;
$$;

-- E.2 Tratador unico da inbox do Zapp (contrato do kit desde a 0.20.4).
-- Faz o que os dois gatilhos faziam (espelho do colaborador e venda do Talk X) e repassa TODO
-- evento ao kit de tarefas. Cada efeito em seu bloco: um que falha nao desfaz os outros. A falha
-- volta em `falhas`; `evento_inbox_processar` (0.23.3) grava em `evento_inbox_erros` e o evento
-- fica aberto para nova tentativa. Todos os efeitos podem repetir: o espelho grava por pessoa,
-- a venda por pedido, e o kit responde "repetido".
-- Ordem: o acesso sai primeiro e nao depende de mais nada.
create or replace function public.eventos_tratador_do_sistema(p_evento_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  i         public.evento_inbox%rowtype;
  v_ids     jsonb;
  v_dados   jsonb;
  v_falhas  jsonb := '[]'::jsonb;
  v_ret     jsonb;
  v_pessoa  boolean;
  v_proprio boolean;
begin
  select * into i from public.evento_inbox where evento_id = p_evento_id;
  if not found then
    return null;
  end if;
  v_ids     := coalesce(i.ids, '{}'::jsonb);
  v_dados   := coalesce(i.dados, '{}'::jsonb);
  v_pessoa  := i.tipo in ('colaborador.criado', 'colaborador.atualizado', 'colaborador.desligado');
  v_proprio := v_pessoa or i.tipo = 'pedido.formalizado';

  if v_pessoa then
    begin
      perform public.tarefas_tirar_acesso(i.tipo, i.evento_id, v_ids || v_dados);
    exception when others then
      v_falhas := v_falhas || jsonb_build_object('efeito', 'tirar_acesso', 'erro', left(sqlerrm, 500));
    end;
  end if;

  if not v_proprio then
    -- Sem efeito do Zapp para proteger: a falha do kit sobe como sempre (acesso.* e tudo ou nada).
    return public.tarefas_processar_evento(i.evento_id, i.tipo, i.origem, v_ids || v_dados);
  end if;

  begin
    v_ret := public.tarefas_processar_evento(i.evento_id, i.tipo, i.origem, v_ids || v_dados);
  exception when others then
    v_falhas := v_falhas || jsonb_build_object('efeito', 'tarefas', 'erro', left(sqlerrm, 500));
  end;

  begin
    if v_pessoa then
      perform public.eventos_aplicar_efeito_colaborador(i.tipo, v_ids, v_dados);
    else
      perform public.eventos_aplicar_efeito_pedido_formalizado(
        i.tipo,
        v_ids || jsonb_build_object('champions_pedido_id',
          coalesce(v_ids ->> 'champions_pedido_id', v_dados ->> 'champions_pedido_id')),
        v_dados || jsonb_build_object('evento_id', i.evento_id::text)
      );
    end if;
  exception when others then
    v_falhas := v_falhas || jsonb_build_object(
      'efeito', case when v_pessoa then 'espelho_colaborador' else 'venda_talkx' end, 'erro', left(sqlerrm, 500));
  end;

  -- O Zapp tratou: nao e "sem tratador", mesmo sem regra de tarefa para o tipo.
  v_ret := coalesce(v_ret, '{}'::jsonb) - 'sem_tratador';
  if jsonb_array_length(v_falhas) > 0 then
    v_ret := v_ret || jsonb_build_object('falhas', v_falhas);
  end if;
  return v_ret;
end;
$$;
revoke all on function public.eventos_tratador_do_sistema(uuid) from public, anon, authenticated;
grant execute on function public.eventos_tratador_do_sistema(uuid) to service_role;

-- E.3 Os dois gatilhos antigos saem: com eles, o mesmo evento seria tratado duas vezes e
-- a falha continuaria escondida. As funcoes ficam no banco para a volta.
drop trigger if exists evento_inbox_colaborador on public.evento_inbox;
drop trigger if exists evento_inbox_pedido_formalizado on public.evento_inbox;

do $$
begin
  if to_regprocedure('public.evento_inbox_efeito_colaborador()') is not null then
    comment on function public.evento_inbox_efeito_colaborador() is
      'Substituida por eventos_tratador_do_sistema (kit 0.23.1). Mantida sem gatilho para a volta.';
  end if;
  if to_regprocedure('public.evento_inbox_efeito_pedido_formalizado()') is not null then
    comment on function public.evento_inbox_efeito_pedido_formalizado() is
      'Substituida por eventos_tratador_do_sistema (kit 0.23.1). Mantida sem gatilho para a volta.';
  end if;
end;
$$;
