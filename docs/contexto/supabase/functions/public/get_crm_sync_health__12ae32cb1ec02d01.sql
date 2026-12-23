CREATE OR REPLACE FUNCTION public.get_crm_sync_health()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_result jsonb;
  v_motor  jsonb;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND COALESCE(public.is_admin_or_supervisor(auth.uid()), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'insufficient_privilege' USING ERRCODE = '42501';
  END IF;

  -- Estado do motor: o que tem de estar de pe para a fila drenar. Nomes de segredo apenas;
  -- nenhum valor decifrado e lido aqui.
  SELECT jsonb_build_object(
    'can_drain', COALESCE(public.crm_sync_outbox_cron_enabled(), false),
    'flag_enabled', COALESCE(
      (SELECT flag.enabled FROM public.feature_flags AS flag WHERE flag.key = 'crm.integration'),
      false
    ),
    'has_url_secret', EXISTS (
      SELECT 1 FROM vault.secrets AS secret WHERE secret.name = 'crm_sync_outbox_url'
    ),
    'has_cron_secret', EXISTS (
      SELECT 1 FROM vault.secrets AS secret WHERE secret.name = 'crm_sync_outbox_cron_secret'
    ),
    'cron_job_active', COALESCE(
      (SELECT job.active FROM cron.job AS job WHERE job.jobname = 'crm-sync-outbox'),
      false
    ),
    'cron_last_run_at', (
      SELECT max(run.start_time)
        FROM cron.job_run_details AS run
        JOIN cron.job AS job ON job.jobid = run.jobid
       WHERE job.jobname = 'crm-sync-outbox'
         AND run.start_time >= now() - interval '1 day'
    ),
    'cron_last_status', (
      SELECT run.status
        FROM cron.job_run_details AS run
        JOIN cron.job AS job ON job.jobid = run.jobid
       WHERE job.jobname = 'crm-sync-outbox'
         AND run.start_time >= now() - interval '1 day'
       ORDER BY run.start_time DESC
       LIMIT 1
    )
  ) INTO v_motor;

  SELECT jsonb_build_object(
    'pending', count(*) FILTER (WHERE status = 'pending'),
    'processing', count(*) FILTER (WHERE status = 'processing'),
    'failed', count(*) FILTER (WHERE status = 'failed'),
    'dead_letter', count(*) FILTER (WHERE status = 'dead_letter'),
    'succeeded_24h', count(*) FILTER (
      WHERE status = 'succeeded' AND completed_at >= now() - interval '24 hours'
    ),
    'succeeded_without_link', count(*) FILTER (
      WHERE status = 'succeeded'
        AND (external_contact_id IS NULL OR contact_id IS NULL OR NOT EXISTS (
          SELECT 1 FROM public.crm_contact_links l
          WHERE l.zapp_contact_id = crm_sync_outbox.contact_id
            AND l.external_contact_id = crm_sync_outbox.external_contact_id
        ))
    ),
    'never_attempted', count(*) FILTER (
      WHERE status = 'pending' AND attempt_count = 0 AND available_at <= now()
    ),
    'oldest_ready_age_seconds', COALESCE(
      floor(extract(epoch FROM now() - min(created_at) FILTER (
        WHERE (status IN ('pending', 'failed') AND available_at <= now())
           OR (status = 'processing' AND locked_at < now() - interval '5 minutes')
      )))::bigint,
      0
    ),
    'motor', v_motor,
    'generated_at', now()
  ) INTO v_result
  FROM public.crm_sync_outbox;

  RETURN v_result;
END;
$function$
