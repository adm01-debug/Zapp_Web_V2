CREATE OR REPLACE FUNCTION public.trigger_crm_sync_outbox()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_url text; v_secret text; v_pendentes bigint;
BEGIN
  IF NOT public.crm_sync_outbox_cron_enabled() THEN
    -- Flag ligada + segredos ausentes + fila com trabalho = configuracao
    -- incoerente. Antes isso saia como 'succeeded' a cada 2 min; agora o motivo
    -- fica no historico do job e chega a tela de tarefas agendadas.
    IF EXISTS (SELECT 1 FROM public.feature_flags WHERE key = 'crm.integration' AND enabled IS TRUE)
       AND NOT (
         EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'crm_sync_outbox_url')
         AND EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'crm_sync_outbox_cron_secret')
       )
    THEN
      SELECT count(*) INTO v_pendentes
      FROM public.crm_sync_outbox
      WHERE status = 'pending' AND available_at <= now();

      IF v_pendentes > 0 THEN
        RAISE EXCEPTION 'crm_sync_outbox: integracao ligada na flag, % item(ns) na fila e segredos do Vault ausentes (crm_sync_outbox_url / crm_sync_outbox_cron_secret) — registre os segredos ou desligue a flag crm.integration', v_pendentes;
      END IF;
    END IF;

    RETURN 0;
  END IF;

  SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name='crm_sync_outbox_url' LIMIT 1;
  SELECT decrypted_secret INTO v_secret FROM vault.decrypted_secrets WHERE name='crm_sync_outbox_cron_secret' LIMIT 1;
  IF v_url IS NULL OR v_secret IS NULL THEN RETURN 0; END IF;
  PERFORM net.http_post(url:=v_url, body:=jsonb_build_object('action','processOutbox'), headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',v_secret), timeout_milliseconds:=30000);
  RETURN 1;
END;
$function$
