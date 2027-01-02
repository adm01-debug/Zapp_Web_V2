-- E332 - Entregue, lido e falhou das mensagens que OUTROS SISTEMAS enviam pelo Zapp.
--
-- Hoje o consumidor (Promo 360, Gifts, Lovers...) chama a edge `integration-messages`
-- e so recebe "aceito": o que acontece depois (entregue ao aparelho, lido, falhou)
-- fica so em `messages.status`, que nao tem dono de consumidor. Ele nao consulta
-- nem e avisado, e a equipe abre o Zapp para descobrir se a mensagem chegou.
--
-- O que esta migration faz:
--   1. `integration_message_log` - o PEDIDO do consumidor (quem enviou, para que
--      project, qual request_id, qual id do provedor). E a fonte do "dono" da
--      mensagem: sem ela, a consulta nao tem como recusar o consumidor B que pede
--      a mensagem do A.
--   2. `zapp_envio_eventos` - a fila de AVISOS durável (um por mudanca de estado).
--      Copia o desenho ja provado de `cliente_respondeu_outbox`: o gatilho em
--      `messages` enfileira, o despachante POSTA assinado e da baixa.
--      O projeto de eventos (`evento_destinos`/`outbox`) nao serve aqui: hoje nao
--      tem destino ativo para estes tipos, e `eventos_publicar` registraria
--      `evento_publicacao_falha` em vez de guardar o aviso para quando o consumidor
--      existir.
--   3. Fonte UNICA do estado: `messages.status`/`status_updated_at`, que a edge
--      `evolution-webhook` ja atualiza. Nada de coluna paralela; o aviso e derivado
--      dela pelo gatilho, entao consulta e aviso nunca divergem.
--
-- Reaplicavel: `if not exists` + `drop ... if exists` nas policies e no gatilho.

-- ---------------------------------------------------------------------------
-- 1. Pedido de envio do consumidor
-- ---------------------------------------------------------------------------
create table if not exists public.integration_message_log (
  id                  uuid primary key default gen_random_uuid(),
  -- `project` do consumidor (`external_projects`), resolvido pela chave dele no
  -- header. Nulo = chave estatica antiga: a linha continua servindo de auditoria,
  -- mas nao pertence a consumidor nenhum (ninguem consulta nem recebe).
  project             text,
  -- id do consumidor para ESTE envio (idempotencia e correlacao na resposta).
  request_id          text not null,
  -- 'contact' | 'group' - sem telefone nem JID: o repositorio e publico.
  destination_kind    text not null,
  message_kind        text not null default 'text',
  connection_ref      text,
  -- `whatsapp_connections.id` (nao vai para lugar nenhum: so correlaciona com messages).
  connection_id       uuid,
  instance_id         text,
  message_id          uuid,
  provider_message_id text,
  status              text not null default 'accepted',
  accepted_at         timestamptz not null default now(),
  created_at          timestamptz not null default now(),
  constraint integration_message_log_dest_kind_check
    check (destination_kind in ('contact', 'group')),
  constraint integration_message_log_msg_kind_check
    check (message_kind in ('text', 'media')),
  constraint integration_message_log_status_check
    check (status in ('accepted', 'sending', 'sent', 'delivered', 'read', 'failed'))
);

-- Reaplicacao sobre uma tabela que ja existia sem a coluna (create table if not exists nao altera).
alter table public.integration_message_log add column if not exists connection_id uuid;

comment on table public.integration_message_log is
  'Pedido de envio feito por outro sistema pela edge integration-messages (E332). '
  'Dono do envio para efeito de consulta/aviso: so o `project` da linha ve o estado. '
  'Sem texto, sem telefone, sem JID.';

-- Mesmo request_id do mesmo consumidor = o mesmo envio (retry nao duplica linha).
create unique index if not exists integration_message_log_request_idx
  on public.integration_message_log (project, request_id)
  where project is not null;
create index if not exists integration_message_log_provider_idx
  on public.integration_message_log (provider_message_id)
  where provider_message_id is not null;
create index if not exists integration_message_log_project_created_idx
  on public.integration_message_log (project, created_at desc);

