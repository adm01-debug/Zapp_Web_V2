-- DASH-013 — "pendentes da fila" do agente: `pending` é SEMPRE zero para ele.
--
-- Sintoma: em `dashboard_contact_counts`, `estoque` já recorta `assigned_to` para
-- o próprio perfil quando quem chama não é staff (o card é do agente), e em
-- seguida `pending` exige `assigned_to IS NULL` — as duas condições juntas nunca
-- são verdadeiras. O card "Pendentes" do agente mostrava 0 com conversa na fila.
--
-- Correção: `pending` passa a ser o que está na fila E sem responsável, como
-- antes (é essa a definição usada por `QueueService.fetchWaitingCounts` e pelos
-- alertas de fila), mas a contagem NÃO herda mais o recorte de agente: para o
-- agente é a fila inteira — é ela que ele pode pegar. Staff sem `p_agent`
-- continua contando o total; staff com `p_agent` conta o que está na fila.
-- `myActive`, `open`, `waiting`, `inService` e `total` ficam inalterados.
--
-- Assinatura, retorno, SECURITY/STABLE, `search_path` e ACLs idênticos à versão
-- vigente (20261129171000). Nenhum GRANT/REVOKE: CREATE OR REPLACE preserva dono
-- e permissões.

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
  -- ESTOQUE: mesmo recorte de fila/agente da versão anterior, sem data.
  estoque AS MATERIALIZED (
    SELECT c.id, c.queue_id, c.assigned_to, c.conversation_status
    FROM contacts c, effective e
    WHERE (p_queue IS NULL OR c.queue_id = p_queue)
      AND ((e.is_staff AND e.agent IS NULL) OR c.assigned_to = e.agent)
      AND c.deleted_at IS NULL
  ),
  -- FILA (DASH-013): o que está sem responsável e ainda não foi encerrado, nas
  -- filas do recorte — sem o filtro de agente, que é o que zerava o card.
  fila AS MATERIALIZED (
    SELECT c.queue_id
    FROM contacts c
    WHERE c.deleted_at IS NULL
      AND c.assigned_to IS NULL
      AND c.queue_id IS NOT NULL
      AND c.conversation_status NOT IN ('resolved', 'archived')
      AND (p_queue IS NULL OR c.queue_id = p_queue)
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
    'pending', (SELECT count(*) FROM fila),
    'myActive', (SELECT count(*) FROM estoque
                  WHERE assigned_to = public.get_profile_id_for_user(auth.uid())
                    AND conversation_status NOT IN ('resolved', 'archived')),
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
  'Contagens do dashboard. DASH-013: "pending" é a fila (sem responsável, não encerrada) do recorte de fila, sem recorte de agente — antes era sempre 0 para o agente.';
