-- API de integracao do Zapp Web V2 — webhooks de SAIDA (entrega de eventos para sistemas internos).
--
-- Decisao do dono (14/12/2026): todos os sistemas da Promo conversam com o Zapp para falar com
-- colaborador. O lado de ENTRADA ja existe (`integration-messages`, PR #4014: send-text e send-media
-- autenticados por ZAPP_INTEGRATION_API_KEY). Falta o lado de SAIDA: hoje nenhum sistema consegue
-- saber que a mensagem foi entregue, lida ou falhou — tem que consultar por polling ou nao sabe.
--
-- Esta migration cria a assinatura de webhook: quem assina escolhe evento e URL; cada mensagem que muda
-- de status gera uma linha em `webhook_deliveries`; a edge `webhook-dispatch` entrega assinada em
-- HMAC-SHA256, com retry e dead-letter. Nao cria credencial nova: reusa integration_clients/agents.
--
-- Segredo de assinatura: NAO fica na tabela. Vive no Vault por sistema cliente (nome
-- `webhook_secret_<id>`); a edge so le pela RPC `api_webhook_get_secret` (service_role), entao um
-- vazamento do banco nao permite forjar webhook. Gerar/rotacionar = `api_webhook_set_secret`.
--
-- Rollback (na ordem):
--   SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'webhook-dispatch-tick';
--   drop function if exists public.trigger_webhook_dispatch();
--   drop function if exists public.get_webhook_dispatch_cron_secret();
--   drop function if exists public.api_webhook_purge_revoked();
--   drop function if exists public.api_webhook_get_secret(uuid);
--   drop function if exists public.api_webhook_set_secret(uuid);
--   drop function if exists public.webhook_claim_deliveries(text, integer);
--   drop function if exists public.webhook_complete_delivery(uuid, text, boolean, text, integer, timestamptz);
--   drop function if exists public.api_webhook_remove(uuid);
--   drop function if exists public.api_webhook_register(uuid, text, text, text[]);
--   drop function if exists public.api_webhook_list();
--   drop trigger if exists trg_api_webhook_on_message_insert on public.messages;
--   drop trigger if exists trg_api_webhook_on_message_status on public.messages;
--   drop function if exists public.api_webhook_fanout_message();
--   drop table if exists public.webhook_deliveries;
--   drop table if exists public.webhook_subscriptions;
--
-- Sem BEGIN/COMMIT: o runner aplica numa transacao unica.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
-- 1) Assinaturas -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.webhook_subscriptions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  integration_client_id uuid NOT NULL,
  url text NOT NULL,
  description text,
  events text[] NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  revoked_at timestamptz,
  last_success_at timestamptz,
  last_failure_at timestamptz,
  consecutive_failures integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT webhook_subscriptions_url_chk CHECK (
    url ~ '^https://[^[:space:]]+$'
    AND length(url) <= 2048
    AND url !~ '^https://(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2[0-9]|3[01])\.)'
  ),
  CONSTRAINT webhook_subscriptions_events_chk CHECK (
    cardinality(events) BETWEEN 1 AND 5
    AND events <@ ARRAY[
      'message.sent', 'message.delivered', 'message.read', 'message.failed', 'message.received'
    ]::text[]
  ),
  CONSTRAINT webhook_subscriptions_url_unique UNIQUE (integration_client_id, url)
);

COMMENT ON TABLE public.webhook_subscriptions IS
  'URLs que um sistema cliente do Zapp assina para receber evento de mensagem. O segredo de assinatura fica no Vault (webhook_secret_<id>), nunca nesta tabela.';
COMMENT ON COLUMN public.webhook_subscriptions.events IS
  'Eventos assinados: message.sent, message.delivered, message.read, message.failed, message.received.';

CREATE INDEX IF NOT EXISTS webhook_subscriptions_active_idx
  ON public.webhook_subscriptions (integration_client_id)
  WHERE is_active AND revoked_at IS NULL;

