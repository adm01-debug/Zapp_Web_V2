-- =============================================================================================
-- CRM-MOTOR — get_crm_sync_health passa a dizer POR QUE a fila nao drena
-- versao 20261204170000
--
-- Classe: ADITIVA no contrato (acrescenta a chave `motor` ao jsonb de retorno; nenhuma chave
-- existente muda de nome, tipo ou significado). CREATE OR REPLACE de uma funcao. Nao cria,
-- altera nem remove tabela, coluna, policy, trigger, indice, job ou grant.
-- Rollback: reaplicar o bloco CREATE OR REPLACE FUNCTION public.get_crm_sync_health da
-- 20260908220000_harden_crm_sync_outbox_leases.sql (corpo sem `motor` e sem `never_attempted`).
--
-- DEFEITO MEDIDO (banco oficial tnnnlkbymytvtqngbbqh, 06/12/2026 14:25 UTC, somente leitura)
--   A fila `crm_sync_outbox` tem 481 itens nunca concluidos; 474 deles estao em `pending` com
--   attempt_count = 0, available_at no passado e locked_at nulo — ou seja, NUNCA foram sequer
--   tentados. O item mais novo e de 07/10/2026: ~60 dias parados.
--
--   O job `crm-sync-outbox` (a cada 2 min) esta `active` e registra `succeeded`. Ele chama
--   `public.trigger_crm_sync_outbox()`, cuja primeira linha e
--   `IF NOT public.crm_sync_outbox_cron_enabled() THEN RETURN 0; END IF`. Medido:
--
--     crm_sync_outbox_cron_enabled() = false
--     feature_flags['crm.integration'].enabled = true
--     vault.secrets 'crm_sync_outbox_url'          -> NAO EXISTE
--     vault.secrets 'crm_sync_outbox_cron_secret'  -> NAO EXISTE
--
--   Resultado: o cron roda 720x por dia, sai no primeiro IF, e o pg_cron grava "succeeded".
--   A integracao aparece LIGADA (flag true) e o monitor aparece VERDE, com a fila parada.
--   A aba "Sincronizacao CRM" (20261205120000 + CrmSyncHealthPanel) mostrava a fila parada
--   mas nao tinha como dizer a causa: quem olhava concluia "defeito no dreno", quando o que
--   falta e credencial no cofre.
--
-- O QUE ESTA MIGRATION FAZ
--   Acrescenta ao retorno a chave `motor`, com o estado do que precisa estar de pe para a fila
--   drenar: a flag, a PRESENCA de cada segredo no cofre, o job do pg_cron e sua ultima
--   execucao, e `can_drain` (o proprio crm_sync_outbox_cron_enabled()).
--   NENHUM VALOR DE SEGREDO E LIDO OU DEVOLVIDO: so `EXISTS` sobre `vault.secrets.name`.
--   A leitura de cron.job_run_details e limitada a 1 dia para usar o indice de start_time.
--
-- EFEITO NO NEGOCIO
--   A tela deixa de dizer so "a fila esta parada" e passa a dizer "a integracao esta ligada
--   mas sem credencial no cofre, por isso nada sai" — que e o unico diagnostico que leva a
--   acao (o dono cadastra os dois segredos, ou desliga a flag).
-- =============================================================================================

CREATE OR REPLACE FUNCTION public.get_crm_sync_health()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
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
$function$;

COMMENT ON FUNCTION public.get_crm_sync_health() IS
  'Saude da fila crm_sync_outbox para a aba Telemetria > Sincronizacao CRM. Alem das contagens, devolve `motor` (flag crm.integration, presenca dos dois segredos no cofre, job crm-sync-outbox e ultima execucao, can_drain) e `never_attempted`, para a tela dizer POR QUE a fila nao drena. Nenhum valor de segredo e lido: so EXISTS sobre vault.secrets.name. Admin/supervisor ou service_role.';
