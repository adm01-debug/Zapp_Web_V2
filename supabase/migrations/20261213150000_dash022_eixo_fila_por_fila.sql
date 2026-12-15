-- DASH-022 (eixo fila) — o SLA de 1a resposta passa a ser contado tambem por FILA do fato.
--
-- `sla_first_response_by_actor` (20261129170000, corrigida em 20261209180000) ja
-- devolvia `queue_id` por linha, mas nenhuma tela consumia: a funcao ficou sem
-- chamador e o eixo fila do item ("Fatos com autor/fila do evento") nunca chegou
-- ao painel. `sla_first_response_metrics`, que a tela usa, devolvia so o eixo
-- agente.
--
-- Aqui a MESMA regra do eixo agente e aplicada a fila: a fila do fato e a do
-- ultimo evento de atribuicao de fila (`queue_transfer`/`transfer`, carregando
-- `to_queue_id` ou `from_queue_id`) anterior ou igual a 1a resposta; sem evento,
-- cai na fila atual do contato. A chave `byQueue` e adicionada ao jsonb de
-- retorno — a assinatura da funcao nao muda (`p_since timestamptz` -> jsonb),
-- `overall` e `byAgent` ficam identicos.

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
      c.assigned_to AS current_agent,
      c.queue_id AS current_queue
    FROM public.conversation_sla s
    LEFT JOIN public.contacts c ON c.id = s.contact_id
    WHERE p_since IS NULL OR s.created_at >= p_since
  ),
  -- DASH-022: autor e fila NO INSTANTE da primeira resposta (mesma regra de
  -- `sla_first_response_by_actor`); sem evento, cai no dono/fila atual do contato.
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
      ), b.current_agent) AS agent_id,
      COALESCE((
        SELECT coalesce(ev.to_queue_id, ev.from_queue_id)
        FROM public.conversation_events ev
        WHERE ev.contact_id = b.contact_id
          AND ev.event_type IN ('queue_transfer', 'transfer')
          AND ev.created_at <= coalesce(b.first_response_at, now())
        ORDER BY ev.created_at DESC
        LIMIT 1
      ), b.current_queue) AS queue_id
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
    ), '[]'::jsonb),
    'byQueue', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'queueId', queue_id,
        'evaluated', avaliadas,
        'onTime', no_prazo,
        'breached', violadas,
        'pending', pendentes
      ) ORDER BY queue_id)
      FROM (
        SELECT
          f.queue_id,
          count(*) FILTER (WHERE f.avaliada) AS avaliadas,
          count(*) FILTER (WHERE f.avaliada AND NOT f.breached) AS no_prazo,
          count(*) FILTER (WHERE f.avaliada AND f.breached) AS violadas,
          count(*) FILTER (WHERE NOT f.avaliada) AS pendentes
        FROM fato f
        WHERE f.queue_id IS NOT NULL
        GROUP BY f.queue_id
      ) por_fila
    ), '[]'::jsonb)
  )
  FROM fato;
$function$;

comment on function public.sla_first_response_metrics(timestamptz) is
  'DASH-031/DASH-022: totais de 1a resposta no servidor, por agente e por fila do instante do fato.';

revoke all on function public.sla_first_response_metrics(timestamptz) from public;
revoke all on function public.sla_first_response_metrics(timestamptz) from anon;
grant execute on function public.sla_first_response_metrics(timestamptz) to authenticated;
grant execute on function public.sla_first_response_metrics(timestamptz) to service_role;
