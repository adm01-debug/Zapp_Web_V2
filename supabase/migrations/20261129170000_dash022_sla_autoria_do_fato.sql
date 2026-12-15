-- DASH-022 — produtividade por agente/fila do MOMENTO DO FATO, não do "dono atual".
--
-- Sintoma: `useSLAMetrics` agrupava o 1º atendimento por `contacts.assigned_to`
-- (linha 93/128 do hook). Quem atendeu tinha o crédito reescrito toda vez que a
-- conversa era transferida: o agente anterior perdia a métrica e o novo ganhava
-- uma conversa que nunca atendeu. Mesmo problema no eixo de fila.
--
-- Correção: a autoria sai de `conversation_events`, que já registra
-- `from_agent_id`/`to_agent_id`/`to_queue_id` com `created_at` no instante da
-- transferência. Para cada registro de `conversation_sla` dentro da janela:
--   1) último evento (agent|transfer|queue_transfer|transfer_to_human) cuja
--      data é <= primeira resposta → é o responsável naquele instante;
--   2) se não sobrou nenhum responsável (nunca atribuído) → dono atual do contato,
--      como último recurso, para não sumir com o registro;
--   3) nenhuma das duas → sem agente (não inventa autoria).
-- Registro avaliado = o que `tallyFirstResponse` chamaria de no prazo ou violado.
--
-- Somente leitura, SECURITY INVOKER (as RLS de conversation_sla/conversation_events
-- já limitam o que cada papel vê), com guarda para não expor nada a anon.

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
           -- quem respondia no instante da primeira resposta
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
           (b.first_response_at is not null) as avaliado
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
  'DASH-022: 1a resposta agrupada por agente/fila do instante do fato (conversation_events), nao pelo assigned_to atual.';

revoke all on function public.sla_first_response_by_actor(timestamptz) from public;
revoke all on function public.sla_first_response_by_actor(timestamptz) from anon;
grant execute on function public.sla_first_response_by_actor(timestamptz) to authenticated;
grant execute on function public.sla_first_response_by_actor(timestamptz) to service_role;
