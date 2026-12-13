-- DASH-022 (correcao) — a autoria da 1a resposta vem do evento de ATRIBUICAO do momento.
--
-- Defeito: `sla_first_response_by_actor` (20261129170000, 20261206234500) e
-- `sla_first_response_metrics` (20261204091000) filtravam
-- `ev.event_type IN ('agent','transfer','queue_transfer','transfer_to_human')`, mas o
-- gatilho `trg_log_assignment_change` (20260409100431) grava 'assign' (sem dono -> A),
-- 'unassign', 'transfer' e 'queue_transfer' (e as rotinas de reatribuicao gravam
-- 'overload_reassign' e 'absence_reassign'). Em producao: assign=1458 (to_agent
-- preenchido), queue_transfer=1050 (to_agent e from_agent sempre nulos), unassign=730,
-- transfer=5, overload_reassign=5, agent=0, transfer_to_human=0. Efeito: o 'assign' era
-- ignorado, o 'queue_transfer' devolvia linha com agente nulo (zerando a autoria) e o
-- credito caia em `contacts.assigned_to` (dono atual). Ex.: Ana recebe por 'assign',
-- responde, e depois e transferida para Bia -> o credito ia para Bia.
--
-- Correcao: o agente do fato e o `to_agent_id` do ULTIMO evento de atribuicao
-- anterior ou igual a `first_response_at` (ou a now(), sem carimbo) cujo `to_agent_id`
-- NAO seja nulo. 'unassign' e 'queue_transfer' (to_agent nulo) nao zeram a autoria:
-- ficam de fora da busca. 'agent' e 'transfer_to_human' ficam por compatibilidade. So
-- sem nenhum evento aplicavel cai no dono atual. O resto de cada corpo (eixo fila,
-- `avaliado`, assinatura, SECURITY, search_path, comentario e grants) e identico ao vigente.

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
$function$;

comment on function public.sla_first_response_by_actor(timestamptz) is
  'DASH-022: 1a resposta por agente/fila do instante do fato. Violacao conta como avaliada mesmo sem carimbo (regra unica de slaFirstResponse.ts).';

revoke all on function public.sla_first_response_by_actor(timestamptz) from public;
revoke all on function public.sla_first_response_by_actor(timestamptz) from anon;
grant execute on function public.sla_first_response_by_actor(timestamptz) to authenticated;
grant execute on function public.sla_first_response_by_actor(timestamptz) to service_role;

CREATE OR REPLACE FUNCTION public.sla_first_response_metrics(p_since timestamptz DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH base AS MATERIALIZED (
    SELECT
      s.id,
      s.contact_id,
      s.first_response_at,
      coalesce(s.first_response_breached, false) AS breached,
      s.first_response_at IS NOT NULL OR s.first_response_breached IS TRUE AS avaliada,
      c.assigned_to AS current_agent
    FROM public.conversation_sla s
    LEFT JOIN public.contacts c ON c.id = s.contact_id
    WHERE p_since IS NULL OR s.created_at >= p_since
  ),
  -- DASH-022: quem respondia NO INSTANTE da primeira resposta (mesma regra de
  -- `sla_first_response_by_actor`); sem evento, cai no dono atual do contato.
  fato AS (
    SELECT
      b.id,
      b.avaliada,
      b.first_response_at,
      b.breached,
      COALESCE((
        SELECT ev.to_agent_id
        FROM public.conversation_events ev
        WHERE ev.contact_id = b.contact_id
          AND ev.event_type IN ('assign', 'transfer', 'overload_reassign', 'absence_reassign', 'agent', 'transfer_to_human')
          AND ev.to_agent_id IS NOT NULL
          AND ev.created_at <= coalesce(b.first_response_at, now())
        ORDER BY ev.created_at DESC
        LIMIT 1
      ), b.current_agent) AS agent_id
    FROM base b
  )
  SELECT jsonb_build_object(
    'overall', jsonb_build_object(
      'totalConversations', count(*),
      'evaluated', count(*) FILTER (WHERE avaliada),
      'onTime', count(*) FILTER (WHERE avaliada AND NOT breached),
      'breached', count(*) FILTER (WHERE avaliada AND breached),
      'pending', count(*) FILTER (WHERE NOT avaliada)
    ),
    'byAgent', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'agentId', agent_id,
        'evaluated', avaliadas,
        'onTime', no_prazo,
        'breached', violadas,
        'pending', pendentes
      ) ORDER BY agent_id)
      FROM (
        SELECT
          f.agent_id,
          count(*) FILTER (WHERE f.avaliada) AS avaliadas,
          count(*) FILTER (WHERE f.avaliada AND NOT f.breached) AS no_prazo,
          count(*) FILTER (WHERE f.avaliada AND f.breached) AS violadas,
          count(*) FILTER (WHERE NOT f.avaliada) AS pendentes
        FROM fato f
        WHERE f.agent_id IS NOT NULL
        GROUP BY f.agent_id
      ) por_agente
    ), '[]'::jsonb)
  )
  FROM fato;
$function$;
