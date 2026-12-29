CREATE OR REPLACE FUNCTION public.is_canonical_outbound_media_locator(p_path text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  SELECT p_path IS NOT NULL
     AND length(p_path) BETWEEN 3 AND 4096
     AND split_part(p_path, '/', 1)
           ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
     AND position('/' IN p_path) > 0
     AND split_part(p_path, '/', 2) <> ''
     AND position('?' IN p_path) = 0
     AND position('%' IN p_path) = 0
     AND NOT EXISTS (
       SELECT 1
       FROM unnest(string_to_array(lower(p_path), '/')) AS segmento
       WHERE segmento IN ('.', '..')
          OR segmento ~ '%2e'
          OR position(chr(92) IN segmento) > 0
     );
$function$
