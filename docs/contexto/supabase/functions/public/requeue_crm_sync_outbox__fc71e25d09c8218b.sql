CREATE OR REPLACE FUNCTION public.requeue_crm_sync_outbox(p_status text DEFAULT 'failed'::text, p_error_code text DEFAULT NULL::text, p_limit integer DEFAULT 500)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_rows integer;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF p_status NOT IN ('failed', 'dead_letter') THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = '22023';
  END IF;

  WITH d AS (
    SELECT id, row_number() OVER (ORDER BY created_at) AS rn
    FROM public.crm_sync_outbox
    WHERE status = p_status
      AND (p_error_code IS NULL OR last_error_code = p_error_code)
    ORDER BY created_at
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 500), 1), 5000)
  )
  UPDATE public.crm_sync_outbox q
  SET status = 'pending',
      cadastro_waits = 0,
      available_at = now() + make_interval(secs => 900 + (d.rn * 30)::integer),
      locked_at = NULL, locked_by = NULL, updated_at = now()
  FROM d WHERE q.id = d.id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$function$
