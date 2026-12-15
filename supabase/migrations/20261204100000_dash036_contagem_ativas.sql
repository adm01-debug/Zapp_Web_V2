-- DASH-036: conversas ativas contadas no banco (DISTINCT), sem cap de 5.000 linhas.
--
-- Antes, `useRealtimeDashboard` lia `messages` da última hora com `.limit(5000)` e contava os
-- `contact_id` distintos no navegador: acima de 5.000 mensagens na hora o número travava no que
-- coube na página (subcontagem silenciosa conforme o volume crescia).
CREATE OR REPLACE FUNCTION public.dashboard_active_conversations(
  p_since timestamptz,
  p_agent_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = 'public', 'pg_temp'
AS $$
  SELECT jsonb_build_object(
    'activeConversations', (
      SELECT count(DISTINCT m.contact_id)
      FROM public.messages m
      WHERE m.created_at >= p_since
        AND m.contact_id IS NOT NULL
        AND (p_agent_id IS NULL OR m.agent_id = p_agent_id)
    )
  );
$$;

COMMENT ON FUNCTION public.dashboard_active_conversations(timestamptz, uuid) IS
  'DASH-036: conversas ativas (contact_id distintos em messages desde p_since, opcionalmente de um agente). Mesmo recorte da leitura do painel; conta no servidor para não depender do teto de linhas do PostgREST.';

GRANT EXECUTE ON FUNCTION public.dashboard_active_conversations(timestamptz, uuid) TO authenticated;
