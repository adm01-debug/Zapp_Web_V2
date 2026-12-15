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
CREATE OR REPLACE FUNCTION public.fail_crm_sync_outbox(p_id uuid, p_lease_token uuid, p_error_code text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_rows integer;
  v_terminal boolean := p_error_code IN (
    'CRM_CONTACT_DELETED',
    'CRM_IDENTITY_MISMATCH',
    'CRM_ALREADY_SYNCED'
  );
  v_cadastro boolean := p_error_code IN ('CRM_CONTACT_NOT_FOUND', 'CRM_CONTACT_PENDING');
BEGIN
  UPDATE public.crm_sync_outbox
  SET status = CASE WHEN v_terminal OR attempt_count >= max_attempts THEN 'dead_letter' ELSE 'failed' END,
      available_at = CASE
        WHEN v_cadastro THEN now() + make_interval(secs => LEAST(
          604800, (21600 * power(2, GREATEST(0, LEAST(attempt_count, 7) - 1)))::integer
        ))
        ELSE now() + make_interval(secs => LEAST(
          3600, (power(2, GREATEST(0, LEAST(attempt_count, 10) - 1)) * 30)::integer
        ))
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
    max_attempts = GREATEST(q.max_attempts, 20),
    available_at = now() + make_interval(secs => 900 + (d.rn * 30)::integer),
    locked_at = NULL, locked_by = NULL, lease_token = NULL, updated_at = now()
FROM d WHERE q.id = d.id;
