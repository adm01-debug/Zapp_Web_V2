CREATE OR REPLACE FUNCTION public.historico_sem_contato()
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
  SELECT h.id, public.historico_nome_atual(h.nome), h.telefone, h.grupo, h.motivo, r.n, r.ultima
  FROM public.historico_conversas h
  CROSS JOIN LATERAL (SELECT count(*) AS n, max(m.criada_em) AS ultima FROM public.mensagens_historico m WHERE m.conversa_id = h.id
    AND NOT EXISTS (SELECT 1 FROM public.historico_ajustes j WHERE j.mensagem_id = m.id AND j.oculta)) r
  WHERE h.contact_id IS NULL AND r.n > 0
  ORDER BY r.ultima DESC NULLS LAST, h.id;
END;
$function$
