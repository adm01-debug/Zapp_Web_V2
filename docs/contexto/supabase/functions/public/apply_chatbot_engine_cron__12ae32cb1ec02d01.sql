CREATE OR REPLACE FUNCTION public.apply_chatbot_engine_cron()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'cron', 'vault'
AS $function$
BEGIN
  IF (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'chatbot_engine_cron_secret') IS NULL THEN
    RAISE EXCEPTION 'chatbot_engine_cron_secret_ausente'
      USING HINT = 'Aplique 20261209130000_l04_motor_de_fluxos_chatbot.sql (ela cria o segredo no Vault).';
  END IF;

  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'chatbot-engine-resume';
  PERFORM cron.schedule(
    'chatbot-engine-resume',
    '* * * * *',
    $cmd$
  SELECT net.http_post(
    url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/chatbot-engine',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'chatbot_engine_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  ) AS request_id
  $cmd$
  );
END;
$function$
