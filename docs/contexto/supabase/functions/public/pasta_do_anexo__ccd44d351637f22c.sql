CREATE OR REPLACE FUNCTION public.pasta_do_anexo(p_url text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
DECLARE
  v_partes text[];
BEGIN
  IF p_url IS NULL THEN
    RETURN NULL;
  END IF;
  IF p_url !~ '^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?/'
     OR p_url ~ '[[:cntrl:][:space:]]'
     OR position(chr(92) IN p_url) > 0 THEN
    RAISE EXCEPTION 'invalid_outbound_media_url' USING ERRCODE = '22023';
  END IF;
  IF p_url !~* '^https://([A-Za-z0-9.-]+\.)?supabase\.(co|in)\.?(:[0-9]+)?/'
     AND p_url !~* '/storage/v1/' THEN
    IF p_url ~* '/(whatsapp-media|audio-messages)/' THEN
      RAISE EXCEPTION 'invalid_outbound_media_url' USING ERRCODE = '22023';
    END IF;
    RETURN NULL;
  END IF;

  -- Armazenamento do sistema: <espaco>/<pasta>/.../<arquivo>.
  v_partes := regexp_match(
    p_url,
    '^https://[A-Za-z0-9.-]+(?::[0-9]{1,5})?/storage/v1/(?:object|render/image)/(?:public|sign|authenticated)/'
    || '([a-z0-9_-]+)/((?:[A-Za-z0-9._-]+/)*)([!-~]+)$'
  );
  IF v_partes IS NULL THEN
    RAISE EXCEPTION 'invalid_outbound_media_url' USING ERRCODE = '22023';
  END IF;
  v_partes[3] := regexp_replace(v_partes[3], '\?token=[REDACTED]', '');
  IF v_partes[3] !~ '^[^/?#]+$'
     OR position('..' IN v_partes[2] || v_partes[3]) > 0
     OR ('/' || v_partes[2] || v_partes[3] || '/') ~ '/\./'
     OR ('/' || v_partes[2]) ~* '/(whatsapp-media|audio-messages)/'
     OR v_partes[3] ~* '%(2e|2f|5c|25|7f|[01][0-9a-f])'
     OR v_partes[3] ~ '%(?![0-9A-Fa-f]{2})' THEN
    RAISE EXCEPTION 'invalid_outbound_media_url' USING ERRCODE = '22023';
  END IF;
  RETURN v_partes[1] || '/' || split_part(v_partes[2], '/', 1);
END;
$function$
