-- 20261205140000_crm_outbox_semear_segredos
--
-- CRM-OUTBOX — a fila public.crm_sync_outbox estava PARADA EM PRODUCAO.
--
-- Causa medida (05/12/2026, producao):
--   * feature_flags['crm.integration'] = true  (ligado)
--   * public.crm_sync_outbox: 474 pending, 6 failed, 1 dead_letter
--   * public.crm_sync_outbox_cron_enabled() = FALSE
--
-- Por que FALSE: a migration 20261016011302 (HZ5-25) agenda os jobs
-- 'crm-sync-outbox' e 'crm-sync-outbox-cleanup', mas o proprio comentario dela
-- diz que os dois segredos sao criados MANUALMENTE no Vault:
--     crm_sync_outbox_url
--     crm_sync_outbox_cron_secret
-- Enquanto eles nao existirem, crm_sync_outbox_cron_enabled() e FALSE e
-- trigger_crm_sync_outbox() retorna 0 — nenhum item sai da fila, nenhum e
-- apagado. Foi exatamente esse passo manual que nao aconteceu.
--
-- O que esta migration faz:
--   1. Semeia crm_sync_outbox_url com a URL da Edge crm-integration
--      (contrato da 20261016011302: o job posta em
--      /functions/v1/crm-integration com action de processar outbox).
--   2. Semeia crm_sync_outbox_cron_secret com valor aleatorio de 32 bytes,
--      apenas se ausente.
--   3. Nao toca em agenda (os jobs ja foram criados pela 20261016011302);
--      o gate passa a avaliar TRUE no proximo tick.
--
-- ACAO DO DONO (uma vez, obrigatoria): o valor de
-- crm_sync_outbox_cron_secret precisa ser igual ao CRON_SECRET da Edge
-- crm-integration (e o que index.ts:451 compara). Para conferir/definir:
--     SELECT decrypted_secret FROM vault.decrypted_secrets
--      WHERE name = 'crm_sync_outbox_cron_secret';
-- e gravar o mesmo valor em Edge Functions > crm-integration > Secrets >
-- CRON_SECRET. Ate la, o job roda, leva 401 e os 474 itens continuam na fila
-- (nada e perdido: o claim so marca em_processamento com lease de 5 min).
--
-- Rollback:
--   DELETE FROM vault.secrets WHERE name IN
--     ('crm_sync_outbox_url','crm_sync_outbox_cron_secret');

DO $$
BEGIN
  IF to_regclass('vault.secrets') IS NULL
     OR to_regprocedure('vault.create_secret(text,text,text)') IS NULL THEN
    RAISE NOTICE 'CRM-OUTBOX: Vault ausente neste ambiente — segredos nao semeados.';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'crm_sync_outbox_url') THEN
    PERFORM vault.create_secret(
      'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/crm-integration',
      'crm_sync_outbox_url',
      'HZ5-25: Edge que drena public.crm_sync_outbox (processOutbox)'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'crm_sync_outbox_cron_secret') THEN
    PERFORM vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'crm_sync_outbox_cron_secret',
      'HZ5-25: x-cron-secret do job crm-sync-outbox (deve igualar CRON_SECRET da edge crm-integration)'
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'CRM-OUTBOX: segredos nao semeados (%)', SQLERRM;
END
$$
