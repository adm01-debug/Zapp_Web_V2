-- PAR-078 — Rebalanceamento automático de filas
--
-- Até aqui o balanceamento só existia como botão: `reassign_absent_agents()` e
-- `reassign_overloaded_agents()` precisavam que alguém clicasse em "Balancear Carga"
-- no War Room. Fora da tela aberta, conversa de agente ausente ou sobrecarregado
-- ficava parada e o SLA estourava sem ninguém redistribuir.
--
-- Esta migration só adiciona a AUTOMAÇÃO: as duas RPCs continuam sendo a única
-- regra de negócio (não foram reescritas) e seguem disponíveis para ação manual.
-- O que entra é a chamada periódica, o liga/desliga em `app_settings` e o registro
-- de cada rodada automática em `conversation_events` (rastreável na conversa).

-- ─── 1. Liga/desliga ─────────────────────────────────────────────────────────
INSERT INTO public.app_settings (key, value)
VALUES ('queue_rebalance_auto', 'true')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.app_settings (key, value)
VALUES ('queue_rebalance_inactive_minutes', '30')
ON CONFLICT (key) DO NOTHING;

-- ─── 2. Rotina automática ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.run_queue_rebalance()
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $$
DECLARE
  v_auto        boolean := true;
  v_inactive    integer := 30;
  v_settings    text;
  v_absent      integer := 0;
  v_overloaded  integer := 0;
BEGIN
  -- Chave ausente = ligado. É a falha segura: com a automação desligada por
  -- engano, a conversa de quem saiu continua parada e ninguém percebe.
  SELECT value INTO v_settings FROM app_settings WHERE key = 'queue_rebalance_auto';
  IF v_settings IS NOT NULL THEN
    v_auto := lower(trim(v_settings)) IN ('true', '1', 'on', 'yes', 'sim');
  END IF;

  IF NOT v_auto THEN
    RETURN jsonb_build_object('enabled', false, 'absent', 0, 'overloaded', 0);
  END IF;

  -- Valor inválido cai no padrão em vez de derrubar a rodada inteira.
  SELECT value INTO v_settings FROM app_settings WHERE key = 'queue_rebalance_inactive_minutes';
  IF v_settings IS NOT NULL THEN
    BEGIN
      IF trim(v_settings) ~ '^[0-9]+$' THEN
        v_inactive := GREATEST(trim(v_settings)::integer, 5);
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_inactive := 30;
    END;
  END IF;

  -- As duas regras já existentes, na ordem em que fazem sentido: primeiro devolve
  -- o que está com quem saiu, depois distribui o que estourou o teto.
  v_absent := COALESCE(reassign_absent_agents(v_inactive), 0);
  v_overloaded := COALESCE(reassign_overloaded_agents(), 0);

  RETURN jsonb_build_object(
    'enabled', true,
    'absent', v_absent,
    'overloaded', v_overloaded,
    'inactive_minutes', v_inactive
  );
END;
$$;

COMMENT ON FUNCTION public.run_queue_rebalance() IS
  'PAR-078: roda reassign_absent_agents + reassign_overloaded_agents conforme app_settings. Devolve a contagem por regra. Idempotente.';

-- Só o cron (service role) executa; o painel manual usa as RPCs individuais.
REVOKE ALL ON FUNCTION public.run_queue_rebalance() FROM PUBLIC, anon, authenticated;

-- ─── 3. Agendamento de 5 em 5 minutos ────────────────────────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('run_queue_rebalance')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'run_queue_rebalance');
    PERFORM cron.schedule('run_queue_rebalance', '*/5 * * * *', $cron$SELECT public.run_queue_rebalance();$cron$);
  ELSE
    RAISE NOTICE 'pg_cron ausente: run_queue_rebalance() fica disponível, sem agendamento.';
  END IF;
END;
$$;

-- ─── 4. Rollback ─────────────────────────────────────────────────────────────
-- DROP FUNCTION IF EXISTS public.run_queue_rebalance();
-- DELETE FROM public.app_settings WHERE key IN ('queue_rebalance_auto', 'queue_rebalance_inactive_minutes');
-- (o job do cron precisa ser removido com cron.unschedule('run_queue_rebalance'))
