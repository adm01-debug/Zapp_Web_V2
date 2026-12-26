-- L-04 / IA-107 — MOTOR DE FLUXOS DO CHATBOT.
--
-- Contexto: o editor de fluxos (src/components/chatbot/*) salva `chatbot_flows.nodes`
-- e `chatbot_flows.edges` desde 20260315151618, mas NADA lia o grafo. A edge
-- `chatbot-l1` é um agente de IA por conexão e usa `chatbot_flows` apenas para saber se
-- existe fluxo `ai_l1` ativo; `chatbot_executions` não tinha um único escritor. O aviso
-- `ChatbotHonestNotice` existia justamente para declarar que "os fluxos visuais ainda não
-- respondem sozinhos" — ou seja: funcionalidade vendida na UI, sem motor.
--
-- Esta migration entrega o lado de banco do motor:
--   1. colunas que a execução precisa para continuar de onde parou (conexão, prazo do nó
--      Aguardar, passo contado e avisos do grafo);
--   2. índices para as duas leituras do motor (execução pausada do contato e retomadas
--      vencidas do tick);
--   3. `bump_chatbot_flow_execution` — incremento atômico de `execution_count` /
--      `last_executed_at`, que a UI já exibe e ninguém atualizava;
--   4. `get_chatbot_engine_cron_secret` + segredo no Vault + job `chatbot-engine-resume`
--      de minuto em minuto, que retoma execuções paradas num Aguardar.
--
-- Sem o item 4, todo fluxo com espera ficaria pausado para sempre (o webhook só acorda o
-- motor quando chega mensagem; o contato em silêncio nunca acorda nada).
--
-- Classe: contrato (ALTER TABLE + FUNCTIONS + cron). Aplicar ANTES do deploy das edges:
--   o webhook novo grava `whatsapp_connection_id`/`resume_at`/`steps`/`warnings`; sem as
--   colunas o insert da execução é recusado (o motor já falha fechado e o webhook segue,
--   mas nenhuma execução é registrada).
--
-- rollback: as colunas novas são nullable (exceto `steps`, com default) e nenhum consumidor
--   lê dado antigo delas; reverter = `ALTER TABLE ... DROP COLUMN` nas quatro, `DROP
--   FUNCTION` nas duas funções e `cron.unschedule('chatbot-engine-resume')`. O segredo do
--   Vault pode ficar (não é lido por mais ninguém).

ALTER TABLE public.chatbot_executions
  ADD COLUMN IF NOT EXISTS whatsapp_connection_id UUID REFERENCES public.whatsapp_connections(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resume_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS steps INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS warnings JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.chatbot_executions.whatsapp_connection_id IS
  'Conexão em que o fluxo rodou. O motor só retoma execução da MESMA conexão do contato.';
COMMENT ON COLUMN public.chatbot_executions.resume_at IS
  'Instante em que um nó Aguardar vence. Preenchido só quando status = paused e o nó é delay.';
COMMENT ON COLUMN public.chatbot_executions.steps IS
  'Nós percorridos nesta execução (guarda contra grafo em laço).';
COMMENT ON COLUMN public.chatbot_executions.warnings IS
  'Avisos do grafo que não interrompem o fluxo (ação desconhecida, resposta inválida).';

-- Execução pausada do contato (retomada por resposta) e tick de retomadas vencidas.
CREATE INDEX IF NOT EXISTS idx_chatbot_executions_contato_pausada
  ON public.chatbot_executions (contact_id, whatsapp_connection_id)
  WHERE status = 'paused';

CREATE INDEX IF NOT EXISTS idx_chatbot_executions_retomada
  ON public.chatbot_executions (resume_at)
  WHERE status = 'paused' AND resume_at IS NOT NULL;

-- Incremento atômico da contagem que a tela de fluxos mostra.
CREATE OR REPLACE FUNCTION public.bump_chatbot_flow_execution(p_flow_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF p_flow_id IS NULL THEN
    RAISE EXCEPTION 'flow_id_obrigatorio' USING ERRCODE = '22023';
  END IF;
  UPDATE public.chatbot_flows
     SET execution_count = COALESCE(execution_count, 0) + 1,
         last_executed_at = now()
   WHERE id = p_flow_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'fluxo_inexistente' USING ERRCODE = '22023';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.bump_chatbot_flow_execution(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bump_chatbot_flow_execution(UUID) TO service_role;

-- Segredo de máquina do tick (mesmo molde de 20260930240000_cron_secret_dedicado_l5):
-- valor aleatório no Vault, lido a cada tick pela subquery do job. Rotacionar = UPDATE no
-- Vault, sem reaplicar migration.
CREATE OR REPLACE FUNCTION public.get_chatbot_engine_cron_secret()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'vault', 'pg_temp'
AS $function$
DECLARE
  v_secret TEXT;
BEGIN
  SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets
   WHERE name = 'chatbot_engine_cron_secret'
   LIMIT 1;
  RETURN v_secret;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_chatbot_engine_cron_secret() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_chatbot_engine_cron_secret() TO service_role;

DO $seed$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'chatbot_engine_cron_secret') THEN
    PERFORM vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'chatbot_engine_cron_secret',
      'L-04 — credencial do cron chatbot-engine-resume (retomada de fluxos pausados em Aguardar)'
    );
  END IF;
END;
$seed$;

-- Reagendamento reexecutável (mesma ideia de apply_zapp_cron_secrets_l5): depois de um
-- restore ou de um clone, refazer é `SELECT public.apply_chatbot_engine_cron();`.
CREATE OR REPLACE FUNCTION public.apply_chatbot_engine_cron()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'cron', 'vault'
AS $function$
BEGIN
  IF (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'chatbot_engine_cron_secret') IS NULL THEN
    RAISE EXCEPTION 'chatbot_engine_cron_secret_ausente'
      USING HINT = 'Aplique 20261209130000_l04_motor_de_fluxos_chatbot.sql (ela cria o segredo no Vault).';
  END IF;

  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'chatbot-engine-resume';
  PERFORM cron.schedule(
    'chatbot-engine-resume',
    '* * * * *',
    $cmd$
  SELECT net.http_post(
    url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/chatbot-engine',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'chatbot_engine_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  ) AS request_id
  $cmd$
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.apply_chatbot_engine_cron() FROM PUBLIC, anon, authenticated;

SELECT public.apply_chatbot_engine_cron();
