-- cliente_respondeu_outbox_v1
-- Rollback: drop trigger if exists trg_cliente_respondeu_outbox on public.messages;
--           drop function if exists public.cliente_respondeu_outbox_enfileirar();
--           drop table if exists public.cliente_respondeu_outbox;
--           drop table if exists public.cliente_respondeu_endpoints;
--           drop function if exists public.get_cliente_respondeu_secret(text);
--           SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname='cliente-respondeu-despachar';
--
-- TAREFA do coordenador (mural 2026-12-15 05:12, KIT 0.19.12): o Zapp PASSA A EMITIR
-- `cliente.respondeu` v1 a cada resposta de cliente, para Champions e Gifts PARAREM a
-- cadencia automatica na hora (sem o vendedor clicar). Hoje o evento nao existia: grep
-- de `cliente.respondeu` em src/ e supabase/ dava ZERO antes desta migration.
--
-- POR QUE TRIGGER E NAO CODIGO NA EDGE
--   As respostas de cliente entram por `messages.upsert` do evolution-webhook, que serve
--   Baileys e Cloud API (Meta) pelo MESMO caminho (`handleIncomingMessage`). Um trigger
--   AFTER INSERT em `messages` cobre os dois provedores e qualquer caminho futuro que
--   grave mensagem de contato, sem duplicar regra em cada edge. E o mesmo desenho da
--   `ai_usage_outbox` (fila duravel em tabela + consumidor dedicado): se o consumidor
--   estiver fora do ar, o evento nao se perde.
--
-- CONTRATO v1 (o do mural, lido ao pe da letra):
--   ids: zapp_mensagem_id, zapp_conversa_id, e como OPCIONAIS zapp_conexao_id,
--        singu_empresa_id, singu_contato_id, gifts_orcamento_id;
--   dados: recebido_em, canal;
--   SEM texto, SEM telefone, SEM nome;
--   chave de idempotencia: resposta:{zapp_mensagem_id}.
--   No Zapp a conversa E por contato (`contacts`), entao zapp_conversa_id = messages.contact_id.
--   `gifts_orcamento_id` nasce NULL aqui: e do consumidor (Gifts), o Zapp nao cria orcamento.
--
-- QUEM RECEBE
--   `cliente_respondeu_endpoints`: uma linha por sistema consumidor (sistema, url, segredo).
--   Endpoint ativo no momento da resposta gera uma linha de fila POR SISTEMA
--   (unique zapp_mensagem_id+sistema), entao cada consumidor tem a sua entrega e o seu
--   retry. Consumidor novo comeca a receber a partir da ativacao (sem backfill de
--   historico: a fila respeita a data em que o consumidor passou a existir).
--
-- NATUREZA: aditiva. Nenhuma tabela existente e alterada; nenhum dado e apagado.

-- ---------------------------------------------------------------------------
-- 1. Destinos
-- ---------------------------------------------------------------------------
create table if not exists public.cliente_respondeu_endpoints (
  id uuid not null default gen_random_uuid() primary key,
  sistema text not null unique,
  url text not null,
  segredo_vault_nome text not null,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cliente_respondeu_endpoints_sistema_check
    check (sistema ~ '^[a-z][a-z0-9_-]{1,40}$'),
  constraint cliente_respondeu_endpoints_url_check
    check (url ~ '^https://')
);

comment on table public.cliente_respondeu_endpoints is
  'Consumidores de cliente.respondeu v1. Cada linha = um sistema (champions, gifts, ...). '
  'O segredo e o NOME de um item do Vault, nunca o valor. Ativar = inserir a linha.';

-- ---------------------------------------------------------------------------
-- 2. Fila duravel
-- ---------------------------------------------------------------------------
create table if not exists public.cliente_respondeu_outbox (
  id uuid not null default gen_random_uuid() primary key,
  zapp_mensagem_id uuid not null,
  zapp_conversa_id uuid not null,
  zapp_conexao_id uuid,
  singu_empresa_id text,
  singu_contato_id text,
  gifts_orcamento_id text,
  canal text not null,
  recebido_em timestamptz not null,
  sistema text not null,
  status text not null default 'pendente',
  tentativas integer not null default 0,
  ultimo_erro text,
  ultimo_http_status integer,
  entregue_em timestamptz,
  esgotado_em timestamptz,
  created_at timestamptz not null default now(),
  constraint cliente_respondeu_outbox_status_check
    check (status in ('pendente', 'entregue', 'esgotado')),
  constraint cliente_respondeu_outbox_unique
    unique (zapp_mensagem_id, sistema)
);

comment on table public.cliente_respondeu_outbox is
  'Fila duravel de cliente.respondeu v1: uma linha por (mensagem de cliente, sistema consumidor). '
  'Sem texto, sem telefone, sem nome - so ids e metadados.';

create index if not exists idx_cliente_respondeu_outbox_pendentes
  on public.cliente_respondeu_outbox (status, created_at)
  where status = 'pendente';

create index if not exists idx_cliente_respondeu_outbox_mensagem
  on public.cliente_respondeu_outbox (zapp_mensagem_id);

