CREATE OR REPLACE FUNCTION public.historico_contar_arquivos(p_contact_id uuid)
 RETURNS TABLE(tipo text, total bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
#variable_conflict use_column
BEGIN
  IF public.is_contact_visible_to_user(p_contact_id, auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'sem acesso a este contato' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT m.tipo, count(*)
  FROM public.historico_conversas h
  JOIN public.mensagens_historico m ON m.conversa_id = h.id
  JOIN public.historico_arquivos a ON a.sha256 = m.arquivo_sha256
  WHERE h.contact_id = p_contact_id AND (m.message_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.messages z WHERE z.id = m.message_id AND z.anonymized_at IS NULL)) AND a.enviado_em IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.historico_ajustes j WHERE j.mensagem_id = m.id AND j.oculta)
  GROUP BY m.tipo;
END;
$function$
