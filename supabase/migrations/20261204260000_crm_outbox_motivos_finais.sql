-- Motivos definitivos do CRM param de consumir as 5 tentativas da fila.
-- sync_interaction_from_zapp (CRM pgxfvjmuubtbowutlide) devolve synced=false com
-- reason='contact_not_found' (telefone nao cadastrado no CRM) ou 'duplicate'
-- (interacao ja sincronizada). Nenhum dos dois muda com nova tentativa: no
-- backlog de 464 itens isso significava ~2.300 chamadas inuteis ao CRM externo.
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
    'CRM_CONTACT_NOT_FOUND',
    'CRM_ALREADY_SYNCED'
  );
BEGIN
  UPDATE public.crm_sync_outbox
  SET status = CASE WHEN v_terminal OR attempt_count >= max_attempts THEN 'dead_letter' ELSE 'failed' END,
      available_at = now() + make_interval(secs => LEAST(
        3600, (power(2, GREATEST(0, LEAST(attempt_count, 10) - 1)) * 30)::integer
      )),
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