-- ---------------------------------------------------------------------------
-- 3. Enfileiramento (trigger em messages)
-- ---------------------------------------------------------------------------
create or replace function public.cliente_respondeu_outbox_enfileirar()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  -- So resposta de CLIENTE. Mensagem de agente/bot nao e resposta de cliente.
  -- Mensagem apagada/reacao nao interessa: o consumidor precisa da resposta viva.
  if new.sender is distinct from 'contact' then
    return null;
  end if;
  if new.is_deleted is true then
    return null;
  end if;

  insert into public.cliente_respondeu_outbox (
    zapp_mensagem_id, zapp_conversa_id, zapp_conexao_id,
    singu_empresa_id, singu_contato_id,
    canal, recebido_em, sistema
  )
  select
    new.id,
    new.contact_id,
    coalesce(new.whatsapp_connection_id, new.channel_connection_id),
    l.external_company_id,
    l.external_contact_id,
    coalesce(new.channel_type, 'whatsapp'),
    coalesce(new.created_at, now()),
    e.sistema
  from public.cliente_respondeu_endpoints e
  left join public.crm_contact_links l
    on l.zapp_contact_id = new.contact_id
  where e.ativo is true
  on conflict (zapp_mensagem_id, sistema) do nothing;

  return null;
end;
$function$;

comment on function public.cliente_respondeu_outbox_enfileirar() is
  'Enfileira cliente.respondeu v1 para cada consumidor ativo quando entra mensagem de contato. '
  'Idempotente por (zapp_mensagem_id, sistema) = chave resposta:{zapp_mensagem_id}.';

drop trigger if exists trg_cliente_respondeu_outbox on public.messages;
create trigger trg_cliente_respondeu_outbox
  after insert on public.messages
  for each row
  execute function public.cliente_respondeu_outbox_enfileirar();

-- ---------------------------------------------------------------------------
-- 4. Segredo de destino por sistema (Vault)
-- ---------------------------------------------------------------------------
create or replace function public.get_cliente_respondeu_secret(p_nome text)
returns text
language sql
security definer
set search_path = public, pg_temp
as $function$
  select s.decrypted_secret
  from vault.decrypted_secrets s
  where s.name = p_nome
  limit 1
$function$;

comment on function public.get_cliente_respondeu_secret(text) is
  'Le um segredo do Vault pelo nome. Usada pela edge cliente-respondeu-despachar (service_role) '
  'para assinar o POST em cada consumidor. FAIL-CLOSED: nome ausente devolve NULL.';

revoke all on function public.get_cliente_respondeu_secret(text) from public, anon, authenticated;
grant execute on function public.get_cliente_respondeu_secret(text) to service_role;

-- ---------------------------------------------------------------------------
-- 5. RLS: fila e destinos sao INTERNOS (service_role). Nenhum usuario final le/escreve.
-- ---------------------------------------------------------------------------
alter table public.cliente_respondeu_outbox enable row level security;
drop policy if exists cliente_respondeu_outbox_service_role on public.cliente_respondeu_outbox;
create policy cliente_respondeu_outbox_service_role
  on public.cliente_respondeu_outbox
  for all
  to service_role
  using (true)
  with check (true);

revoke all on public.cliente_respondeu_outbox from public, anon, authenticated;
grant all on public.cliente_respondeu_outbox to service_role;

alter table public.cliente_respondeu_endpoints enable row level security;
drop policy if exists cliente_respondeu_endpoints_service_role on public.cliente_respondeu_endpoints;
create policy cliente_respondeu_endpoints_service_role
  on public.cliente_respondeu_endpoints
  for all
  to service_role
  using (true)
  with check (true);

revoke all on public.cliente_respondeu_endpoints from public, anon, authenticated;
grant all on public.cliente_respondeu_endpoints to service_role;

-- ---------------------------------------------------------------------------
-- 6. Cron do despachante
--    Segredo DEDICADO no Vault (padrao Multiplix / ai-usage-outbox-drain), nao o
--    CRON_SECRET compartilhado. A cada 2 min no minuto :01; lote 200; timeout 60s.
--    Intervalo (2 min) > timeout (60s): dois drains nao se sobrepoem.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'cliente_respondeu_outbox_drain_cron_secret') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'cliente_respondeu_outbox_drain_cron_secret'
    );
  end if;
end;
$$;

create or replace function public.get_cliente_respondeu_outbox_drain_cron_secret()
returns text
language sql
security definer
set search_path = public, pg_temp
as $function$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = 'cliente_respondeu_outbox_drain_cron_secret'
  limit 1
$function$;

revoke all on function public.get_cliente_respondeu_outbox_drain_cron_secret() from public, anon, authenticated;
grant execute on function public.get_cliente_respondeu_outbox_drain_cron_secret() to service_role;

do $$
begin
  if (select decrypted_secret from vault.decrypted_secrets where name = 'cliente_respondeu_outbox_drain_cron_secret') is null then
    raise exception 'cliente-respondeu-despachar: segredo dedicado ausente no Vault';
  end if;

  perform cron.unschedule(jobid)
  from cron.job
  where jobname = 'cliente-respondeu-despachar';

  perform cron.schedule(
    'cliente-respondeu-despachar',
    '1-59/2 * * * *',
    $cmd$
    select net.http_post(
      url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/cliente-respondeu-despachar',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name='cliente_respondeu_outbox_drain_cron_secret')
      ),
      body := '{"limite":200}'::jsonb,
      timeout_milliseconds := 60000
    )
    $cmd$
  );
end;
$$;
