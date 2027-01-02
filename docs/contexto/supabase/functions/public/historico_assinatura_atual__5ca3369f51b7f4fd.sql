CREATE OR REPLACE FUNCTION public.historico_assinatura_atual(p_texto text, p_equipe boolean)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT CASE WHEN p_texto ~ '^\s*\*[^*\n]{2,62}\*' THEN coalesce((
    SELECT '*' || n.atual || CASE WHEN s.nome ~ ':\s*$' THEN ':' ELSE '' END || '*' || substr(p_texto, length(s.inicio) + 1)
    FROM (SELECT substring(p_texto from '^\s*\*[^*\n]{2,62}\*') AS inicio, substring(p_texto from '^\s*\*([^*\n]{2,62})\*') AS nome) s
    JOIN public.historico_nomes n ON n.antigo = lower(btrim(regexp_replace(s.nome, '\s+', ' ', 'g'), ' :'))
      AND (p_equipe IS TRUE OR NOT n.so_equipe OR s.nome ~ '\s:\s*$')), p_texto)
  ELSE p_texto END;
$function$
