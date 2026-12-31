-- Desfaz a 20261231233000. As mensagens de todas as cargas continuam guardadas; saem só os complementos, que podem ser refeitos.
-- Recusa se já existir carga de outra fonte: nesse caso a restrição de origem precisa continuar.
BEGIN;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.historico_cargas WHERE origem <> 'whaticket') THEN
    RAISE EXCEPTION 'há carga de outra fonte; ela não pode ser desfeita por aqui';
  END IF;
END $$;
CREATE OR REPLACE FUNCTION public.historico_da_conversa(p_contact_id uuid, p_antes_de timestamptz DEFAULT NULL,
  p_antes_ordem integer DEFAULT NULL, p_antes_id uuid DEFAULT NULL, p_limite integer DEFAULT 50)
RETURNS TABLE (id uuid, criada_em timestamptz, ordem integer, autor text, atendente_nome text, atendente_codigo text, tipo text,
  conteudo text, arquivo_caminho text, arquivo_mimetype text, arquivo_bytes bigint, aviso text, nota_interna boolean,
  apagada boolean, possivel_repetida boolean, dados jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
#variable_conflict use_column
BEGIN
  IF public.is_contact_visible_to_user(p_contact_id, auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'sem acesso a este contato' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT m.id, m.criada_em, m.ordem, m.autor, m.atendente_nome, m.atendente_codigo, m.tipo, m.conteudo,
    CASE WHEN a.enviado_em IS NOT NULL THEN a.caminho END, a.mimetype, a.bytes, m.aviso, m.nota_interna, m.apagada, m.possivel_repetida, m.dados
  FROM public.historico_conversas h
  JOIN public.mensagens_historico m ON m.conversa_id = h.id
  LEFT JOIN public.historico_arquivos a ON a.sha256 = m.arquivo_sha256
  WHERE h.contact_id = p_contact_id AND (m.message_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.messages z WHERE z.id = m.message_id AND z.anonymized_at IS NULL))
    AND (p_antes_de IS NULL OR (m.criada_em, m.ordem, m.id) <
      (p_antes_de, coalesce(p_antes_ordem, 0), coalesce(p_antes_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  ORDER BY m.criada_em DESC, m.ordem DESC, m.id DESC
  LIMIT least(greatest(coalesce(p_limite, 50), 1), 200);
END;
$function$;

CREATE OR REPLACE FUNCTION public.historico_da_conversa_sem_contato(p_conversa_id uuid, p_antes_de timestamptz DEFAULT NULL,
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

CREATE OR REPLACE FUNCTION public.historico_pode_abrir_arquivo(p_caminho text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.historico_arquivos a
    JOIN public.mensagens_historico m ON m.arquivo_sha256 = a.sha256
    JOIN public.historico_conversas h ON h.id = m.conversa_id
    WHERE a.caminho = p_caminho AND CASE WHEN h.contact_id IS NULL THEN public.is_admin_or_supervisor(auth.uid())
      ELSE public.is_contact_visible_to_user(h.contact_id, auth.uid()) END);
$function$;
DROP TABLE public.historico_complementos, public.historico_reacoes;
ALTER TABLE public.historico_cargas DROP CONSTRAINT historico_cargas_origem_check;
ALTER TABLE public.historico_cargas ADD CONSTRAINT historico_cargas_origem_check CHECK (origem = 'whaticket');
COMMIT;
