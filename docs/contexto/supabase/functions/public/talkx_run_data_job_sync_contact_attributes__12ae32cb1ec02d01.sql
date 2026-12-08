CREATE OR REPLACE FUNCTION public.talkx_run_data_job_sync_contact_attributes()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_scheduler_url text;
  v_anon_key      text;
  v_cron_secret   text;
  v_edge_url      text;
BEGIN
  SELECT decrypted_secret INTO v_scheduler_url
    FROM vault.decrypted_secrets WHERE name = 'talkx_scheduler_url' LIMIT 1;
  SELECT decrypted_secret INTO v_anon_key
    FROM vault.decrypted_secrets WHERE name = 'talkx_anon_key' LIMIT 1;
  v_cron_secret := public.get_talkx_cron_secret();

  -- Fail-safe: sem segredo/URL, ou URL fora do formato esperado, não dispara nada.
  IF v_scheduler_url IS NULL OR v_anon_key IS NULL OR v_cron_secret IS NULL THEN
    RETURN;
  END IF;

  v_edge_url := regexp_replace(v_scheduler_url, '/talkx-scheduler$', '/talkx-data-jobs');
  IF v_edge_url = v_scheduler_url THEN
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := v_edge_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_anon_key,
      'Authorization', 'Bearer ' || v_anon_key,
      'x-cron-secret', v_cron_secret
    ),
    -- 30s: a varredura é em lotes; o teto evita segurar a conexão do pg_cron.
    timeout_milliseconds := 30000
  );
EXCEPTION WHEN OTHERS THEN
  -- Agendador nunca derruba o pg_cron nem marca falha no job.
  NULL;
END;
$function$
