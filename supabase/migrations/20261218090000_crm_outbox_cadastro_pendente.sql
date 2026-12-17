-- O Singu (dono do dado de cliente) respondeu ao contrato do Zapp em 14/12:
-- sync_interaction_from_zapp NUNCA recusa a interacao em definitivo. Telefone
-- fora do cadastro vira CADASTRO PENDENTE (origem=zapp, sem carteira) com a
-- interacao dentro, e a triagem humana decide so a juncao. O motivo devolvido
-- enquanto o cadastro nao nasce e recuperavel: contact_pending (ou o antigo
-- contact_not_found).
--
-- Ate aqui a 20261204260000 tratava CRM_CONTACT_NOT_FOUND como motivo FINAL,
-- para nao gastar as 5 tentativas em algo que nao mudava. Efeito medido em
-- producao: 484 interacoes encerradas em dead_letter e 1 vinculo de contato
-- para 5708 contatos. Interacao encerrada nao pode sumir.
--
-- Agora os dois motivos de cadastro RETEM o item em vez de enterra-lo: nao
-- consomem tentativa (attempt_count e devolvido) e voltam com backoff de
-- cadastro 6h -> 12h -> 24h -> 48h -> 96h -> 168h (teto). O item fica na fila
-- ate o cadastro existir no CRM; nada e descartado.
--
-- O numero de esperas tem contador PROPRIO (`cadastro_waits`). Antes se lia
-- attempt_count, que o claim soma +1 e o fail devolvia -1: o saldo nunca mudava,
-- o intervalo ficava travado em 6h e max_attempts nunca era atingido. Com o
-- contador proprio a progressao acontece; ao passar do teto o item NAO morre:
-- vira triagem humana (failed + motivo de cadastro) e `requeue_crm_sync_outbox`
-- o devolve a fila quando o cadastro nascer no CRM.
ALTER TABLE public.crm_sync_outbox
  ADD COLUMN IF NOT EXISTS cadastro_waits integer NOT NULL DEFAULT 0;

ALTER TABLE public.crm_sync_outbox
  DROP CONSTRAINT IF EXISTS crm_sync_outbox_cadastro_waits_check;
ALTER TABLE public.crm_sync_outbox
  ADD CONSTRAINT crm_sync_outbox_cadastro_waits_check CHECK (cadastro_waits >= 0);

-- Tira da triagem e devolve a fila em lotes espacados; o motivo de cadastro
-- pode ter sido resolvido (contato criado no CRM) e nada pode ficar parado.
CREATE OR REPLACE FUNCTION public.requeue_crm_sync_outbox(
  p_status text DEFAULT 'failed',
  p_error_code text DEFAULT NULL,
  p_limit integer DEFAULT 500
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_rows integer;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF p_status NOT IN ('failed', 'dead_letter') THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = '22023';
  END IF;

  WITH d AS (
    SELECT id, row_number() OVER (ORDER BY created_at) AS rn
    FROM public.crm_sync_outbox
    WHERE status = p_status
      AND (p_error_code IS NULL OR last_error_code = p_error_code)
    ORDER BY created_at
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 500), 1), 5000)
  )
  UPDATE public.crm_sync_outbox q
  SET status = 'pending',
      cadastro_waits = 0,
      available_at = now() + make_interval(secs => 900 + (d.rn * 30)::integer),
      locked_at = NULL, locked_by = NULL, updated_at = now()
  FROM d WHERE q.id = d.id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$function$;

