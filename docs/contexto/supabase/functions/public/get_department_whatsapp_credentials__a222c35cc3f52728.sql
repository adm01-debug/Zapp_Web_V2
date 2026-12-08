CREATE OR REPLACE FUNCTION public.get_department_whatsapp_credentials(p_department_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_row public.departments%ROWTYPE;
  v_key text;
BEGIN
  IF current_setting('request.jwt.claims', true)::jsonb ->> 'role' <> 'service_role' THEN
    RAISE EXCEPTION 'access_denied';
  END IF;

  SELECT * INTO v_row FROM public.departments WHERE id = p_department_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_row.whatsapp_api_key_vault_id IS NOT NULL
     AND to_regclass('vault.decrypted_secrets') IS NOT NULL THEN
    SELECT s.decrypted_secret INTO v_key
    FROM vault.decrypted_secrets s
    WHERE s.id = v_row.whatsapp_api_key_vault_id;
  END IF;

  RETURN jsonb_build_object(
    'whatsapp_mode', v_row.whatsapp_mode,
    'whatsapp_api_key', v_key,
    'whatsapp_instance_id', v_row.whatsapp_instance_id
  );
END;
$function$