-- A credencial por sistema (integration_clients) nasce na migration do gateway de integracao.
-- A FK e criada quando ela existe; enquanto nao existir, a coluna fica sem FK e o vinculo e
-- adicionado automaticamente na proxima aplicacao deste arquivo.
DO $do$
BEGIN
  IF to_regclass('public.integration_clients') IS NULL THEN
    RAISE NOTICE 'integration_clients ausente: FK de webhook_subscriptions adiada';
  ELSIF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'webhook_subscriptions_client_fk'
       AND conrelid = 'public.webhook_subscriptions'::regclass
  ) THEN
    ALTER TABLE public.webhook_subscriptions
      ADD CONSTRAINT webhook_subscriptions_client_fk
      FOREIGN KEY (integration_client_id) REFERENCES public.integration_clients(id) ON DELETE CASCADE;
  END IF;
END
$do$;

-- 2) Entregas ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.webhook_deliveries (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  subscription_id uuid NOT NULL REFERENCES public.webhook_subscriptions(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  message_id uuid NOT NULL,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CONSTRAINT webhook_deliveries_status_chk CHECK (status IN ('pending', 'delivering', 'delivered', 'failed')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_attempt_at timestamptz,
  last_status_code integer,
  last_error text,
  claim_token text,
  claim_expires_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT webhook_deliveries_one_per_event UNIQUE (subscription_id, event_type, message_id)
);

COMMENT ON TABLE public.webhook_deliveries IS
  'Fila de entrega dos webhooks de saida. claim_token/claim_expires_at evitam entrega dupla quando duas execucoes da edge disputam a mesma linha.';
COMMENT ON COLUMN public.webhook_deliveries.payload IS
  'Corpo enviado ao assinante: ids, tipo e status. Nunca carrega texto da mensagem nem telefone/dado pessoal.';

CREATE INDEX IF NOT EXISTS webhook_deliveries_due_idx
  ON public.webhook_deliveries (next_attempt_at)
  WHERE status IN ('pending', 'delivering');

CREATE INDEX IF NOT EXISTS webhook_deliveries_subscription_idx
  ON public.webhook_deliveries (subscription_id, created_at DESC);

-- 3) RLS ---------------------------------------------------------------------------------
ALTER TABLE public.webhook_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_deliveries ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.webhook_subscriptions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.webhook_deliveries FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.webhook_subscriptions TO authenticated;
GRANT SELECT ON public.webhook_deliveries TO authenticated;
GRANT ALL ON public.webhook_subscriptions TO service_role;
GRANT ALL ON public.webhook_deliveries TO service_role;

DROP POLICY IF EXISTS webhook_subscriptions_admin_read ON public.webhook_subscriptions;
CREATE POLICY webhook_subscriptions_admin_read ON public.webhook_subscriptions
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

DROP POLICY IF EXISTS webhook_deliveries_admin_read ON public.webhook_deliveries;
CREATE POLICY webhook_deliveries_admin_read ON public.webhook_deliveries
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

-- 4) Criacao/remocao de assinatura -------------------------------------------------------
-- Chamada pela edge (service_role) depois de autenticar a credencial do sistema cliente.
-- O segredo de assinatura NAO fica nesta tabela: vive no Vault por sistema cliente (api_webhook_set_secret).
CREATE OR REPLACE FUNCTION public.api_webhook_register(
  p_integration_client_id uuid,
  p_url text,
  p_description text,
  p_events text[]
) RETURNS uuid
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_id uuid;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.integration_clients c WHERE c.id = p_integration_client_id AND c.is_active AND c.revoked_at IS NULL) THEN
    RAISE EXCEPTION 'integration_client_not_active' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.webhook_subscriptions (integration_client_id, url, description, events)
  VALUES (
    p_integration_client_id,
    btrim(p_url),
    nullif(btrim(coalesce(p_description, '')), ''),
    p_events
  )
  ON CONFLICT (integration_client_id, url) DO UPDATE
    SET events = EXCLUDED.events,
        description = EXCLUDED.description,
        is_active = true,
        revoked_at = NULL,
        updated_at = now()
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.api_webhook_register(uuid, text, text, text[]) FROM PUBLIC, anon, authenticated;