REVOKE ALL ON FUNCTION public.requeue_crm_sync_outbox(text, text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.requeue_crm_sync_outbox(text, text, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.fail_crm_sync_outbox(p_id uuid, p_lease_token uuid, p_error_code text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_rows integer;
  v_esperas integer;
  v_terminal boolean := p_error_code IN (
    'CRM_CONTACT_DELETED',
    'CRM_IDENTITY_MISMATCH',
    'CRM_ALREADY_SYNCED'
  );
  v_cadastro boolean := p_error_code IN ('CRM_CONTACT_NOT_FOUND', 'CRM_CONTACT_PENDING');
BEGIN
  -- Espera de cadastro e a proxima da progressao 6h -> 12h -> ... -> 168h;
  -- lida ANTES do update para o intervalo crescer a cada volta de verdade.
  SELECT cadastro_waits INTO v_esperas
  FROM public.crm_sync_outbox
  WHERE id = p_id AND status = 'processing' AND lease_token = p_lease_token;

  UPDATE public.crm_sync_outbox
  SET status = CASE
        WHEN v_terminal THEN 'dead_letter'
        -- Cadastro pendente nunca vira pending: a fila o reivindica igual e
        -- failed conta como retido, nao como sucesso.
        WHEN v_cadastro THEN 'failed'
        WHEN attempt_count >= max_attempts THEN 'dead_letter'
        ELSE 'failed'
      END,
      available_at = CASE
        WHEN v_cadastro THEN now() + make_interval(secs => LEAST(
          604800, (21600 * power(2, GREATEST(0, LEAST(COALESCE(v_esperas, 0), 5))))::integer
        ))
        ELSE now() + make_interval(secs => LEAST(
          3600, (power(2, GREATEST(0, LEAST(attempt_count, 10) - 1)) * 30)::integer
        ))
      END,
      cadastro_waits = CASE
        WHEN v_cadastro THEN COALESCE(cadastro_waits, 0) + 1 ELSE cadastro_waits
      END,
      attempt_count = CASE WHEN v_cadastro THEN GREATEST(attempt_count - 1, 0) ELSE attempt_count END,
      max_attempts = CASE WHEN v_cadastro THEN GREATEST(max_attempts, 20) ELSE max_attempts END,
      locked_at = NULL, locked_by = NULL, lease_token = NULL,
      last_error_code = left(p_error_code, 100), updated_at = now()
  WHERE id = p_id AND status = 'processing' AND lease_token = p_lease_token;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'crm_sync_outbox_lease_lost' USING ERRCODE = 'P0002';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.fail_crm_sync_outbox(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fail_crm_sync_outbox(uuid, uuid, text) TO service_role;

-- Devolve ao backlog as interacoes que morreram pelo motivo que agora e
-- recuperavel, espalhadas em ~4h para nao martelar o CRM de uma vez.
WITH d AS (
  SELECT id, row_number() OVER (ORDER BY created_at) AS rn
  FROM public.crm_sync_outbox
  WHERE status = 'dead_letter'
    AND last_error_code IN ('CRM_CONTACT_NOT_FOUND', 'CRM_CONTACT_PENDING')
)
UPDATE public.crm_sync_outbox q
SET status = 'pending',
    attempt_count = 0,
    cadastro_waits = 0,
    max_attempts = GREATEST(q.max_attempts, 20),
    available_at = now() + make_interval(secs => 900 + (d.rn * 30)::integer),
    locked_at = NULL, locked_by = NULL, lease_token = NULL, updated_at = now()
FROM d WHERE q.id = d.id;

-- Triagem de cadastro: fila visivel para quem cadastra contato no CRM, sem
-- consultar tabela interna. `security_invoker` mantem a politica de admin.
CREATE OR REPLACE VIEW public.v_crm_outbox_cadastro_pendente
WITH (security_invoker = true) AS
SELECT
  q.id,
  q.status,
  q.normalized_phone,
  q.cadastro_waits,
  q.attempt_count,
  q.last_error_code,
  q.available_at,
  q.created_at,
  q.updated_at
FROM public.crm_sync_outbox q
WHERE q.last_error_code IN ('CRM_CONTACT_NOT_FOUND', 'CRM_CONTACT_PENDING')
  AND q.status IN ('pending', 'failed');

GRANT SELECT ON public.v_crm_outbox_cadastro_pendente TO authenticated;

COMMENT ON VIEW public.v_crm_outbox_cadastro_pendente IS
  'Interacoes retidas esperando cadastro do contato no CRM: cadastro_waits alto = espera longa.';
