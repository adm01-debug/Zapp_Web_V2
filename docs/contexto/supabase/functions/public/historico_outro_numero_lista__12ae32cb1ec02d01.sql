CREATE OR REPLACE FUNCTION public.historico_outro_numero_lista()
 RETURNS TABLE(id uuid, nome text, telefone text, grupo boolean, motivo text, mensagens bigint, ultima timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
#variable_conflict use_column
BEGIN
  IF public.is_admin_or_supervisor(auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'só administrador ou supervisor' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT h.id, public.historico_nome_atual(h.nome), h.telefone, h.grupo, o.titular, count(*), max(m.criada_em)
  FROM public.historico_outro_numero o
  JOIN public.mensagens_historico m ON m.id = o.mensagem_id
  JOIN public.historico_conversas h ON h.id = m.conversa_id
  GROUP BY h.id, h.nome, h.telefone, h.grupo, o.titular
  ORDER BY max(m.criada_em) DESC, h.id;
END;
$function$
