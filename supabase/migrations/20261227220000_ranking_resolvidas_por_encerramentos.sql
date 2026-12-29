-- O ranking mostrava 0 resolvidas: dashboard_leaderboard contava
-- as linhas 'resolution' de agent_achievements, que nada mais grava (ultima em
-- 27/09/2026). A contagem passa a vir de conversation_closures, por closed_by, dentro
-- do periodo, com a mesma regra de warroom_agent_today. XP continua
-- vindo de agent_achievements; assinatura, SECURITY INVOKER, search_path, trava de
-- papel e grants nao mudam (CREATE OR REPLACE preserva a ACL).
--
-- Rollback: reaplicar o CREATE OR REPLACE FUNCTION public.dashboard_leaderboard de
-- 20261003272707_reconcile_local_replay_with_canonical.sql.

CREATE OR REPLACE FUNCTION public.dashboard_leaderboard(p_period text DEFAULT 'week'::text, p_limit integer DEFAULT 10)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_since  timestamptz;
  v_result jsonb;
BEGIN
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RETURN '[]'::jsonb;
  END IF;

  v_since := CASE p_period
    WHEN 'today' THEN date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'
    WHEN 'month' THEN (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') - interval '29 days') AT TIME ZONE 'America/Sao_Paulo'
    WHEN 'all'   THEN '-infinity'::timestamptz
    ELSE              (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') - interval '6 days') AT TIME ZONE 'America/Sao_Paulo'
  END;

  WITH xp_period AS MATERIALIZED (
    SELECT profile_id,
           coalesce(sum(xp_earned), 0) AS xp
    FROM public.agent_achievements
    WHERE earned_at >= v_since
    GROUP BY profile_id
  ),
  resolved_period AS MATERIALIZED (
    -- Mesma regra do dashboard_kpi / warroom_agent_today: DISTINCT contact_id
    -- (reabrir e encerrar de novo nao conta 2x). Encerramento sem autor
    -- (rotina automatica, closed_by NULL) nao conta para ninguem.
    SELECT closed_by AS profile_id, count(DISTINCT contact_id) AS resolved
    FROM public.conversation_closures
    WHERE closed_by IS NOT NULL AND created_at >= v_since
    GROUP BY closed_by
  ),
  messages_period AS MATERIALIZED (
    SELECT agent_id AS profile_id, count(*) AS messages_handled
    FROM public.messages
    WHERE created_at >= v_since AND sender = 'agent' AND agent_id IS NOT NULL
    GROUP BY agent_id
  ),
  response_period AS MATERIALIZED (
    SELECT ct.assigned_to AS profile_id,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (cs.first_response_at - cs.first_message_at))) AS median_response_seconds
    FROM public.conversation_sla cs
    JOIN public.contacts ct ON ct.id = cs.contact_id
    WHERE cs.first_message_at >= v_since AND cs.first_response_at IS NOT NULL AND ct.assigned_to IS NOT NULL
    GROUP BY ct.assigned_to
  ),
  csat_period AS MATERIALIZED (
    SELECT agent_id AS profile_id,
           (count(*) FILTER (WHERE rating >= 4))::numeric / count(*) * 100 AS csat_percent
    FROM public.csat_surveys
    WHERE created_at >= v_since AND agent_id IS NOT NULL
    GROUP BY agent_id
  ),
  ranked AS (
    SELECT
      ast.profile_id,
      p.name,
      p.avatar_url AS avatar,
      p.is_active AS is_online,
      ast.level,
      ast.current_streak AS streak,
      ast.achievements_count,
      coalesce(x.xp, 0) AS xp,
      coalesce(rs.resolved, 0) AS conversations_resolved,
      coalesce(m.messages_handled, 0) AS messages_handled,
      coalesce(round(r.median_response_seconds)::int, 0) AS avg_response_time,
      coalesce(round(c.csat_percent)::int, 0) AS satisfaction
    FROM public.agent_stats ast
    JOIN public.profiles p ON p.id = ast.profile_id
    LEFT JOIN xp_period x ON x.profile_id = ast.profile_id
    LEFT JOIN resolved_period rs ON rs.profile_id = ast.profile_id
    LEFT JOIN messages_period m ON m.profile_id = ast.profile_id
    LEFT JOIN response_period r ON r.profile_id = ast.profile_id
    LEFT JOIN csat_period c ON c.profile_id = ast.profile_id
  )
  SELECT coalesce(jsonb_agg(t), '[]'::jsonb) INTO v_result
  FROM (
    SELECT *, row_number() OVER (ORDER BY xp DESC, conversations_resolved DESC) AS rank
    FROM ranked
    ORDER BY xp DESC, conversations_resolved DESC
    LIMIT p_limit
  ) t;

  RETURN v_result;
END;
$function$;
