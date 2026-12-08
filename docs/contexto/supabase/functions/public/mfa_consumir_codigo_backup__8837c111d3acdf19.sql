CREATE OR REPLACE FUNCTION public.mfa_consumir_codigo_backup(p_codigo text)
 RETURNS TABLE(ok boolean, restantes integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_achou uuid;
  v_codigo text := btrim(upper(coalesce(p_codigo, '')));
  r record;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  IF length(v_codigo) < 8 THEN
    RETURN QUERY SELECT false, (
      SELECT count(*)::integer FROM public.mfa_backup_codes c
       WHERE c.user_id = v_user AND c.used_at IS NULL AND c.revoked_at IS NULL
    );
    RETURN;
  END IF;

  FOR r IN
    SELECT c.id, c.code_hash FROM public.mfa_backup_codes c
     WHERE c.user_id = v_user AND c.used_at IS NULL AND c.revoked_at IS NULL
  LOOP
    IF extensions.crypt(v_codigo, r.code_hash) = r.code_hash THEN
      v_achou := r.id;
      EXIT;
    END IF;
  END LOOP;

  IF v_achou IS NOT NULL THEN
    UPDATE public.mfa_backup_codes c
       SET used_at = now()
     WHERE c.id = v_achou AND c.used_at IS NULL;
  END IF;

  RETURN QUERY SELECT v_achou IS NOT NULL, (
    SELECT count(*)::integer FROM public.mfa_backup_codes c
     WHERE c.user_id = v_user AND c.used_at IS NULL AND c.revoked_at IS NULL
  );
END;
$function$
