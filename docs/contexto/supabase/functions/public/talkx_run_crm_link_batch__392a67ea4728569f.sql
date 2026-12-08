CREATE OR REPLACE FUNCTION public.talkx_run_crm_link_batch(p_limit integer DEFAULT 100)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_rows jsonb;
BEGIN
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 500 THEN
    RAISE EXCEPTION 'talkx_crm_link_limit_invalid' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'contact_id',        fila.id,
           'normalized_phone',  fila.phone_digits,
           'phone',             fila.phone
         ) ORDER BY fila.created_at DESC), '[]'::jsonb)
    INTO v_rows
    FROM (
      SELECT c.id,
             c.phone,
             regexp_replace(COALESCE(c.phone, ''), '[^0-9]', '', 'g') AS phone_digits,
             c.created_at
        FROM public.contacts c
       WHERE NOT EXISTS (
               SELECT 1 FROM public.crm_contact_links l WHERE l.zapp_contact_id = c.id
             )
       ORDER BY c.created_at DESC
       LIMIT p_limit
    ) fila;

  RETURN jsonb_build_object('queued', jsonb_array_length(v_rows), 'rows', v_rows);
END;
$function$
