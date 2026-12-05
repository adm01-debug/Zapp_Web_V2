-- ============================================================================
-- X038 · agendador do job de atributos do CRM (talkx_data_jobs.sync_contact_attributes)
--
-- O QUE ESTAVA QUEBRADO (conferido no banco de produção em 2026-12-04, via REST):
--   public.talkx_data_jobs tinha a linha `sync_contact_attributes` (360 min,
--   enabled = true) com last_started_at e last_finished_at NULOS. O job existia,
--   o RPC de escrita existia (talkx_apply_contact_attributes_batch, migration
--   20261129181000_x038), mas NADA disparava a varredura: as colunas de CRM da
--   projeção talkx_contact_attributes (relationship_stage, relationship_score,
--   crm_sentiment, lead_source) nunca eram preenchidas, então o filtro por
--   estágio de relacionamento do Talk X devolvia zero e o card "Jobs de dados"
--   mostrava "nunca executou" — corretamente.
--
-- O QUE ESTA MIGRATION FAZ:
--   1. Recria public.talkx_run_data_job_sync_contact_attributes(), o corpo que o
--      pg_cron executa: lê o segredo do Vault e faz net.http_post na edge
--      talkx-data-jobs. Best-effort por natureza (EXCEPTION WHEN OTHERS): uma
--      falha de rede do agendador não pode derrubar o job nem o pg_cron.
--   2. Agenda em '*/15 * * * *'. O disparo é frequente de propósito e NÃO
--      substitui o intervalo do job: a edge lê `interval_minutes` (360) e
--      devolve `skipped: not_due` sem tocar no banco. Assim o primeiro disparo
--      roda na hora e os seguintes respeitam o ciclo configurado — e mudar o
--      intervalo no banco (sem DDL) passa a valer sozinho.
--   3. Desativa a linha órfã de `recompute_purchase_metrics`. Ela é lixo de
--      decisão antiga do produto: a migration 20261103201500 removeu o módulo
--      de pagamentos e fez DROP FUNCTION talkx_recompute_purchase_metrics(),
--      mas a linha do job ficou viva e o painel acusava "nunca executou"
--      eternamente. É DESATIVAÇÃO, não deleção: o histórico fica preservado e
--      basta um UPDATE para reativar se o módulo voltar.
--
-- A URL deriva do segredo que já existe no Vault (talkx_scheduler_url →
-- /talkx-data-jobs), mesmo padrão do talkx-storage-purge: nenhum literal de
-- produção e nenhum segredo novo. Se o segredo não tiver o sufixo esperado, o
-- agendamento é PULADO (fail-safe) e a função não faz requisição nenhuma.
--
-- Rollback:
--   SELECT cron.unschedule('talkx-data-jobs-sync-attrs');
--   DROP FUNCTION IF EXISTS public.talkx_run_data_job_sync_contact_attributes();
--   UPDATE public.talkx_data_jobs SET enabled = true WHERE job = 'recompute_purchase_metrics';
--
-- Sem BEGIN/COMMIT de topo: o replay/gateway controla a transação.
-- ============================================================================

-- ============================================================================
-- 1) Corpo executado pelo pg_cron
-- ============================================================================
CREATE OR REPLACE FUNCTION public.talkx_run_data_job_sync_contact_attributes()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $fn$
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
$fn$;

COMMENT ON FUNCTION public.talkx_run_data_job_sync_contact_attributes() IS
  'X038 · dispara a edge talkx-data-jobs (job sync_contact_attributes). Best-effort; o intervalo real (360 min) é respeitado pela edge via talkx_data_jobs.';

REVOKE ALL ON FUNCTION public.talkx_run_data_job_sync_contact_attributes() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.talkx_run_data_job_sync_contact_attributes() TO service_role;

-- ============================================================================
-- 2) Agendador (só quando pg_cron existe — replay local não o tem)
-- ============================================================================
DO $$
BEGIN
  -- X036 (20261205160000) passou a despachar `talkx_data_jobs` por dentro do banco
  -- a cada 15 min; com o despachante presente, este crón da edge vira duplicidade
  -- (os dois respeitam o mesmo intervalo, mas um dos dois vira ruído/batida perdida).
  IF to_regprocedure('public.talkx_run_data_jobs(boolean)') IS NOT NULL THEN
    RAISE NOTICE 'X038: despachante talkx_run_data_jobs presente — cron da edge não agendado (X036 cobre).';
  ELSIF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    -- cron.schedule com o mesmo nome ja faz UPDATE no pg_cron; o unschedule previo
    -- garante que uma mudanca de expressao valha tambem em reaplicacao.
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'talkx-data-jobs-sync-attrs') THEN
      PERFORM cron.unschedule('talkx-data-jobs-sync-attrs');
    END IF;
    PERFORM cron.schedule(
      'talkx-data-jobs-sync-attrs',
      '*/15 * * * *',
      $cron$SELECT public.talkx_run_data_job_sync_contact_attributes();$cron$
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'X038: agendamento pg_cron nao aplicado (%) — funcao criada, cron fica para o ambiente.', SQLERRM;
END
$$;

-- ============================================================================
-- 3) Job órfão: desativa (não apaga) o recompute_purchase_metrics removido em 2026-11-03
-- ============================================================================
UPDATE public.talkx_data_jobs
   SET enabled = false,
       updated_at = now()
 WHERE job = 'recompute_purchase_metrics'
   AND enabled = true;