-- Segredo de assinatura por sistema cliente, no Vault (nome `webhook_secret_<id>` sem hifens).
-- A edge so pode LER o segredo por esta RPC (service_role). O valor aleatorio e gerado in-db: quem
-- assina pega o segredo no configurador do sistema dele UMA vez (a edge devolve na criacao).
CREATE OR REPLACE FUNCTION public.api_webhook_set_secret(p_integration_client_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_value text := encode(extensions.gen_random_bytes(32), 'hex');
  v_name text := 'webhook_secret_' || replace(p_integration_client_id::text, '-', '');
  v_id uuid;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF to_regclass('vault.secrets') IS NULL THEN
    RAISE EXCEPTION 'vault_unavailable' USING ERRCODE = '55000';
  END IF;

  SELECT id INTO v_id FROM vault.secrets WHERE name = v_name LIMIT 1;
  IF v_id IS NULL THEN
    PERFORM vault.create_secret(v_value, v_name, 'Segredo HMAC dos webhooks de saida do sistema cliente. NUNCA logar.');
  ELSE
    PERFORM vault.update_secret(v_id, v_value);
  END IF;

  RETURN v_value;
END;
$function$;

REVOKE ALL ON FUNCTION public.api_webhook_set_secret(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.api_webhook_get_secret(p_integration_client_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_value text;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF to_regclass('vault.decrypted_secrets') IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT decrypted_secret INTO v_value
    FROM vault.decrypted_secrets
   WHERE name = 'webhook_secret_' || replace(p_integration_client_id::text, '-', '')
   LIMIT 1;
  RETURN v_value;
END;
$function$;

REVOKE ALL ON FUNCTION public.api_webhook_get_secret(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.api_webhook_remove(p_subscription_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_rows integer;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.webhook_subscriptions
     SET is_active = false, revoked_at = now(), updated_at = now()
   WHERE id = p_subscription_id AND revoked_at IS NULL;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows > 0;
END;
$function$;

REVOKE ALL ON FUNCTION public.api_webhook_remove(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.api_webhook_list()
RETURNS TABLE(
  id uuid, integration_client_id uuid, url text, description text, events text[],
  is_active boolean, last_success_at timestamptz, last_failure_at timestamptz,
  consecutive_failures integer, created_at timestamptz
)
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF coalesce(auth.role(), '') NOT IN ('service_role', 'authenticated') THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501';
  END IF;
  IF coalesce(auth.role(), '') = 'authenticated' AND NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'admin_or_supervisor_required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT s.id, s.integration_client_id, s.url, s.description, s.events,
         s.is_active, s.last_success_at, s.last_failure_at, s.consecutive_failures, s.created_at
    FROM public.webhook_subscriptions s
   ORDER BY s.created_at DESC;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.api_webhook_list() TO authenticated;
REVOKE ALL ON FUNCTION public.api_webhook_list() FROM PUBLIC, anon;

-- 5) Fan-out: cada mudanca de status de mensagem vira entrega ----------------------------
-- Dispara so em transicao de status (UPDATE OF status), nunca no INSERT, para nao pagar custo em
-- mensagem recebida. `message.received` sai no INSERT de mensagem do contato.
CREATE OR REPLACE FUNCTION public.api_webhook_fanout_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_event text;
BEGIN
  v_event := CASE
    WHEN TG_OP = 'INSERT' AND NEW.sender = 'contact' THEN 'message.received'
    WHEN TG_OP = 'UPDATE' AND NEW.status = 'sent' THEN 'message.sent'
    WHEN TG_OP = 'UPDATE' AND NEW.status = 'delivered' THEN 'message.delivered'
    WHEN TG_OP = 'UPDATE' AND NEW.status = 'read' THEN 'message.read'
    WHEN TG_OP = 'UPDATE' AND NEW.status IN ('failed', 'error') THEN 'message.failed'
    ELSE NULL
  END;

  IF v_event IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.webhook_deliveries (subscription_id, event_type, message_id, payload)
  SELECT s.id,
         v_event,
         NEW.id,
         jsonb_build_object(
           'event', v_event,
           'message_id', NEW.id,
           'direction', CASE WHEN NEW.sender = 'contact' THEN 'inbound' ELSE 'outbound' END,
           'message_type', NEW.message_type,
           'status', CASE WHEN v_event = 'message.received' THEN 'received' ELSE NEW.status END,
           'external_id', NEW.external_id,
           'contact_id', NEW.contact_id,
           'connection_id', NEW.whatsapp_connection_id,
           'occurred_at', now()
         )
    FROM public.webhook_subscriptions s
   WHERE s.is_active
     AND s.revoked_at IS NULL
     AND s.events @> ARRAY[v_event]::text[]
  ON CONFLICT (subscription_id, event_type, message_id) DO NOTHING;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_api_webhook_on_message_insert ON public.messages;
CREATE TRIGGER trg_api_webhook_on_message_insert
  AFTER INSERT ON public.messages
  FOR EACH ROW
  WHEN (NEW.sender = 'contact')
  EXECUTE FUNCTION public.api_webhook_fanout_message();

DROP TRIGGER IF EXISTS trg_api_webhook_on_message_status ON public.messages;
CREATE TRIGGER trg_api_webhook_on_message_status
  AFTER UPDATE OF status ON public.messages
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.api_webhook_fanout_message();

-- 6) Fila de entrega para a edge ---------------------------------------------------------
-- Claim com lease: duas execucoes simultaneas nunca pegam a mesma entrega. A funcao NAO devolve o
-- segredo do assinante (nem o hash): sem essa coluna o vazamento do banco nao permite forjar webhook,
-- e o dispatcher assina com o secret do Vault, um cliente por execucao.
CREATE OR REPLACE FUNCTION public.webhook_claim_deliveries(
  p_worker text,
  p_limit integer DEFAULT 20
) RETURNS TABLE(
  delivery_id uuid, subscription_id uuid, integration_client_id uuid, url text, event_type text,
  payload jsonb, attempts integer, claim_token text
)
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_token text := encode(gen_random_bytes(16), 'hex');
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH due AS (
    SELECT d.id
      FROM public.webhook_deliveries d
     WHERE d.status IN ('pending', 'delivering')
       AND d.next_attempt_at <= now()
       AND (d.claim_expires_at IS NULL OR d.claim_expires_at <= now())
     ORDER BY d.next_attempt_at
     FOR UPDATE OF d SKIP LOCKED
     LIMIT v_limit
  ),
  claimed AS (
    UPDATE public.webhook_deliveries d
       SET status = 'delivering',
           claim_token = v_token,
           claim_expires_at = now() + interval '60 seconds',
           last_attempt_at = now(),
           attempts = d.attempts + 1
      FROM due
     WHERE d.id = due.id
    RETURNING d.*
  )
  SELECT c.id, c.subscription_id, s.integration_client_id, s.url, c.event_type, c.payload,
         c.attempts, c.claim_token
    FROM claimed c
    JOIN public.webhook_subscriptions s ON s.id = c.subscription_id;
END;
$function$;
-- Resultado de uma tentativa. So quem tem o `claim_token` corrente pode fechar a entrega
-- (lease vencido/furtado devolve `claim_lost` e a linha volta a ficar disponivel para outro worker).
CREATE OR REPLACE FUNCTION public.webhook_complete_delivery(
  p_delivery_id uuid,
  p_claim_token text,
  p_success boolean,
  p_error text DEFAULT NULL,
  p_status_code integer DEFAULT NULL,
  p_retry_at timestamptz DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_subscription_id uuid;
  v_retry boolean;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;

  IF p_success IS NULL OR p_claim_token IS NULL THEN
    RAISE EXCEPTION 'invalid_delivery_result' USING ERRCODE = '22023';
  END IF;

  v_retry := (NOT p_success) AND p_retry_at IS NOT NULL;

  UPDATE public.webhook_deliveries d
     SET status = CASE WHEN p_success THEN 'delivered' WHEN v_retry THEN 'pending' ELSE 'failed' END,
         next_attempt_at = CASE WHEN v_retry THEN p_retry_at ELSE d.next_attempt_at END,
         delivered_at = CASE WHEN p_success THEN now() ELSE NULL END,
         last_status_code = coalesce(p_status_code, d.last_status_code),
         last_error = CASE WHEN p_success THEN NULL ELSE left(coalesce(p_error, 'unknown'), 500) END,
         claim_token = NULL,
         claim_expires_at = NULL
   WHERE d.id = p_delivery_id
     AND d.claim_token = p_claim_token
     AND d.status = 'delivering'
  RETURNING d.subscription_id INTO v_subscription_id;

  IF v_subscription_id IS NULL THEN
    RAISE EXCEPTION 'claim_lost' USING ERRCODE = '40001';
  END IF;

  IF p_success THEN
    UPDATE public.webhook_subscriptions s
       SET last_success_at = now(),
           consecutive_failures = 0,
           updated_at = now()
     WHERE s.id = v_subscription_id;
  ELSE
    UPDATE public.webhook_subscriptions s
       SET last_failure_at = now(),
           consecutive_failures = s.consecutive_failures + 1,
           updated_at = now()
     WHERE s.id = v_subscription_id;
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.webhook_complete_delivery(uuid, text, boolean, text, integer, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.webhook_complete_delivery(uuid, text, boolean, text, integer, timestamptz)
  TO service_role;
-- 7) Agendamento: segredo dedicado do cron + tick de 10s ---------------------------------
-- Mesmo padrao de 20261209031000 (CSAT): segredo gerado in-db no Vault, RPC de leitura para o
-- tick, pg_net com apikey anon do Vault + x-cron-secret. Sem Vault/cron (replay local) vira NOTICE.
DO $$
BEGIN
  IF to_regclass('vault.secrets') IS NULL THEN
    RAISE NOTICE 'webhook-dispatch: supabase_vault ausente - segredo nao criado neste ambiente.';
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'webhook_dispatch_cron_secret') THEN
    PERFORM vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'webhook_dispatch_cron_secret',
      'Credencial de maquina do cron de webhook-dispatch (pg_cron -> edge, webhooks de saida). Gerada in-db 2026-12-16. NUNCA logar.'
    );
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.get_webhook_dispatch_cron_secret()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_secret text;
BEGIN
  IF to_regclass('vault.decrypted_secrets') IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets
   WHERE name = 'webhook_dispatch_cron_secret'
   LIMIT 1;
  RETURN v_secret;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_webhook_dispatch_cron_secret() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_webhook_dispatch_cron_secret() TO service_role;

-- Chama a edge so quando ha entrega vencida: sem isso seriam 8.640 invocacoes/dia sem efeito.
CREATE OR REPLACE FUNCTION public.trigger_webhook_dispatch()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_cron_secret text;
  v_anon_key text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.webhook_deliveries
     WHERE status IN ('pending', 'delivering')
       AND next_attempt_at <= now()
       AND (claim_expires_at IS NULL OR claim_expires_at <= now())
  ) THEN
    RETURN;
  END IF;

  SELECT decrypted_secret INTO v_cron_secret
    FROM vault.decrypted_secrets WHERE name = 'webhook_dispatch_cron_secret' LIMIT 1;
  IF v_cron_secret IS NULL THEN
    RAISE EXCEPTION 'webhook_dispatch: segredo dedicado ausente no Vault';
  END IF;

  SELECT decrypted_secret INTO v_anon_key
    FROM vault.decrypted_secrets WHERE name = 'zapp_anon_key' LIMIT 1;
  IF v_anon_key IS NULL THEN
    RAISE EXCEPTION 'webhook_dispatch: zapp_anon_key ausente no Vault (gateway recusaria o POST)';
  END IF;

  PERFORM net.http_post(
    url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/webhook-dispatch',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_anon_key,
      'Authorization', 'Bearer ' || v_anon_key,
      'x-cron-secret', v_cron_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.trigger_webhook_dispatch() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trigger_webhook_dispatch() TO service_role;

DO $$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'webhook-dispatch: pg_cron ausente - agendamento nao aplicado neste ambiente.';
    RETURN;
  END IF;
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'webhook-dispatch-tick';
  PERFORM cron.schedule(
    'webhook-dispatch-tick',
    '10 seconds',
    'SELECT public.trigger_webhook_dispatch()'
  );
END
$$;

-- 8) Higiene -----------------------------------------------------------------------------
-- Entrega de assinatura removida nao deve continuar na fila.
CREATE OR REPLACE FUNCTION public.api_webhook_purge_revoked()
RETURNS integer
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_rows integer;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.webhook_deliveries d
   USING public.webhook_subscriptions s
   WHERE d.subscription_id = s.id
     AND s.revoked_at IS NOT NULL
     AND d.status IN ('pending', 'delivering');

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$function$;

REVOKE ALL ON FUNCTION public.api_webhook_purge_revoked() FROM PUBLIC, anon, authenticated;