alter table public.integration_message_log enable row level security;
drop policy if exists integration_message_log_owner_read on public.integration_message_log;
create policy integration_message_log_owner_read
  on public.integration_message_log
  for select
  to authenticated
  using (project is not null and project = current_setting('app.external_project', true));
revoke all on public.integration_message_log from public, anon, authenticated;
grant select on public.integration_message_log to authenticated;
grant all on public.integration_message_log to service_role;

-- ---------------------------------------------------------------------------
-- 2. Fila de avisos durável (um por mudanca de estado x consumidor)
-- ---------------------------------------------------------------------------
create table if not exists public.zapp_envio_eventos (
  id                  uuid primary key default gen_random_uuid(),
  -- `integration_message_log.id` do envio. Sem cascade: dado nao se apaga.
  envio_id            uuid not null references public.integration_message_log (id),
  zapp_mensagem_id    uuid,
  project             text not null,
  -- 'entregue' | 'lido' | 'falhou' | 'enviado' (este ultimo so no envio).
  estado              text not null,
  zapp_status         text not null,
  ocorrido_em         timestamptz not null default now(),
  status              text not null default 'pendente',
  tentativas          integer not null default 0,
  ultimo_erro         text,
  ultimo_http_status  integer,
  entregue_em         timestamptz,
  esgotado_em         timestamptz,
  created_at          timestamptz not null default now(),
  constraint zapp_envio_eventos_estado_check
    check (estado in ('enviado', 'entregue', 'lido', 'falhou')),
  constraint zapp_envio_eventos_status_check
    check (status in ('pendente', 'entregue', 'esgotado')),
  -- Idempotencia do aviso: o mesmo envio no mesmo estado vira UMA linha.
  constraint zapp_envio_eventos_unique unique (envio_id, estado)
);

comment on table public.zapp_envio_eventos is
  'Avisos duráveis de mudança de estado de envio para o consumidor dono (E332). '
  'Um por (envio, estado): retorno repetido do WhatsApp nao gera aviso novo.';

create index if not exists zapp_envio_eventos_pendentes_idx
  on public.zapp_envio_eventos (status, created_at)
  where status = 'pendente';

alter table public.zapp_envio_eventos enable row level security;
drop policy if exists zapp_envio_eventos_service_role on public.zapp_envio_eventos;
create policy zapp_envio_eventos_service_role
  on public.zapp_envio_eventos
  for all
  to service_role
  using (true)
  with check (true);
revoke all on public.zapp_envio_eventos from public, anon, authenticated;
grant all on public.zapp_envio_eventos to service_role;

-- ---------------------------------------------------------------------------
-- 3. Gatilho: estado de `messages` -> avisos
--    So mensagem NOSSA (sender 'agent') de envio registrado.
-- ---------------------------------------------------------------------------
create or replace function public.zapp_envio_eventos_registrar()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_envio record;
  v_estado text;
