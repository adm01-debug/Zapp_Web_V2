CREATE OR REPLACE FUNCTION public.dashboard_active_conversations(p_since timestamp with time zone, p_agent_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT jsonb_build_object(
    'activeConversations', (
      SELECT count(DISTINCT m.contact_id)
      FROM public.messages m
      WHERE m.created_at >= p_since
        AND m.contact_id IS NOT NULL
        AND (p_agent_id IS NULL OR m.agent_id = p_agent_id)
    )
  );
$function$
