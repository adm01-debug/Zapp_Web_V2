CREATE OR REPLACE FUNCTION public.mfa_backup_restantes()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_total integer;
BEGIN
  -- Sem sessao nao existe "saldo do chamador": devolver 0 seria mentir.
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  SELECT count(*)::integer INTO v_total
    FROM public.mfa_backup_codes c
   WHERE c.user_id = v_user AND c.used_at IS NULL AND c.revoked_at IS NULL;
  RETURN v_total;
END;
$function$
