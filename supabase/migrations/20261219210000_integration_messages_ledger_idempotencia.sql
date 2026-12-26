-- integration-messages: dedupe persistente por `client_message_id`.
--
-- A edge `integration-messages` (a que o Lalamove consome) respondia
-- `idempotent: false` fixo e só mandava o `client_message_id` para o
-- `console.log` — o próprio cabeçalho do arquivo documentava a lacuna: "um
-- retry do chamador pode duplicar a mensagem". A irmã `external-send-message`
-- já tinha ledger (`external_message_log`), mas aquela tabela é chaveada por
-- `recipient_ref` (e-mail/group_key) e não serve para número cru.
--
-- Desenho: o claim é uma RPC SECURITY DEFINER (não INSERT direto do cliente)
-- porque a decisão "reenvia ou não" tem de ser atômica — duas chamadas
-- concorrentes com o mesmo `client_message_id` não podem as duas achar que são
-- a primeira. O UNIQUE em `client_message_id` é a trava; o 23505 vira leitura
-- do estado real.
create table if not exists public.integration_message_log (
  id uuid primary key default gen_random_uuid(),
  client_message_id text not null,
  kind text not null check (kind in ('text', 'media')),
  status text not null check (status in ('sending', 'sent', 'failed')),
  provider_message_id text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create unique index if not exists integration_message_log_client_message_id_key
  on public.integration_message_log (client_message_id);

create index if not exists integration_message_log_created_at_idx
  on public.integration_message_log (created_at desc);

alter table public.integration_message_log enable row level security;

-- Sem policy: a tabela é só do servidor (service_role ignora RLS). Cliente
-- autenticado não lê nem escreve — o ledger não é dado de tela.
revoke all on table public.integration_message_log from public, anon, authenticated;

comment on table public.integration_message_log is
  'Ledger de idempotência da edge integration-messages (API consumida pelos sistemas internos, ex.: Lalamove). Uma linha por client_message_id.';

/**
 * Reivindica o envio de um `client_message_id`.
 *
 * Devolve `(claim_id, outcome, provider_message_id)`:
 *   - `claimed`   — primeira tentativa (ou retentativa de uma que falhou/morreu): PODE enviar;
 *   - `sent`      — já foi enviada antes: NÃO reenvia, devolve o id do provedor;
 *   - `in_flight` — outra chamada está enviando agora (lease de 5 min): NÃO reenvia.
 *
 * Tentativa `sending` parada há mais de 5 minutos é considerada morta e
 * reaproveitada — senão uma edge que morreu no meio trava o id para sempre.
 */
create or replace function public.integration_message_claim(
  p_client_message_id text,
  p_kind text
)
returns table (claim_id uuid, outcome text, provider_message_id text)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_lease constant interval := interval '5 minutes';
  v_atual public.integration_message_log%rowtype;
begin
  if p_client_message_id is null or btrim(p_client_message_id) = '' then
    raise exception 'integration_message_claim: client_message_id obrigatorio' using errcode = '22023';
  end if;
  if p_kind not in ('text', 'media') then
    raise exception 'integration_message_claim: kind invalido' using errcode = '22023';
  end if;

  begin
    insert into public.integration_message_log (client_message_id, kind, status)
    values (btrim(p_client_message_id), p_kind, 'sending')
    returning * into v_atual;
    return query select v_atual.id, 'claimed'::text, null::text;
    return;
  exception when unique_violation then
    -- Cai para a leitura do estado real abaixo.
    null;
  end;

  select * into v_atual
  from public.integration_message_log
  where client_message_id = btrim(p_client_message_id)
  for update;

  if not found then
    -- Linha sumiu entre o conflito e a leitura (expurgo concorrente): trata como nova.
    insert into public.integration_message_log (client_message_id, kind, status)
    values (btrim(p_client_message_id), p_kind, 'sending')
    returning * into v_atual;
    return query select v_atual.id, 'claimed'::text, null::text;
    return;
  end if;

  if v_atual.status = 'sent' then
    return query select v_atual.id, 'sent'::text, v_atual.provider_message_id;
    return;
  end if;

  if v_atual.status = 'sending' and v_atual.created_at > now() - v_lease then
    return query select v_atual.id, 'in_flight'::text, null::text;
    return;
  end if;

  -- `failed`, ou `sending` com lease vencida: reabre para nova tentativa.
  update public.integration_message_log
     set status = 'sending',
         kind = p_kind,
         created_at = now(),
         completed_at = null,
         provider_message_id = null
   where id = v_atual.id;
  return query select v_atual.id, 'claimed'::text, null::text;
end;
$function$;

/** Fecha a tentativa reivindicada: `sent` com o id do provedor, ou `failed`. */
create or replace function public.integration_message_settle(
  p_claim_id uuid,
  p_status text,
  p_provider_message_id text default null
)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if p_status not in ('sent', 'failed') then
    raise exception 'integration_message_settle: status invalido' using errcode = '22023';
  end if;
  update public.integration_message_log
     set status = p_status,
         provider_message_id = nullif(btrim(coalesce(p_provider_message_id, '')), ''),
         completed_at = now()
   where id = p_claim_id;
end;
$function$;

revoke all on function public.integration_message_claim(text, text) from public, anon, authenticated;
revoke all on function public.integration_message_settle(uuid, text, text) from public, anon, authenticated;
grant execute on function public.integration_message_claim(text, text) to service_role;
grant execute on function public.integration_message_settle(uuid, text, text) to service_role;
