CREATE OR REPLACE FUNCTION public.sla_first_response_by_actor(p_since timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(agent_id uuid, queue_id uuid, evaluated integer, on_time integer, breached integer, pending integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
           (select ev.to_agent_id
              from public.conversation_events ev
             where ev.contact_id = b.contact_id
               and ev.event_type in ('assign', 'transfer', 'overload_reassign', 'absence_reassign', 'agent', 'transfer_to_human')
               and ev.to_agent_id is not null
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
$function$
