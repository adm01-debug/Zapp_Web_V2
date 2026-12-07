-- O POST do tick para a edge ai-jobs-worker usava timeout_milliseconds := 30000,
-- mas o worker processa um lote de trabalhos de IA e passa dos 30 s sempre que ha
-- fila. Resultado medido em producao (07/12/2026): ~25 registros por hora em
-- net._http_response com status_code NULL e "Timeout of 30000 ms reached" — um por
-- tick com trabalho. A requisicao 56809 foi capturada em voo em
-- net.http_request_queue e confirmada como a do ai-jobs-worker; no mesmo instante
-- talkx-scheduler, talkx-storage-purge e crm-integration responderam 200.
--
-- Dois efeitos: o historico de rede nao distingue mais "worker demorou" de "worker
-- quebrou", e o pg_net cancela a conexao no meio do lote, o que pode abortar a
-- invocacao e deixar trabalho pela metade. 120 s cabe na duracao maxima da edge e
-- cobre o lote completo. Nada mais muda: mesmas credenciais, mesmo corpo, mesmos
-- cabecalhos, mesmo GRANT.
CREATE OR REPLACE FUNCTION public.trigger_ai_jobs_tick()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_anon_key    text;
  v_cron_secret text;
begin
  perform set_config('request.jwt.claim.role', 'service_role', true);

  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'service_role_required' using errcode = '42501';
  end if;

  select decrypted_secret into v_anon_key
    from vault.decrypted_secrets where name = 'zapp_anon_key' limit 1;
  select decrypted_secret into v_cron_secret
    from vault.decrypted_secrets where name = 'ai_jobs_cron_secret' limit 1;

  if v_anon_key is null or v_cron_secret is null then
    return;  -- sem credencial configurada não há como invocar a edge
  end if;

  perform net.http_post(
    url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/ai-jobs-worker',
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_anon_key,
      'Authorization', 'Bearer ' || v_anon_key,
      'x-cron-secret', v_cron_secret
    ),
    timeout_milliseconds := 120000
  );
end;
$function$;

REVOKE ALL ON FUNCTION public.trigger_ai_jobs_tick() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trigger_ai_jobs_tick() TO service_role;
