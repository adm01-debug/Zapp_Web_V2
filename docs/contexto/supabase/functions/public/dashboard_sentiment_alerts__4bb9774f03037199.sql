CREATE OR REPLACE FUNCTION public.dashboard_sentiment_alerts(p_since timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(id uuid, entity_id uuid, created_at timestamp with time zone, details jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    a.id,
    a.entity_id,
    a.created_at,
    CASE
      WHEN a.details IS NULL THEN NULL::jsonb
      ELSE COALESCE(
        (
          SELECT jsonb_object_agg(e.key, e.value)
          FROM jsonb_each(a.details) AS e(key, value)
          WHERE e.key IN (
            'contact_name',
            'sentiment_score',
            'consecutive_low',
            'agent_name',
            'message',
            'email_sent'
          )
        ),
        '{}'::jsonb
      )
    END AS details
  FROM public.audit_logs a
  WHERE public.is_admin_or_supervisor(auth.uid())
    AND a.action = 'sentiment_alert'
    AND (p_since IS NULL OR a.created_at >= p_since)
  ORDER BY a.created_at DESC;
$function$
