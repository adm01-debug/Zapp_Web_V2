CREATE OR REPLACE FUNCTION public.historico_da_conversa(p_contact_id uuid, p_antes_de timestamp with time zone DEFAULT NULL::timestamp with time zone, p_antes_ordem integer DEFAULT NULL::integer, p_antes_id uuid DEFAULT NULL::uuid, p_limite integer DEFAULT 50)
 RETURNS TABLE(id uuid, criada_em timestamp with time zone, ordem integer, autor text, atendente_nome text, atendente_codigo text, tipo text, conteudo text, arquivo_caminho text, arquivo_mimetype text, arquivo_bytes bigint, aviso text, nota_interna boolean, apagada boolean, possivel_repetida boolean, dados jsonb)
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
  SELECT m.id, m.criada_em, m.ordem, m.autor, public.historico_nome_atual(m.atendente_nome), m.atendente_codigo, m.tipo, public.historico_assinatura_atual(m.conteudo, m.autor = 'atendente'),
    CASE WHEN a.enviado_em IS NOT NULL THEN a.caminho END, a.mimetype, a.bytes, m.aviso, m.nota_interna, m.apagada OR coalesce(j.apagada, false), m.possivel_repetida,
    CASE WHEN x.mensagem_id IS NULL AND r.reacoes IS NULL AND j.sem_remetente IS NOT TRUE THEN m.dados
      ELSE coalesce(m.dados, '{}'::jsonb) || jsonb_build_object('complemento', jsonb_strip_nulls(jsonb_build_object(
        'citada_id', x.citada_id, 'citada_texto', public.historico_assinatura_atual(x.citada_texto, x.citada_autor = 'atendente'), 'citada_autor', x.citada_autor, 'nome_arquivo', x.nome_arquivo,
        'texto', public.historico_assinatura_atual(x.texto_recuperado, m.autor = 'atendente'), 'reacoes', r.reacoes, 'sem_remetente', CASE WHEN j.sem_remetente THEN true END))) END
  FROM public.historico_conversas h
  JOIN public.mensagens_historico m ON m.conversa_id = h.id
  LEFT JOIN public.historico_complementos x ON x.mensagem_id = m.id
  LEFT JOIN public.historico_ajustes j ON j.mensagem_id = m.id
  LEFT JOIN public.historico_arquivos a ON a.sha256 = coalesce(m.arquivo_sha256, x.arquivo_sha256)
  LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('emoji', e.emoji, 'equipe', e.da_equipe) ORDER BY e.reagiu_em, e.da_equipe) AS reacoes
    FROM public.historico_reacoes e WHERE e.mensagem_id = m.id) r ON true
  WHERE h.contact_id = p_contact_id AND (m.message_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.messages z WHERE z.id = m.message_id AND z.anonymized_at IS NULL))
    AND j.oculta IS NOT TRUE
    AND (p_antes_de IS NULL OR (m.criada_em, m.ordem, m.id) <
      (p_antes_de, coalesce(p_antes_ordem, 0), coalesce(p_antes_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  ORDER BY m.criada_em DESC, m.ordem DESC, m.id DESC
  LIMIT least(greatest(coalesce(p_limite, 50), 1), 200);
END;
$function$
