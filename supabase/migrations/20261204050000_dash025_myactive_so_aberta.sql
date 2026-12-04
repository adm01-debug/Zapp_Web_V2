-- DASH-025 — "Minhas Conversas Ativas" conta só o que está em atendimento.
--
-- Sintoma: `myActive` excluía apenas 'resolved'/'archived'. Conversa em 'closed',
-- 'pending' ou 'waiting' continuava somando no card do agente, então o número não
-- batia com o "Conversas Abertas" (que já usa `conversation_status = 'open'`) e
-- nunca zerava — o agente via "ativas" em conversa que ele não está atendendo.
--
-- Correção: `myActive` passa a exigir `conversation_status = 'open'`, o mesmo estado
-- que o resto do painel chama de aberta. O ESTOQUE (`pending`, `open`, `waiting`,
-- `inService`) e o FLUXO (`avgResponse`, `slaRate`) ficam como estão (DASH-024).
--
-- Origem: vigente no banco = 20261129171000_dash024_estoque_x_fluxo.sql.
-- Assinatura, retorno, STABLE, `search_path` idênticos; CREATE OR REPLACE preserva
-- dono e ACLs (nenhum GRANT/REVOKE).

CREATE OR REPLACE FUNCTION public.dashboard_contact_counts(
  p_since timestamptz DEFAULT NULL,
  p_until timestamptz DEFAULT NULL,
  p_queue uuid DEFAULT NULL,
  p_agent uuid DEFAULT NULL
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
  -- ESTOQUE: mesmo recorte de fila/agente, sem data.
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
    -- DASH-025: "ativa" = em atendimento, o mesmo estado que o painel chama de aberta.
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
