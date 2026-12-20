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
$function$
