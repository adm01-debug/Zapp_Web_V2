CREATE OR REPLACE FUNCTION public.sla_mon_resolve_answered()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_total integer := 0;
BEGIN
  -- Sem JWT no pg_cron: mesma marca de papel da varredura (o UPDATE passa pelas RLS).
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);

  WITH respondidos AS (
    UPDATE public.sla_alert_events e
       SET resolved_at = now()
     WHERE e.alert_type = 'first_response'
       AND e.resolved_at IS NULL
       AND EXISTS (
             SELECT 1
               FROM public.conversation_sla cs
              WHERE cs.contact_id = e.contact_id
                AND cs.first_response_at IS NOT NULL
                AND cs.first_response_at > e.created_at - interval '1 minute'
           )
    RETURNING e.id
  )
  SELECT count(*) INTO v_total FROM respondidos;

  RETURN v_total;
END;
$function$
