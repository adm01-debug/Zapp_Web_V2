-- =============================================================================
-- promo-tarefas — CHAVES MESTRAS, migration-MODELO (E039)
--
-- O problema medido (11/12/2026, por MCP nos bancos): Promo Finance V2 e Promo
-- Supply V2 têm ZERO colunas `singu_*`, e o Finance tem DUAS colunas de CNPJ na
-- mesma tabela (`clientes.cnpj_cpf` com 12 linhas e `clientes.cpf_cnpj` vazia).
-- Cada sistema inventou a própria chave, ou nenhuma — e o que amarra 10 sistemas
-- hoje é o id do Bitrix24, que vai ser desligado.
--
-- Este modelo não adivinha o nome das tabelas de cada sistema. Ele traz:
--   1. `chave_mestra_registro` — o catálogo das 9 chaves do dono (quem é dono de
--      cada entidade, que coluna leva a chave, de que tipo, com que comentário);
--   2. `chave_mestra_alvo` — cada sistema DECLARA qual tabela sua é cliente,
--      fornecedor, transportadora, produto, variante, técnica, contato ou
--      colaborador. É a única parte que muda de repo para repo;
--   3. `chaves_mestras_aplicar()` — cria coluna + índice + comentário de cada
--      alvo declarado, idempotente (roda de novo sem efeito);
--   4. `vw_chaves_sem_dono` — uma linha por tabela declarada com a contagem de
--      registros sem a chave do dono. É o relatório que diz o tamanho do rombo
--      antes de qualquer migração de dado.
--
-- Nada aqui apaga ou altera dado existente: só adiciona coluna nula e índice.
--
-- Como o sistema adota (na PR de adoção de cada repo):
--   insert into chave_mestra_alvo (tabela, entidade) values ('public.clientes','cliente');
--   select * from chaves_mestras_aplicar();
--   select * from vw_chaves_sem_dono;
-- =============================================================================

create table if not exists public.chave_mestra_registro (
  entidade    text primary key,
  coluna      text        not null,
  tipo        text        not null,
  dono        text        not null,
  comentario  text        not null,
  criado_em   timestamptz not null default now()
);

comment on table public.chave_mestra_registro is
  'Catálogo das chaves do dono (E039). Uma linha por entidade do ecossistema: qual coluna leva a chave, de que tipo e de qual sistema-dono.';

insert into public.chave_mestra_registro (entidade, coluna, tipo, dono, comentario) values
  ('empresa',         'singu_empresa_id',         'uuid', 'Singu',  'Chave do dono: id da empresa no Singu (cadastro mestre de empresas).'),
  ('contato',         'singu_contato_id',         'uuid', 'Singu',  'Chave do dono: id do contato no Singu.'),
  ('fornecedor',      'singu_fornecedor_id',      'uuid', 'Singu',  'Chave do dono: id do fornecedor no Singu.'),
  ('transportadora',  'singu_transportadora_id',  'uuid', 'Singu',  'Chave do dono: id da transportadora no Singu.'),
  ('cliente',         'cnpj',                     'text', 'Singu',  'Chave do dono: CNPJ alfanumérico de 14 posições (IN RFB 2.229/2024). NUNCA apagar os nao-digitos ao gravar: a letra faz parte da chave.'),
  ('produto',         'gifts_produto_id',         'uuid', 'Gifts',  'Chave do dono: id do produto no Gifts (catálogo mestre).'),
  ('variante',        'gifts_variante_id',        'uuid', 'Gifts',  'Chave do dono: id da variante no Gifts.'),
  ('tecnica',         'gifts_tecnica_id',         'uuid', 'Gifts',  'Chave do dono: id da técnica de personalização no Gifts.'),
  ('colaborador',     'dp_colaborador_id',        'uuid', 'DP V3',  'Chave do dono: id do colaborador no Departamento Pessoal V3. Identidade de pessoa em todos os sistemas.')
on conflict (entidade) do update
  set coluna = excluded.coluna,
      tipo = excluded.tipo,
      dono = excluded.dono,
      comentario = excluded.comentario;

create table if not exists public.chave_mestra_alvo (
  tabela     text primary key,
  entidade   text        not null references public.chave_mestra_registro (entidade),
  criado_em  timestamptz not null default now(),
  constraint chave_mestra_alvo_tabela_qualificada check (tabela ~ '^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$')
);

<<<<<<< HEAD
create index if not exists chave_mestra_alvo_entidade_idx on public.chave_mestra_alvo (entidade);