begin
  if new.sender is distinct from 'agent' then
    return null;
  end if;
  if new.external_id is null or new.external_id = '' then
    return null;
  end if;

  select l.id, l.project, l.status
    into v_envio
    from public.integration_message_log l
   where l.provider_message_id = new.external_id
     and l.project is not null
     and (l.instance_id is null
          or new.whatsapp_connection_id is null
          or exists (
            select 1 from public.whatsapp_connections c
             where c.id = new.whatsapp_connection_id
               and c.instance_id = l.instance_id
          ))
   order by l.created_at desc
   limit 1;

  if v_envio.id is null then
    return null;   -- mensagem do proprio Zapp: fluxo normal, sem aviso externo
  end if;

  -- Estados do envio que o consumidor conhece -> nome do aviso.
  v_estado := case coalesce(new.status, '')
                when 'sent' then 'enviado'
                when 'delivered' then 'entregue'
                when 'read' then 'lido'
                when 'failed' then 'falhou'
                else null
              end;
  if v_estado is null then
    return null;
  end if;

  update public.integration_message_log
     set status = case
                    when v_estado = 'lido' then 'read'
                    when v_estado = 'entregue' then
                      case when status = 'read' then status else 'delivered' end
                    when v_estado = 'falhou' then
                      case when status in ('read', 'delivered') then status else 'failed' end
                    when v_estado = 'enviado' then
                      case when status = 'accepted' then 'sent' else status end
                    else status
                  end
   where id = v_envio.id;

  insert into public.zapp_envio_eventos (
    envio_id, zapp_mensagem_id, project, estado, zapp_status, ocorrido_em, tentativas
  )
  values (
    v_envio.id, new.id, v_envio.project, v_estado, new.status,
    coalesce(new.status_updated_at, now()), 0
  )
  on conflict (envio_id, estado) do update
     -- Aviso que ja saiu nao volta a 'pendente' ao repetir o retorno.
     set ocorrido_em = least(public.zapp_envio_eventos.ocorrido_em, excluded.ocorrido_em),
         tentativas = case when public.zapp_envio_eventos.entregue_em is null
                           then 0 else public.zapp_envio_eventos.tentativas end,
         status = case when public.zapp_envio_eventos.entregue_em is null
                       then 'pendente' else public.zapp_envio_eventos.status end,
         ultimo_erro = case when public.zapp_envio_eventos.entregue_em is null
                            then null else public.zapp_envio_eventos.ultimo_erro end;

  return null;
end;
$function$;

comment on function public.zapp_envio_eventos_registrar() is
  'E332: cada mudanca de estado de mensagem enviada por consumidor vira UM aviso na fila '
  'zapp_envio_eventos. Consulta e aviso leem a mesma linha de messages (fonte unica).';

revoke all on function public.zapp_envio_eventos_registrar() from public, anon, authenticated;

drop trigger if exists trg_zapp_envio_eventos on public.messages;
create trigger trg_zapp_envio_eventos
  after insert or update of status on public.messages
  for each row
  when (new.sender = 'agent')
  execute function public.zapp_envio_eventos_registrar();

