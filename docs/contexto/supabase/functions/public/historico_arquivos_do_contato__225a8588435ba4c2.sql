CREATE OR REPLACE FUNCTION public.historico_arquivos_do_contato(p_contact_id uuid, p_antes_de timestamp with time zone DEFAULT NULL::timestamp with time zone, p_antes_id uuid DEFAULT NULL::uuid, p_limite integer DEFAULT 60)
 RETURNS TABLE(id uuid, criada_em timestamp with time zone, autor text, atendente_nome text, tipo text, conteudo text, arquivo_caminho text, arquivo_mimetype text, arquivo_bytes bigint)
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
  SELECT m.id, m.criada_em, m.autor, public.historico_nome_atual(m.atendente_nome), m.tipo, public.historico_assinatura_atual(m.conteudo, m.autor = 'atendente'), a.caminho, a.mimetype, a.bytes
  FROM public.historico_conversas h
  JOIN public.mensagens_historico m ON m.conversa_id = h.id
  JOIN public.historico_arquivos a ON a.sha256 = m.arquivo_sha256
  WHERE h.contact_id = p_contact_id AND (m.message_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.messages z WHERE z.id = m.message_id AND z.anonymized_at IS NULL)) AND a.enviado_em IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.historico_ajustes j WHERE j.mensagem_id = m.id AND j.oculta)
    AND (p_antes_de IS NULL OR (m.criada_em, m.id) < (p_antes_de, coalesce(p_antes_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  ORDER BY m.criada_em DESC, m.id DESC
  LIMIT least(greatest(coalesce(p_limite, 60), 1), 200);
END;
$function$
