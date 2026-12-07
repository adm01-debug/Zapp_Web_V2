CREATE OR REPLACE FUNCTION public.trigger_auto_close_conversations()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_cron_secret text;
  v_anon_key text;
BEGIN
  SELECT decrypted_secret INTO v_cron_secret
  FROM vault.decrypted_secrets WHERE name = 'auto_close_conversations_cron_secret' LIMIT 1;

  IF v_cron_secret IS NULL THEN
    RAISE EXCEPTION 'auto_close_conversations: segredo dedicado ausente no Vault';
  END IF;

  SELECT decrypted_secret INTO v_anon_key
  FROM vault.decrypted_secrets WHERE name = 'zapp_anon_key' LIMIT 1;

  -- Sem a anon key o gateway recusa com 401 antes da edge: falhar aqui deixa o
  -- motivo em cron.job_run_details em vez de um POST perdido a cada 15 min.
  IF v_anon_key IS NULL THEN
    RAISE EXCEPTION 'auto_close_conversations: zapp_anon_key ausente no Vault (gateway recusaria o POST)';
  END IF;

  PERFORM net.http_post(
    url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/auto-close-conversations',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_anon_key,
      'Authorization', 'Bearer ' || v_anon_key,
      'x-cron-secret', v_cron_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
END;
$function$
