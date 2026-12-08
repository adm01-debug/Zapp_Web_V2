CREATE OR REPLACE FUNCTION public.mfa_gerar_codigos_backup(p_codigos text[])
 RETURNS TABLE(gerados integer, restantes integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_qtd integer := coalesce(array_length(p_codigos, 1), 0);
  v_invalido boolean;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF v_qtd < 5 OR v_qtd > 20 THEN
    RAISE EXCEPTION 'quantidade_invalida' USING ERRCODE = '22023';
  END IF;
  SELECT EXISTS (
    SELECT 1 FROM unnest(p_codigos) AS c
     WHERE c IS NULL OR length(btrim(c)) < 8
  ) INTO v_invalido;
  IF v_invalido THEN
    RAISE EXCEPTION 'codigo_invalido' USING ERRCODE = '22023';
  END IF;

  -- Lote anterior deixa de valer no mesmo instante em que o novo nasce.
  UPDATE public.mfa_backup_codes
     SET revoked_at = now()
   WHERE user_id = v_user AND used_at IS NULL AND revoked_at IS NULL;

  INSERT INTO public.mfa_backup_codes (user_id, code_hash)
  SELECT v_user, extensions.crypt(btrim(upper(c)), extensions.gen_salt('bf'))
    FROM unnest(p_codigos) AS c;

  RETURN QUERY SELECT v_qtd, v_qtd;
END;
$function$
