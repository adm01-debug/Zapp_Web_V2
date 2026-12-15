-- DASH-025 — "Minhas ativas" conta conversa concluída como ativa.
--
-- Sintoma: `myActive` do `dashboard_contact_counts` filtrava
-- `conversation_status NOT IN ('resolved', 'archived')`. Qualquer OUTRO estado —
-- inclusive um rótulo desconhecido, herdado ou gravado por integração — contava
-- como "ativa": o agente via número que não corresponde a nada que ele pode
-- atender. Os cards `open`/`pending` da mesma RPC já exigem estado explícito e a
-- tela chama de "ativas" o que está em atendimento.
--
-- Correção: `myActive` passa a exigir `conversation_status = 'open'` — a mesma
-- régua do card `open`. Resolvida, arquivada ou estado fora da lista deixam de
-- contar. Nada mais muda (assinatura, retorno, ACLs, `total`, `pending`,
-- `queues`, `avgResponse`, `slaRate`).
--
-- Rollback (executável): reaplicar
--   supabase/migrations/20261129171000_dash024_estoque_x_fluxo.sql
-- (é um CREATE OR REPLACE com o corpo anterior).

CREATE OR REPLACE FUNCTION public.dashboard_contact_counts(
  p_since timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_until timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_queue uuid DEFAULT NULL::uuid,
  p_agent uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  WITH effective AS MATERIALIZED (
    SELECT
      public.is_admin_or_supervisor(auth.uid()) AS is_staff,
      CASE WHEN public.is_admin_or_supervisor(auth.uid())
           THEN p_agent
           ELSE public.get_profile_id_for_user(auth.uid())
      END AS agent
  ),
  -- ESTOQUE: mesmo recorte de fila/agente da versão anterior, sem data.
  estoque AS MATERIALIZED (
    SELECT c.id, c.queue_id, c.assigned_to, c.conversation_status
    FROM contacts c, effective e
    WHERE (p_queue IS NULL OR c.queue_id = p_queue)
      AND ((e.is_staff AND e.agent IS NULL) OR c.assigned_to = e.agent)
      AND c.deleted_at IS NULL
  ),
  -- FLUXO: registros de SLA do período (o fato é a entrada da conversa).
  sla_periodo AS (
    SELECT DISTINCT ON (s.contact_id)
      s.contact_id, s.first_message_at, s.first_response_at, s.first_response_breached
    FROM conversation_sla s
    WHERE (p_since IS NULL OR s.first_message_at >= p_since)
      AND (p_until IS NULL OR s.first_message_at <= p_until)
    ORDER BY s.contact_id, s.first_message_at DESC
  ),
  per_queue AS (
    SELECT
      f.queue_id,
      count(*) FILTER (WHERE f.assigned_to IS NULL
                         AND f.conversation_status NOT IN ('resolved', 'archived')) AS waiting,
      count(*) FILTER (WHERE f.assigned_to IS NOT NULL
                         AND f.conversation_status NOT IN ('resolved', 'archived')) AS in_service,
      round((avg(EXTRACT(EPOCH FROM (st.first_response_at - st.first_message_at)))
             FILTER (WHERE st.first_response_at IS NOT NULL))::numeric) AS avg_response,
      round((100.0 * count(*) FILTER (WHERE st.first_response_breached IS FALSE)
             / NULLIF(count(*) FILTER (WHERE st.contact_id IS NOT NULL), 0))::numeric) AS sla_rate
    FROM estoque f
    LEFT JOIN sla_periodo st ON st.contact_id = f.id
    WHERE f.queue_id IS NOT NULL
    GROUP BY f.queue_id
  )
  SELECT jsonb_build_object(
    -- funil do recorte: respeita a data como antes (contatos criados/movidos no período)
    'total', (SELECT count(*) FROM contacts c, effective e
               WHERE (p_queue IS NULL OR c.queue_id = p_queue)
                 AND ((e.is_staff AND e.agent IS NULL) OR c.assigned_to = e.agent)
                 AND (p_since IS NULL OR c.updated_at >= p_since)
                 AND (p_until IS NULL OR c.updated_at <= p_until)
                 AND c.deleted_at IS NULL),
    'open', (SELECT count(*) FROM estoque WHERE assigned_to IS NOT NULL AND conversation_status = 'open'),
    'pending', (SELECT count(*) FROM estoque WHERE assigned_to IS NULL AND queue_id IS NOT NULL AND conversation_status NOT IN ('resolved', 'archived')),
    -- DASH-025: "ativas" = em atendimento (open). Concluída/arquivada/estado
    -- desconhecido não é trabalho do agente.
    'myActive', (SELECT count(*) FROM estoque
                  WHERE assigned_to = public.get_profile_id_for_user(auth.uid())
                    AND conversation_status = 'open'),
    'queues', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'queueId', queue_id,
        'waiting', waiting,
        'inService', in_service,
        'avgResponse', avg_response,
        'slaRate', sla_rate
      ))
      FROM per_queue
    ), '[]'::jsonb)
  );
$function$;

COMMENT ON FUNCTION public.dashboard_contact_counts(timestamptz, timestamptz, uuid, uuid) IS
  'DASH-024/025: estoque (total/open/pending/myActive/waiting/inService) sem filtro de data; fluxo (avgResponse/slaRate) pelo fato do periodo. myActive conta so conversation_status = open.';

REVOKE ALL ON FUNCTION public.dashboard_contact_counts(timestamptz, timestamptz, uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.dashboard_contact_counts(timestamptz, timestamptz, uuid, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.dashboard_contact_counts(timestamptz, timestamptz, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dashboard_contact_counts(timestamptz, timestamptz, uuid, uuid) TO service_role;