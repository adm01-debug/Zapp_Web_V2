-- 20261204250000_crm_outbox_cron_silencio
-- O job 'crm-sync-outbox' (1-59/2, a cada 2 min) roda e marca 'succeeded' sem
-- fazer nada ha mais de dois meses. Medido em producao (leitura, 07/12/2026):
--   public.crm_sync_outbox: 474 'pending' (de 26/09 a 05/10, attempt_count = 0),
--   6 'failed' e 1 'dead_letter' (CRM_NOT_SYNCED);
--   public.feature_flags: crm.integration enabled = true, rollout 100%;
--   vault.decrypted_secrets: 'crm_sync_outbox_url' e
--   'crm_sync_outbox_cron_secret' NAO EXISTEM.
--
-- CAUSA DO SILENCIO: trigger_crm_sync_outbox() chama
-- crm_sync_outbox_cron_enabled(), que devolve false quando qualquer um dos dois
-- segredos falta, e a funcao faz `RETURN 0` sem avisar. O pg_cron registra
-- 'succeeded' porque a funcao retornou. Resultado: a integracao esta LIGADA na
-- flag, tem fila acumulada e nunca processa — e nenhuma tela mostrava isso.
--
-- CORRECAO (so a funcao de disparo; a de leitura nao muda): quando a flag esta
-- ligada, os segredos faltam E existe item elegivel na fila, a execucao FALHA com
-- motivo. A falha aparece em cron.job_run_details e, por consequencia, na aba
-- "Tarefas agendadas" (admin_list_cron_jobs passou a devolver failures_7d e
-- last_failure_message em 20261204230000). Fila vazia continua silenciosa: nao
-- ha o que processar, logo nao ha o que avisar. Flag desligada tambem continua
-- silenciosa: ai o silencio e a configuracao desejada.
--
-- Nenhum segredo entra no arquivo; nada e gravado; nenhuma tabela, coluna, policy
-- ou grant muda.
--
-- rollback: reaplicar o corpo anterior (sem o bloco de verificacao), ou seja
--   CREATE OR REPLACE FUNCTION public.trigger_crm_sync_outbox() ... com
--   `IF v_url IS NULL OR v_secret IS NULL THEN RETURN 0; END IF;`.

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
$function$;

REVOKE ALL ON FUNCTION public.trigger_crm_sync_outbox() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trigger_crm_sync_outbox() TO service_role;
