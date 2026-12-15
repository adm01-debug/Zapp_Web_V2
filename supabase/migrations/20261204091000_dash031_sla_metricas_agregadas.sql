-- DASH-031 — SLA de 1ª resposta agregado no SERVIDOR.
--
-- Sintoma: `useSLAMetrics` baixava TODAS as linhas de `conversation_sla` do
-- período (paginado de 1.000 em 1.000), os perfis e ainda a RPC de autoria para,
-- no navegador, contar quantas foram respondidas no prazo. Em período longo isso
-- são milhares de linhas por abertura de tela.
--
-- Correção: uma RPC que devolve os TOTAIS (geral) e por agente usando a MESMA
-- elegibilidade do `slaFirstResponse.ts` (R2-SLA-001 / DASH-051):
--   avaliada  = first_response_at IS NOT NULL OR first_response_breached IS TRUE
--   no prazo  = first_response_breached IS FALSE
--   violada   = first_response_breached IS TRUE
--   pendente  = sem desfecho
-- A autoria por agente segue a MESMA regra da RPC `sla_first_response_by_actor`
-- (DASH-022): quem respondia no instante da primeira resposta, com queda para o
-- dono atual do contato quando não há evento — assim o total por agente fecha com
-- o que a tela já mostrava.
--
-- `p_since` nulo = período inteiro (filtro em `conversation_sla.created_at`, o
-- mesmo do cliente). SECURITY INVOKER: a RLS de `conversation_sla` continua valendo
-- para quem chama, como na leitura direta que esta RPC substitui.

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
        SELECT coalesce(ev.to_agent_id, ev.from_agent_id)
        FROM public.conversation_events ev
        WHERE ev.contact_id = b.contact_id
          AND ev.event_type IN ('agent', 'transfer', 'queue_transfer', 'transfer_to_human')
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
