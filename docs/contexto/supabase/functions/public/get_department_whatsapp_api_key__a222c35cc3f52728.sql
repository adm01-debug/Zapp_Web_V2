CREATE OR REPLACE FUNCTION public.get_department_whatsapp_api_key(p_department_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_key text;
BEGIN
  IF current_setting('request.jwt.claims', true)::jsonb ->> 'role' <> 'service_role' THEN
    RAISE EXCEPTION 'access_denied';
  END IF;

  SELECT s.decrypted_secret INTO v_key
  FROM public.departments d
  JOIN vault.decrypted_secrets s ON s.id = d.whatsapp_api_key_vault_id
  WHERE d.id = p_department_id;

  RETURN v_key;
END;
$function$
