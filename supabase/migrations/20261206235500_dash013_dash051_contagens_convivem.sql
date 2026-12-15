-- DASH-013 x DASH-051 — as duas correcoes de `dashboard_contact_counts` convivem.
--
-- As duas migrations nasceram de ramos diferentes e a mais nova partiu da versao
-- da DASH-024, nao da DASH-051. Efeito no banco: o `CREATE OR REPLACE` da
-- DASH-051 (20261204180000) apagou o fix da DASH-013 (20261204080000) e o card
-- "Pendentes" do agente voltou a mostrar 0 com conversa na fila.
--
-- Esta migration refaz a funcao juntando os dois fixes, sem tocar em assinatura,
-- retorno, SECURITY/STABLE, `search_path` nem ACLs (CREATE OR REPLACE preserva
-- dono e permissoes):
--   * DASH-013 -- `pending` sai da CTE `fila` (sem responsavel, nao encerrada,
--     recorte de fila, SEM recorte de agente): e a fila que o agente pode pegar.
--   * DASH-051 -- `sla_rate` por fila usa o mesmo denominador do painel
--     (`first_response_at IS NOT NULL OR first_response_breached IS TRUE`):
--     conversa pendente fica fora do numerador E do divisor.
--
-- Rollback: DROP FUNCTION public.dashboard_contact_counts(timestamptz, timestamptz, uuid, uuid);
--           CREATE OR REPLACE a versao anterior (20261204180000) -- nunca para menos.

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
      -- DASH-051: mesmo denominador do painel de SLA (slaFirstResponse.ts / R2-SLA-001):
      -- só as conversas com desfecho de 1ª resposta (no prazo ou violadas). Pendente
      -- não entra — antes o divisor era `st.contact_id IS NOT NULL` (todas as que
      -- tinham linha de SLA), penalizando a taxa com conversa ainda sem resposta.
      round((100.0 * count(*) FILTER (WHERE st.first_response_breached IS FALSE)
             / NULLIF(count(*) FILTER (WHERE st.first_response_at IS NOT NULL
                                         OR st.first_response_breached IS TRUE), 0))::numeric) AS sla_rate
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