=======
>>>>>>> origin/main
comment on table public.chave_mestra_alvo is
  'Declaração deste sistema (E039): qual tabela local é qual entidade do ecossistema. Só esta tabela muda de repo para repo.';

-- Cria coluna + índice + comentário de cada alvo declarado. Idempotente.
create or replace function public.chaves_mestras_aplicar()
returns table (tabela text, coluna text, acao text)
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  alvo record;
  indice text;
  existe boolean;
begin
  for alvo in
    select a.tabela, r.coluna, r.tipo, r.comentario
      from public.chave_mestra_alvo a
      join public.chave_mestra_registro r on r.entidade = a.entidade
     order by a.tabela
  loop
    if to_regclass(alvo.tabela) is null then
      return query select alvo.tabela, alvo.coluna, 'tabela_inexistente'::text;
      continue;
    end if;

    select exists (
      select 1 from pg_attribute
       where attrelid = to_regclass(alvo.tabela)
         and attname = alvo.coluna
         and attnum > 0
         and not attisdropped
    ) into existe;

    if existe then
      return query select alvo.tabela, alvo.coluna, 'ja_existia'::text;
    else
      execute format('alter table %s add column %I %s', alvo.tabela, alvo.coluna, alvo.tipo);
      return query select alvo.tabela, alvo.coluna, 'coluna_criada'::text;
    end if;

    indice := format('ix_%s_%s', replace(alvo.tabela, '.', '_'), alvo.coluna);
    execute format('create index if not exists %I on %s (%I)', indice, alvo.tabela, alvo.coluna);
    execute format('comment on column %s.%I is %L', alvo.tabela, alvo.coluna, alvo.comentario);
  end loop;
end;
$$;

comment on function public.chaves_mestras_aplicar() is
  'E039: para cada alvo declarado em chave_mestra_alvo, garante coluna da chave do dono, índice e comentário. Não altera dado.';

-- Quantos registros de cada tabela declarada estão sem a chave do dono.
create or replace function public.chaves_sem_dono()
returns table (tabela text, entidade text, coluna text, dono text, sem_chave bigint, total bigint)
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  alvo record;
  faltam bigint;
  tudo bigint;
begin
  for alvo in
    select a.tabela, a.entidade, r.coluna, r.dono
      from public.chave_mestra_alvo a
      join public.chave_mestra_registro r on r.entidade = a.entidade
     order by a.tabela
  loop
    if to_regclass(alvo.tabela) is null then
      continue;
    end if;
    if not exists (
      select 1 from pg_attribute
       where attrelid = to_regclass(alvo.tabela)
         and attname = alvo.coluna
         and attnum > 0
         and not attisdropped
    ) then
      continue;
    end if;
    execute format('select count(*) filter (where %I is null), count(*) from %s', alvo.coluna, alvo.tabela)
       into faltam, tudo;
    return query select alvo.tabela, alvo.entidade, alvo.coluna, alvo.dono, faltam, tudo;
  end loop;
end;
$$;

comment on function public.chaves_sem_dono() is
  'E039: uma linha por tabela declarada, com quantos registros estão sem a chave do dono.';

create or replace view public.vw_chaves_sem_dono as
  select tabela, entidade, coluna, dono, sem_chave, total,
         case when total = 0 then 0::numeric
              else round(100.0 * sem_chave / total, 2)
         end as pct_sem_chave
    from public.chaves_sem_dono();

comment on view public.vw_chaves_sem_dono is
  'E039: relatório do rombo de chaves — por tabela declarada, quantos registros não têm a chave do dono.';

-- -----------------------------------------------------------------------------
-- GRANT + RLS + policy: mesmo modelo do kit de eventos — catálogo e relatório
-- são de service_role (edges e gatilhos). O app não lê nem escreve aqui.
-- -----------------------------------------------------------------------------
alter table public.chave_mestra_registro enable row level security;
alter table public.chave_mestra_alvo     enable row level security;
revoke all on public.chave_mestra_registro, public.chave_mestra_alvo from anon, authenticated;
grant all on public.chave_mestra_registro, public.chave_mestra_alvo to service_role;
revoke all on function public.chaves_mestras_aplicar() from public, anon, authenticated;
grant execute on function public.chaves_mestras_aplicar() to service_role;
revoke all on function public.chaves_sem_dono() from public, anon, authenticated;
grant execute on function public.chaves_sem_dono() to service_role;
revoke all on public.vw_chaves_sem_dono from anon, authenticated;
grant select on public.vw_chaves_sem_dono to service_role;
-- Sem policy para anon/authenticated = nenhuma linha (deny por padrão); service_role ignora RLS.
