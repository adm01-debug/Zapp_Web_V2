-- 20261205192000_ia049_outbox_consumo_ia
--
-- IA-049 — "registro de consumo nunca perdido": fechamento do último elo.
--
-- Estado conferido (05/12/2026, código + migrations):
--   * public.ai_usage_outbox ............ 20261008210159_ia_usage_outbox_duravel
--   * public.outbox_events (ia.stats) ... 20261009012702_ia_outbox_stats_hmac
--   * drenagem agendada ................. 20261103223000_ai_usage_outbox_drain_cron
--     (cron 'ai-usage-outbox-drain' postando em ai-usage-outbox-drain com o
--      segredo 'ai_usage_outbox_drain_cron_secret' do Vault)
--   * assinatura HMAC de cada evento .... _shared/ai-usage.ts (fail-closed sem
--     `AI_OUTBOX_HMAC_SECRET`)
--
-- O que faltava: o segredo `AI_OUTBOX_HMAC_SECRET` era criado MANUALMENTE no
-- Vault, então em produção a Edge ia fail-closed e NENHUM evento `ia.stats`
-- entrava em outbox_events. As tabelas existiam, a fila drenava, a estatística
-- não era gravada — o "consumo perdido" que o item pede para eliminar.
--
-- Esta migration semeia o segredo no Vault, apenas se ausente, com 32 bytes
-- aleatórios. Nada de rotação: vault.update_secret continua sendo o caminho.
--
-- AÇÃO DO DONO (uma vez): gravar o MESMO valor em
-- Edge Functions > Secrets > AI_OUTBOX_HMAC_SECRET para as edges que emitem
-- stats de IA. Enquanto os dois lados não baterem, o evento vai para
-- outbox_events com status 'pendente' de verificação (a rotina de conferência
-- do painel sinaliza) — o log essencial em ai_usage_logs não muda.
--   SELECT decrypted_secret FROM vault.decrypted_secrets
--    WHERE name = 'AI_OUTBOX_HMAC_SECRET';
--
-- Rollback:
--   DELETE FROM vault.secrets WHERE name = 'AI_OUTBOX_HMAC_SECRET';

DO $$
BEGIN
  IF to_regclass('vault.secrets') IS NULL
     OR to_regprocedure('vault.create_secret(text,text,text)') IS NULL THEN
    RAISE NOTICE 'IA-049: Vault ausente neste ambiente — segredo nao semeado.';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'AI_OUTBOX_HMAC_SECRET') THEN
    PERFORM vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'AI_OUTBOX_HMAC_SECRET',
      'IA-049: assina os eventos ia.stats de public.outbox_events (Edge _shared/ai-usage.ts)'
    );
  END IF;
END;
$$;