CREATE OR REPLACE FUNCTION public.trigger_csat_dispatch()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_cron_secret text;
  v_anon_key text;
BEGIN
  -- Convite parado além da janela de resposta (72 h) não faz mais sentido: encerra.
  UPDATE public.csat_surveys
     SET status = 'failed'
   WHERE status = 'scheduled'
     AND send_at < now() - interval '72 hours';

  -- Nada devido: não chama a edge (evita 1440 invocações/dia sem efeito).
  IF NOT EXISTS (
    SELECT 1 FROM public.csat_surveys WHERE status = 'scheduled' AND send_at <= now()
  ) THEN
    RETURN;
  END IF;

  SELECT decrypted_secret INTO v_cron_secret
  FROM vault.decrypted_secrets WHERE name = 'csat_dispatch_cron_secret' LIMIT 1;
  IF v_cron_secret IS NULL THEN
    RAISE EXCEPTION 'csat_dispatch: segredo dedicado ausente no Vault';
  END IF;

  SELECT decrypted_secret INTO v_anon_key
  FROM vault.decrypted_secrets WHERE name = 'zapp_anon_key' LIMIT 1;
  IF v_anon_key IS NULL THEN
    RAISE EXCEPTION 'csat_dispatch: zapp_anon_key ausente no Vault (gateway recusaria o POST)';
  END IF;

  PERFORM net.http_post(
    url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/csat-dispatch',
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
