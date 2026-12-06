-- DASH-022 (correcao) — a violacao manda, igual a regra unica do front.
--
-- `sla_first_response_by_actor` (20261129170000) contava a violacao so quando havia
-- carimbo de resposta: `avaliado = first_response_at is not null` e
-- `breached = count(*) filter (where avaliado and breached)`. Mas o escritor
-- canonico grava `first_response_breached` em linha SEM carimbo (e a propria
-- evidencia do achado), e a regra unica em `src/hooks/sla/slaFirstResponse.ts:28`
-- diz que a violacao manda:
--
--   if (row.first_response_breached) return 'breached';
--   if (row.first_response_at) return 'on_time';
--   return 'pending';
--
-- Logo o SLA por agente/fila divergia do total geral: conversa estourada sem
-- resposta caia em `pending` (fora do denominador) em vez de `breached`.
--
-- Correcao cirurgica: `avaliado` passa a ser `breached or first_response_at is not null`.
-- O resto do corpo (autoria pelo evento do momento do fato, fallback para o dono
-- atual, guardas de grant) fica identico.

CREATE OR REPLACE FUNCTION public.sla_first_response_by_actor(p_since timestamptz DEFAULT NULL)
returns table (
  agent_id uuid,
  queue_id uuid,
  evaluated integer,
  on_time integer,
  breached integer,
  pending integer
)
language sql
stable
security invoker
set search_path to 'public', 'pg_temp'
as $function$
  with base as (
    select s.id,
           s.contact_id,
           s.first_message_at,
           s.first_response_at,
           coalesce(s.first_response_breached, false) as breached,
           c.assigned_to as current_agent,
           c.queue_id    as current_queue
      from public.conversation_sla s
      left join public.contacts c on c.id = s.contact_id
     where p_since is null or s.created_at >= p_since
  ),
  fato as (
    select b.id,
           b.first_response_at,
           b.breached,
           (select coalesce(ev.to_agent_id, ev.from_agent_id)
              from public.conversation_events ev
             where ev.contact_id = b.contact_id
               and ev.event_type in ('agent', 'transfer', 'queue_transfer', 'transfer_to_human')
               and ev.created_at <= coalesce(b.first_response_at, now())
             order by ev.created_at desc
             limit 1) as agent_no_fato,
           (select coalesce(ev.to_queue_id, ev.from_queue_id)
              from public.conversation_events ev
             where ev.contact_id = b.contact_id
               and ev.event_type in ('queue_transfer', 'transfer')
               and ev.created_at <= coalesce(b.first_response_at, now())
             order by ev.created_at desc
             limit 1) as queue_no_fato,
           b.current_agent,
           b.current_queue,
           -- DASH-022: violacao sem carimbo continua sendo desfecho AVALIADO.
           (b.breached or b.first_response_at is not null) as avaliado
      from base b
  )
  select coalesce(agent_no_fato, current_agent)        as agent_id,
         coalesce(queue_no_fato, current_queue)        as queue_id,
         count(*) filter (where avaliado)::int         as evaluated,
         count(*) filter (where avaliado and not breached)::int as on_time,
         count(*) filter (where avaliado and breached)::int     as breached,
         count(*) filter (where not avaliado)::int     as pending
    from fato
   group by 1, 2;
$function$;

comment on function public.sla_first_response_by_actor(timestamptz) is
  'DASH-022: 1a resposta por agente/fila do instante do fato. Violacao conta como avaliada mesmo sem carimbo (regra unica de slaFirstResponse.ts).';

revoke all on function public.sla_first_response_by_actor(timestamptz) from public;
revoke all on function public.sla_first_response_by_actor(timestamptz) from anon;
grant execute on function public.sla_first_response_by_actor(timestamptz) to authenticated;
grant execute on function public.sla_first_response_by_actor(timestamptz) to service_role;