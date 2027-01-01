-- Histórico de outro WhatsApp, que não é o da empresa, em lugar próprio (pedido do dono, 01/01/2027).
-- As mensagens seguem ocultas nas conversas, na busca e na galeria (historico_ajustes). Só as duas funções daqui as
-- mostram, separadas por conversa e com o nome do titular, para administrador e supervisor. Nenhuma mensagem muda.

SET lock_timeout = '3s';

CREATE TABLE IF NOT EXISTS public.historico_outro_numero (
  mensagem_id uuid PRIMARY KEY REFERENCES public.mensagens_historico(id) ON DELETE RESTRICT,
  titular text NOT NULL CHECK (btrim(titular) <> ''),
  criado_em timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.historico_outro_numero IS 'Mensagens do histórico que são do WhatsApp de outro titular. Retirar a linha tira a mensagem da tela própria.';
ALTER TABLE public.historico_outro_numero ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.historico_outro_numero FROM PUBLIC, anon, authenticated, service_role;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zapp_agente_leitura') THEN
    REVOKE ALL ON public.historico_outro_numero FROM zapp_agente_leitura;
  END IF;
END
$$;
GRANT SELECT, INSERT ON public.historico_outro_numero TO service_role;

CREATE OR REPLACE FUNCTION public.historico_outro_numero_lista()
RETURNS TABLE (id uuid, nome text, telefone text, grupo boolean, motivo text, mensagens bigint, ultima timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
#variable_conflict use_column
BEGIN
  IF public.is_admin_or_supervisor(auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'só administrador ou supervisor' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT h.id, h.nome, h.telefone, h.grupo, o.titular, count(*), max(m.criada_em)
  FROM public.historico_outro_numero o
  JOIN public.mensagens_historico m ON m.id = o.mensagem_id
  JOIN public.historico_conversas h ON h.id = m.conversa_id
  GROUP BY h.id, h.nome, h.telefone, h.grupo, o.titular
  ORDER BY max(m.criada_em) DESC, h.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.historico_outro_numero_conversa(p_conversa_id uuid, p_antes_de timestamptz DEFAULT NULL,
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
  SELECT m.id, m.criada_em, m.ordem, m.autor, CASE WHEN m.autor = 'atendente' THEN o.titular END, m.atendente_codigo, m.tipo, m.conteudo,
    CASE WHEN a.enviado_em IS NOT NULL THEN a.caminho END, a.mimetype, a.bytes, m.aviso, m.nota_interna, m.apagada OR coalesce(j.apagada, false), m.possivel_repetida,
    CASE WHEN x.mensagem_id IS NULL AND r.reacoes IS NULL AND j.sem_remetente IS NOT TRUE THEN m.dados
      ELSE coalesce(m.dados, '{}'::jsonb) || jsonb_build_object('complemento', jsonb_strip_nulls(jsonb_build_object(
        'citada_id', x.citada_id, 'citada_texto', x.citada_texto, 'citada_autor', x.citada_autor, 'nome_arquivo', x.nome_arquivo,
        'texto', x.texto_recuperado, 'reacoes', r.reacoes, 'sem_remetente', CASE WHEN j.sem_remetente THEN true END))) END
  FROM public.historico_conversas h
  JOIN public.mensagens_historico m ON m.conversa_id = h.id
  JOIN public.historico_outro_numero o ON o.mensagem_id = m.id
  LEFT JOIN public.historico_complementos x ON x.mensagem_id = m.id
  LEFT JOIN public.historico_ajustes j ON j.mensagem_id = m.id
  LEFT JOIN public.historico_arquivos a ON a.sha256 = coalesce(m.arquivo_sha256, x.arquivo_sha256)
  LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('emoji', e.emoji, 'equipe', e.da_equipe) ORDER BY e.reagiu_em, e.da_equipe) AS reacoes
    FROM public.historico_reacoes e WHERE e.mensagem_id = m.id) r ON true
  WHERE h.id = p_conversa_id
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
      OR m.id IN (SELECT x.mensagem_id FROM public.historico_complementos x WHERE x.arquivo_sha256 = a.sha256)
    JOIN public.historico_conversas h ON h.id = m.conversa_id
    WHERE a.caminho = p_caminho AND ((EXISTS (SELECT 1 FROM public.historico_outro_numero o WHERE o.mensagem_id = m.id)
      AND public.is_admin_or_supervisor(auth.uid())) OR (NOT EXISTS (SELECT 1 FROM public.historico_ajustes j WHERE j.mensagem_id = m.id AND j.oculta) AND CASE WHEN h.contact_id IS NULL THEN public.is_admin_or_supervisor(auth.uid())
      ELSE public.is_contact_visible_to_user(h.contact_id, auth.uid()) END)));
$function$;

REVOKE ALL ON FUNCTION public.historico_outro_numero_lista() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.historico_outro_numero_conversa(uuid, timestamptz, integer, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.historico_outro_numero_lista() TO authenticated;
GRANT EXECUTE ON FUNCTION public.historico_outro_numero_conversa(uuid, timestamptz, integer, uuid, integer) TO authenticated;

RESET lock_timeout;
