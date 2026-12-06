-- 20261130150000_auto_close_conversations_cron
-- PK-22 (docs/audits/funcionalidades-pendentes-2026-11-28/11-paridade-v3.md):
-- nada em produção chama supabase/functions/auto-close-conversations — a rotina só
-- roda se alguém disparar manualmente. Este job fecha a cadeia.
--
-- Segredo DEDICADO (padrão Multiplix / ai_usage_outbox_drain_cron), NÃO o CRON_SECRET
-- de projeto: `CRON_SECRET` já é compartilhado por VÁRIAS outras edges
-- (crm-integration, gmail-cron-sync, searchbox-budget-alert, cleanup-rate-limit-logs)
-- via secret de projeto (supabase secrets set, ver .github/workflows/deploy-functions.yml)
-- e não é legível por esta migration — não há como garantir que um valor novo
-- combine com o que já está configurado lá sem arriscar quebrar esses outros
-- consumidores. Em vez disso: o pg_cron lê este segredo DEDICADO do Vault a cada
-- tick e a edge lê a MESMA linha via RPC SECURITY DEFINER (supabase/functions/
-- auto-close-conversations/index.ts, authorizeCaller) — sem depender de ninguém
-- sincronizar `CRON_SECRET` manualmente. A edge aceita OU o CRON_SECRET de projeto
-- (se um dia bater) OU este segredo dedicado; o cron deste job só manda o dedicado.
--
-- Cadência 15 min (inatividade é medida em horas; não precisa de tick por minuto).
--
-- Janela esperada no merge: se esta migration aplicar antes do deploy do código desta
-- PR, o tick chama a RPC get_auto_close_conversations_cron_secret antes dela existir
-- no código da edge — tolerável (a edge cai no CRON_SECRET de projeto, que falha
-- fechado se não bater, e o pg_cron só tenta de novo no próximo tick). Não agendar
-- antes do merge: Regra 8, apply manual pela sessão principal (docs/agentes/banco.md).
--
-- rollback: SELECT cron.unschedule('auto-close-conversations-trigger');
--   DROP FUNCTION IF EXISTS public.trigger_auto_close_conversations();
--   DROP FUNCTION IF EXISTS public.get_auto_close_conversations_cron_secret();
--   (o segredo pode ficar no Vault — não vaza pelo comando do job)

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'auto_close_conversations_cron_secret') THEN
    PERFORM vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'auto_close_conversations_cron_secret',
      'Credencial de maquina do cron de auto-close-conversations (pg_cron -> edge, PK-22). Gerada in-db 2026-11-30. NUNCA logar.'
    );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.get_auto_close_conversations_cron_secret()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT decrypted_secret
  FROM vault.decrypted_secrets
  WHERE name = 'auto_close_conversations_cron_secret'
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.get_auto_close_conversations_cron_secret() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_auto_close_conversations_cron_secret() TO service_role;

CREATE OR REPLACE FUNCTION public.trigger_auto_close_conversations()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
$$;

REVOKE ALL ON FUNCTION public.trigger_auto_close_conversations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trigger_auto_close_conversations() TO service_role;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'auto-close-conversations-trigger';

SELECT cron.schedule(
  'auto-close-conversations-trigger',
  '*/15 * * * *',
  'SELECT public.trigger_auto_close_conversations()'
);
