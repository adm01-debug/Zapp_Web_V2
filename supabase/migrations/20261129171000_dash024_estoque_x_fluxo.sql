-- DASH-024 — "estoque" (o que está aberto AGORA) não pode ser filtrado pela data.
--
-- Sintoma: `dashboard_contact_counts` aplicava `p_since`/`p_until` em
-- `c.updated_at` sobre o MESMO conjunto que alimenta `pending`, `open`, `inService`,
-- `waiting` e `myActive`. Uma conversa aberta ontem e sem movimento hoje sumia do
-- card "Pendentes" e da fila — o número caía, mas a conversa continuava lá.
--
-- Correção: dois conjuntos, cada um respondendo à pergunta certa.
--   * ESTOQUE (`total`, `open`, `pending`, `myActive`, `waiting`, `inService`) —
--     estado atual: só filtra fila/agente, nunca data. `myActive` também deixa de
--     contar conversa arquivada/resolvida como "ativa".
--   * FLUXO (`avgResponse`, `slaRate`) — só faz sentido no período: continua com
--     `p_since`/`p_until`, mas agora pelo `first_message_at` do SLA (o fato: a
--     conversa ENTRou no período), não pelo `updated_at` do contato.
-- `total` mantém a semântica de "contatos do recorte": com p_since/p_until ele
-- continua sendo contatos criados/movidos no período, para não quebrar o funil.
--
-- Assinatura, retorno, SECURITY/STABLE, `search_path` e ACLs idênticos à versão
-- vigente (20261006064630). Nenhum GRANT/REVOKE emitido: CREATE OR REPLACE preserva
-- dono e permissões.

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
