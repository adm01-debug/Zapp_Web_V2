CREATE OR REPLACE FUNCTION public.get_chatbot_engine_cron_secret()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'vault', 'pg_temp'
AS $function$
DECLARE
  v_secret TEXT;
BEGIN
  SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets
   WHERE name = 'chatbot_engine_cron_secret'
   LIMIT 1;
  RETURN v_secret;
END;
$function$
