CREATE OR REPLACE FUNCTION public.set_department_whatsapp_config(p_department_id uuid, p_whatsapp_mode text, p_api_key text DEFAULT NULL::text, p_instance_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_profile_id   uuid := public.current_profile_id();
  v_vault_ok     boolean := to_regclass('vault.secrets') IS NOT NULL
                            AND to_regprocedure('vault.create_secret(text,text,text)') IS NOT NULL
                            AND to_regprocedure('vault.update_secret(uuid,text)') IS NOT NULL;
  v_secret_name  text := 'department_whatsapp_api_key_' || p_department_id::text;
  v_vault_id     uuid;
  v_has_api_key  boolean;
BEGIN
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authorized');
  END IF;

  IF p_whatsapp_mode NOT IN ('none','evolution','official') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_mode');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.departments WHERE id = p_department_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'department_not_found');
  END IF;

  -- Chave enviada: guarda no Vault (cria na primeira vez, atualiza a partir da segunda).
  IF p_api_key IS NOT NULL AND btrim(p_api_key) <> '' THEN
    IF NOT v_vault_ok THEN
      RETURN jsonb_build_object('ok', false, 'error', 'vault_unavailable');
    END IF;

    SELECT s.id INTO v_vault_id
    FROM vault.secrets s
    WHERE s.name = v_secret_name
    LIMIT 1;

    IF v_vault_id IS NULL THEN
      v_vault_id := vault.create_secret(p_api_key, v_secret_name,
        'SL-062: chave da instancia WhatsApp do departamento ' || p_department_id::text);
    ELSE
      PERFORM vault.update_secret(v_vault_id, p_api_key);
    END IF;
  ELSE
    -- "em branco = manter atual".
    SELECT d.whatsapp_api_key_vault_id INTO v_vault_id
    FROM public.departments d
    WHERE d.id = p_department_id;
  END IF;

  UPDATE public.departments
  SET
    whatsapp_mode          = p_whatsapp_mode,
    whatsapp_api_key_vault_id = COALESCE(v_vault_id, whatsapp_api_key_vault_id),
    whatsapp_instance_id   = COALESCE(p_instance_id, whatsapp_instance_id),
    updated_at             = now()
  WHERE id = p_department_id
  RETURNING whatsapp_api_key_vault_id IS NOT NULL INTO v_has_api_key;

  INSERT INTO public.department_audit_logs(department_id, action, profile_id, details)
  VALUES (
    p_department_id,
    'whatsapp_updated',
    v_profile_id,
    jsonb_build_object('mode', p_whatsapp_mode, 'has_api_key', COALESCE(v_has_api_key, false))
  );

  RETURN jsonb_build_object('ok', true);
END;
$function$
