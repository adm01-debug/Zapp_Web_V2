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
  chefe_id        uuid,                                   -- pessoa do chefe (DP); FK no bloco 2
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
-- A conta do login tem de ser a PK que o PostgREST/RLS espera (`id`); alem disso a
-- FK do chefe precisa de um unico dono. `user_id` cobre os dois: e unico e e a
-- conta. `auth_user_id` continua sendo o nome do desenho do E031.
create unique index if not exists acesso_usuario_conta_uidx
  on public.acesso_usuario (coalesce(user_id, auth_user_id))
  where coalesce(user_id, auth_user_id) is not null;
-- Uma pessoa = uma linha. Sem isto, dois UPDATE do DP criam duas linhas da mesma
-- pessoa e a permissao passa a depender da ordem da consulta.

-- FK do chefe: aponta para a PESSOA (`colaborador_id`), nao para a conta. E o que
-- o DP entrega no evento `colaborador.atualizado` (o chefe de alguem sempre foi id de
-- colaborador) e o que `tarefas_pode` / `tarefas_pode_mudar_prazo` comparam. A conta
-- do chefe se resolve por `acesso_usuario.user_id where colaborador_id = chefe_id`.
-- A FK e NOT VALID + validacao separada: banco antigo pode ter chefe apontando para
-- pessoa que ainda nao tem linha aqui, e isso nao pode derrubar a aplicacao do modelo.
do $$
begin
  if to_regclass('public.acesso_usuario') is null then
    return;
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'acesso_usuario'
                    and column_name in ('chefe_id', 'colaborador_id')
                  having count(*) = 2) then
    return;
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.acesso_usuario'::regclass
                    and conname = 'acesso_usuario_chefe_fk') then
    alter table public.acesso_usuario
      add constraint acesso_usuario_chefe_fk
      foreign key (chefe_id) references public.acesso_usuario (colaborador_id)
      not valid;
  end if;
end
$$;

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
