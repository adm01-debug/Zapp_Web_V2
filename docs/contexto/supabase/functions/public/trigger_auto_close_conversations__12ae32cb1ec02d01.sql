CREATE OR REPLACE FUNCTION public.trigger_auto_close_conversations()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_cron_secret text;
BEGIN
  SELECT decrypted_secret INTO v_cron_secret
  FROM vault.decrypted_secrets WHERE name = 'auto_close_conversations_cron_secret' LIMIT 1;

  IF v_cron_secret IS NULL THEN
    RAISE EXCEPTION 'auto_close_conversations: segredo dedicado ausente no Vault';
  END IF;

  PERFORM net.http_post(
    url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/auto-close-conversations',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', v_cron_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
END;
$function$
