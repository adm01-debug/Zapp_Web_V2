CREATE OR REPLACE FUNCTION public.criar_rascunho_deep_link(p_autor uuid, p_destinatario text, p_texto text, p_origem text DEFAULT NULL::text, p_ref text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_referencia text;
BEGIN
  IF p_autor IS NULL THEN
    RAISE EXCEPTION 'rascunho_deep_link_sem_autor' USING ERRCODE = '42501';
  END IF;
  IF p_texto IS NULL OR char_length(p_texto) < 1 OR char_length(p_texto) > 2000 THEN
    RAISE EXCEPTION 'rascunho_deep_link_texto_invalido' USING ERRCODE = '22023';
  END IF;
  IF p_destinatario IS NULL OR p_destinatario !~ '^[0-9]{8,15}$' THEN
    RAISE EXCEPTION 'rascunho_deep_link_destinatario_invalido' USING ERRCODE = '22023';
  END IF;
  v_referencia := encode(extensions.gen_random_bytes(16), 'hex');
  INSERT INTO public.rascunhos_deep_link (id, criador_id, destinatario, origem, ref, texto, referencia, valido_ate)
  VALUES (gen_random_uuid(), p_autor, p_destinatario, p_origem, p_ref, p_texto, v_referencia,
          now() + interval '24 hours');
  RETURN v_referencia;
END;
$function$
