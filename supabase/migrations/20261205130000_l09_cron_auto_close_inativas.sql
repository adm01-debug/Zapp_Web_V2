-- 20261205130000_l09_cron_auto_close_inativas
--
-- L-09 (P1) — Auto-fechamento de conversas inativas: AGENDAMENTO VERSIONADO.
--
-- Causa medida (05/12/2026):
--   * A Edge `auto-close-conversations` existe, está completa e protegida
--     (x-cron-secret em tempo constante OU JWT de admin/supervisor) — invocação
--     sem credencial responde 401, confirmado em produção.
--   * A configuração `auto_close_config` é editável em Configurações > Automação
--     (AutoCloseSettings.tsx + useAutoCloseConversations.ts) e é lida pelo front.
--   * NÃO existia nenhuma migration com `cron.schedule` chamando a Edge, e
--     'auto-close-conversations' não consta da lista de jobs versionados.
--   Resultado: a configuração era salva e nunca aplicada — fila acumulava
--   conversas mortas e SLA/indicadores ficavam distorcidos.
--
-- O que esta migration faz:
--   1. Cria o segredo de máquina no Vault (`auto_close_cron_secret`) se ainda não
--      existir, com valor aleatório (pgcrypto), nunca hardcodado aqui.
--   2. Agenda `auto-close-conversations-diario` (1x/dia, 06:10 BRT) via pg_cron,
--      LENDO o segredo do Vault em runtime.
--   3. Só agenda se o segredo existir — sem segredo o job levaria 401 (fail-closed)
--      e morreria em silêncio; melhor não criar job do que criar job morto.
--
-- Operação (ação do dono, uma vez):
--   O valor de `auto_close_cron_secret` precisa ser igual ao `CRON_SECRET` da Edge
--   `auto-close-conversations`. Para isso:
--     SELECT decrypted_secret FROM vault.decrypted_secrets
--      WHERE name = 'auto_close_cron_secret';
--   e definir esse mesmo valor em Supabase > Edge Functions > Secrets > CRON_SECRET.
--   Enquanto não forem iguais, o job roda e recebe 401 (visível em cron.job_run_details).
--   Alternativa sem segredo: a Edge aceita JWT de admin/supervisor, mas o cron não
--   guarda JWT de pessoa — por isso o caminho do segredo é o correto.
--
-- Idempotência: cron.schedule com jobname existente = UPDATE da agenda.
--
-- Rollback:
--   SELECT cron.unschedule('auto-close-conversations-diario');
--   DELETE FROM vault.secrets WHERE name = 'auto_close_cron_secret';

-- ---------------------------------------------------------------------------
-- 1) Segredo de máquina no Vault (criado apenas se ausente; valor aleatório)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  -- Checa a função real (não a extensão): funciona com supabase_vault, com
  -- schema vault pré-criado e em replay local sem Vault.
  IF to_regclass('vault.secrets') IS NOT NULL
     AND to_regprocedure('vault.create_secret(text,text,text)') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'auto_close_cron_secret') THEN
      PERFORM vault.create_secret(
        encode(gen_random_bytes(32), 'hex'),
        'auto_close_cron_secret',
        'L-09: x-cron-secret da Edge auto-close-conversations (deve igualar CRON_SECRET da Edge)'
      );
    END IF;
  ELSE
    RAISE NOTICE 'L-09: extensao supabase_vault ausente — segredo nao criado neste ambiente.';
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'L-09: nao foi possivel criar o segredo no Vault (%)', SQLERRM;
END
$$;

-- ---------------------------------------------------------------------------
-- 2) Agendamento (só quando pg_cron existe e o segredo está disponível)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_tem_segredo boolean := false;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'L-09: pg_cron ausente — agendamento nao aplicado neste ambiente.';
    RETURN;
  END IF;

  BEGIN
    v_tem_segredo := to_regclass('vault.decrypted_secrets') IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM vault.decrypted_secrets WHERE name = 'auto_close_cron_secret'
      );
  EXCEPTION WHEN OTHERS THEN
    v_tem_segredo := false;
  END;

  IF NOT v_tem_segredo THEN
    RAISE NOTICE 'L-09: segredo auto_close_cron_secret ausente no Vault — job nao agendado (evita job fadado a 401).';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'auto-close-conversations-diario') THEN
    PERFORM cron.unschedule('auto-close-conversations-diario');
  END IF;

  PERFORM cron.schedule(
    'auto-close-conversations-diario',
    '10 9 * * *',   -- 09:10 UTC = 06:10 BRT (fora do horário de pico de atendimento)
    $cron$
      SELECT net.http_post(
        url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/auto-close-conversations',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'auto_close_cron_secret')
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 120000
      );
    $cron$
  );
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'L-09: agendamento nao aplicado (%) — cron fica para o ambiente.', SQLERRM;
END
$$;