-- ---------------------------------------------------------------------------
-- 4. Retorno do WAHA/Evolution (fase 2 do E332, #4730) -> linha de envio
--    Quando o fluxo que grava a mensagem recebida da Evolution entrar na main,
--    liga a coluna de id do provedor ao pedido do consumidor.
-- ---------------------------------------------------------------------------
create or replace function public.zapp_envio_vincular(
  p_provider_message_id text,
  p_message_id uuid,
  p_zapp_mensagem_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_n integer;
begin
  if p_provider_message_id is null or p_provider_message_id = '' then
    return 0;
  end if;
  update public.integration_message_log
     set provider_message_id = coalesce(provider_message_id, p_provider_message_id),
         message_id = p_zapp_mensagem_id,
         status = 'sent'
   where provider_message_id = p_provider_message_id
      or (provider_message_id is null and message_id = p_message_id);
  get diagnostics v_n = row_count;
  return v_n;
end;
$function$;
revoke all on function public.zapp_envio_vincular(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.zapp_envio_vincular(text, uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 5. Consulta do consumidor: estado das mensagens QUE ELE ENVIOU
--    p_project nunca vem do corpo: a edge resolve pela chave do request.
--    Inexistente e do vizinho devolvem a MESMA linha 'nao_encontrada'
--    (nada revela que a mensagem existe).
-- ---------------------------------------------------------------------------
create or replace function public.zapp_envio_status(
  p_project text,
  p_request_ids text[] default null,
  p_provider_message_ids text[] default null,
  p_limite integer default 100
)
returns table (
  request_id text,
  provider_message_id text,
  destination_kind text,
  message_kind text,
  enviado_em timestamptz,
  status text,
  entregue_em timestamptz,
  lido_em timestamptz,
  falhou_em timestamptz,
  erro text
)
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_limite integer := least(greatest(coalesce(p_limite, 100), 1), 200);
begin
  if p_project is null or btrim(p_project) = '' then
    raise exception 'consumidor_sem_identidade' using errcode = '28000';
  end if;
  if coalesce(cardinality(p_request_ids), 0) = 0
     and coalesce(cardinality(p_provider_message_ids), 0) = 0 then
    raise exception 'identificador_obrigatorio' using errcode = '22023';
  end if;

  return query
  select l.request_id,
         l.provider_message_id,
         l.destination_kind,
         l.message_kind,
         l.accepted_at,
         l.status,
         e_ent.ocorrido_em,
         e_lei.ocorrido_em,
         e_fal.ocorrido_em,
         e_fal.tentativas_erro
    from public.integration_message_log l
    left join lateral (
      select x.ocorrido_em from public.zapp_envio_eventos x
       where x.envio_id = l.id and x.estado = 'entregue' limit 1
    ) e_ent on true
    left join lateral (
      select x.ocorrido_em from public.zapp_envio_eventos x
       where x.envio_id = l.id and x.estado = 'lido' limit 1
    ) e_lei on true
    left join lateral (
      select nullif(x.ultimo_erro, '') as tentativas_erro, x.ocorrido_em from public.zapp_envio_eventos x
       where x.envio_id = l.id and x.estado = 'falhou' limit 1
    ) e_fal on true
   where l.project = p_project
     and (
       (coalesce(cardinality(p_request_ids), 0) > 0 and l.request_id = any (p_request_ids))
       or (coalesce(cardinality(p_provider_message_ids), 0) > 0
           and l.provider_message_id = any (p_provider_message_ids))
     )
   order by l.accepted_at desc
   limit v_limite;
end;
$function$;

comment on function public.zapp_envio_status(text, text[], text[], integer) is
  'E332: estado (accepted/sent/delivered/read/failed) dos envios do consumidor p_project. '
  'Filtra SEMPRE por project: consulente nao ve envio de outro. Read-only (service_role).';

revoke all on function public.zapp_envio_status(text, text[], text[], integer) from public, anon;
grant execute on function public.zapp_envio_status(text, text[], text[], integer) to service_role;

-- ---------------------------------------------------------------------------
-- 6. Segredo de destino por projeto (Vault) para assinar o aviso
-- ---------------------------------------------------------------------------
create or replace function public.get_zapp_envio_secret(p_nome text)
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
revoke all on function public.get_zapp_envio_secret(text) from public, anon, authenticated;
grant execute on function public.get_zapp_envio_secret(text) to service_role;

-- ---------------------------------------------------------------------------
-- 7. Cron do despachante: segredo DEDICADO no Vault (padrao
--    cliente-respondeu-despachar / ai-usage-outbox-drain), nao o CRON_SECRET
--    compartilhado. A cada 2 min no minuto :02; lote 200; timeout 60s.
--    Intervalo (2 min) > timeout (60s): dois drains nao se sobrepoem.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'zapp_envio_eventos_drain_cron_secret') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'zapp_envio_eventos_drain_cron_secret'
    );
  end if;
end;
$$;

create or replace function public.get_zapp_envio_drain_cron_secret()
returns text
language sql
security definer
set search_path = public, pg_temp
as $function$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = 'zapp_envio_eventos_drain_cron_secret'
  limit 1
$function$;
revoke all on function public.get_zapp_envio_drain_cron_secret() from public, anon, authenticated;
grant execute on function public.get_zapp_envio_drain_cron_secret() to service_role;

do $$
begin
  if (select decrypted_secret from vault.decrypted_secrets where name = 'zapp_envio_eventos_drain_cron_secret') is null then
    raise exception 'zapp-envio-eventos-despachar: segredo dedicado ausente no Vault';
  end if;

  -- cron.unschedule(jobid) faz o DELETE em cron.job por dentro (owner da extensao).
  perform cron.unschedule(jobid)
  from cron.job
  where jobname = 'zapp-envio-eventos-despachar';

  perform cron.schedule(
    'zapp-envio-eventos-despachar',
    '2-59/2 * * * *',
    $cmd$
    select net.http_post(
      url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/zapp-envio-eventos-despachar',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name='zapp_envio_eventos_drain_cron_secret')
      ),
      body := '{"limite":200}'::jsonb,
      timeout_milliseconds := 60000
    )
    $cmd$
  );
end;
$$;
