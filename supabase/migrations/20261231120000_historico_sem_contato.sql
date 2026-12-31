-- Conversas do WhaTicket que não têm contato no Zapp (grupos, sem número, número fora do formato, telefone repetido)
-- ficavam guardadas sem tela que as mostrasse. Só leitura, para administrador e supervisor. Nada existente muda.
SET lock_timeout = '3s';

CREATE FUNCTION public.historico_sem_contato()
RETURNS TABLE (id uuid, nome text, telefone text, grupo boolean, motivo text, mensagens bigint, ultima timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
#variable_conflict use_column
BEGIN
  IF public.is_admin_or_supervisor(auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'só administrador ou supervisor' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT h.id, h.nome, h.telefone, h.grupo, h.motivo, r.n, r.ultima
  FROM public.historico_conversas h
  CROSS JOIN LATERAL (SELECT count(*) AS n, max(m.criada_em) AS ultima FROM public.mensagens_historico m WHERE m.conversa_id = h.id) r
  WHERE h.contact_id IS NULL
  ORDER BY r.ultima DESC NULLS LAST, h.id;
END;
$function$;

CREATE FUNCTION public.historico_da_conversa_sem_contato(p_conversa_id uuid, p_antes_de timestamptz DEFAULT NULL,
  p_antes_ordem integer DEFAULT NULL, p_antes_id uuid DEFAULT NULL, p_limite integer DEFAULT 50)
RETURNS TABLE (id uuid, criada_em timestamptz, ordem integer, autor text, atendente_nome text, atendente_codigo text, tipo text,
  conteudo text, arquivo_caminho text, arquivo_mimetype text, arquivo_bytes bigint, aviso text, nota_interna boolean,
  apagada boolean, possivel_repetida boolean, dados jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
#variable_conflict use_column
BEGIN
  IF public.is_admin_or_supervisor(auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'só administrador ou supervisor' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT m.id, m.criada_em, m.ordem, m.autor, m.atendente_nome, m.atendente_codigo, m.tipo, m.conteudo,
    CASE WHEN a.enviado_em IS NOT NULL THEN a.caminho END, a.mimetype, a.bytes, m.aviso, m.nota_interna, m.apagada, m.possivel_repetida, m.dados
  FROM public.historico_conversas h
  JOIN public.mensagens_historico m ON m.conversa_id = h.id
  LEFT JOIN public.historico_arquivos a ON a.sha256 = m.arquivo_sha256
  WHERE h.id = p_conversa_id AND h.contact_id IS NULL
    AND (p_antes_de IS NULL OR (m.criada_em, m.ordem, m.id) <
      (p_antes_de, coalesce(p_antes_ordem, 0), coalesce(p_antes_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  ORDER BY m.criada_em DESC, m.ordem DESC, m.id DESC
  LIMIT least(greatest(coalesce(p_limite, 50), 1), 200);
END;
$function$;

REVOKE ALL ON FUNCTION public.historico_sem_contato(), public.historico_da_conversa_sem_contato(uuid, timestamptz, integer, uuid, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.historico_sem_contato(), public.historico_da_conversa_sem_contato(uuid, timestamptz, integer, uuid, integer)
  TO authenticated;

RESET lock_timeout;
