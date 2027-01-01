-- Histórico de WhatsApp de outras fontes, somado ao do WhaTicket sem alterar nenhuma mensagem gravada:
--   * Poli Digital (abr/2022 a abr/2024), ZappWeb (2024) e Evolution (2025-2026) entram como cargas próprias;
--   * o que essas fontes sabem de uma mensagem do WhaTicket (o que ela respondia, nome original do documento, reações,
--     texto ou arquivo que faltava) fica em tabelas à parte, ligadas pelo id. mensagens_historico segue intocada.
-- As funções da tela mantêm a assinatura: o que é novo vai em dados.complemento, e a tela antiga simplesmente ignora.

SET lock_timeout = '3s';

ALTER TABLE public.historico_cargas DROP CONSTRAINT historico_cargas_origem_check;
ALTER TABLE public.historico_cargas ADD CONSTRAINT historico_cargas_origem_check
  CHECK (origem IN ('whaticket', 'poli', 'zappweb', 'evolution'));

CREATE TABLE public.historico_complementos (
  mensagem_id uuid PRIMARY KEY REFERENCES public.mensagens_historico(id) ON DELETE RESTRICT,
  citada_id uuid,                           -- a mensagem respondida, quando também está no histórico
  citada_texto text,
  citada_autor text CHECK (citada_autor IN ('cliente', 'atendente')),
  nome_arquivo text,
  texto_recuperado text,                    -- conteúdo de mensagem que o WhaTicket marcou como não entregue
  arquivo_sha256 text REFERENCES public.historico_arquivos(sha256) ON DELETE RESTRICT,
  fonte text NOT NULL CHECK (fonte IN ('whaticket', 'poli', 'zappweb', 'evolution')),
  metodo text NOT NULL,                     -- como a mensagem foi reconhecida na outra fonte
  carga_id uuid NOT NULL REFERENCES public.historico_cargas(id),
  CHECK (citada_id IS NULL OR citada_id <> mensagem_id),
  CHECK (num_nonnulls(citada_id, citada_texto, nome_arquivo, texto_recuperado, arquivo_sha256) > 0)
);
CREATE INDEX historico_complementos_carga_idx ON public.historico_complementos (carga_id);
CREATE INDEX historico_complementos_arquivo_idx ON public.historico_complementos (arquivo_sha256) WHERE arquivo_sha256 IS NOT NULL;
COMMENT ON TABLE public.historico_complementos IS 'O que outras fontes sabem de uma mensagem do histórico. Derivado: pode ser refeito por carga sem tocar na mensagem.';

CREATE TABLE public.historico_reacoes (
  mensagem_id uuid NOT NULL REFERENCES public.mensagens_historico(id) ON DELETE RESTRICT,
  da_equipe boolean NOT NULL,
  emoji text NOT NULL CHECK (length(emoji) BETWEEN 1 AND 32),
  reagiu_em timestamptz,
  fonte text NOT NULL CHECK (fonte IN ('zappweb', 'evolution')),
  carga_id uuid NOT NULL REFERENCES public.historico_cargas(id),
  PRIMARY KEY (mensagem_id, da_equipe)
);
CREATE INDEX historico_reacoes_carga_idx ON public.historico_reacoes (carga_id);

-- Leitura só pelas funções, que conferem quem pode ver o contato.
ALTER TABLE public.historico_complementos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historico_reacoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.historico_complementos, public.historico_reacoes FROM PUBLIC, anon, authenticated, service_role;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zapp_agente_leitura') THEN
    REVOKE ALL ON public.historico_complementos, public.historico_reacoes FROM zapp_agente_leitura;
  END IF;
END
$$;
GRANT SELECT, INSERT ON public.historico_complementos, public.historico_reacoes TO service_role;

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
    CASE WHEN a.enviado_em IS NOT NULL THEN a.caminho END, a.mimetype, a.bytes, m.aviso, m.nota_interna, m.apagada, m.possivel_repetida,
    CASE WHEN x.mensagem_id IS NULL AND r.reacoes IS NULL THEN m.dados
      ELSE coalesce(m.dados, '{}'::jsonb) || jsonb_build_object('complemento', jsonb_strip_nulls(jsonb_build_object(
        'citada_id', x.citada_id, 'citada_texto', x.citada_texto, 'citada_autor', x.citada_autor, 'nome_arquivo', x.nome_arquivo,
        'texto', x.texto_recuperado, 'reacoes', r.reacoes))) END
  FROM public.historico_conversas h
  JOIN public.mensagens_historico m ON m.conversa_id = h.id
  LEFT JOIN public.historico_complementos x ON x.mensagem_id = m.id
  LEFT JOIN public.historico_arquivos a ON a.sha256 = coalesce(m.arquivo_sha256, x.arquivo_sha256)
  LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('emoji', e.emoji, 'equipe', e.da_equipe) ORDER BY e.reagiu_em, e.da_equipe) AS reacoes
    FROM public.historico_reacoes e WHERE e.mensagem_id = m.id) r ON true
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
    CASE WHEN a.enviado_em IS NOT NULL THEN a.caminho END, a.mimetype, a.bytes, m.aviso, m.nota_interna, m.apagada, m.possivel_repetida,
    CASE WHEN x.mensagem_id IS NULL AND r.reacoes IS NULL THEN m.dados
      ELSE coalesce(m.dados, '{}'::jsonb) || jsonb_build_object('complemento', jsonb_strip_nulls(jsonb_build_object(
        'citada_id', x.citada_id, 'citada_texto', x.citada_texto, 'citada_autor', x.citada_autor, 'nome_arquivo', x.nome_arquivo,
        'texto', x.texto_recuperado, 'reacoes', r.reacoes))) END
  FROM public.historico_conversas h
  JOIN public.mensagens_historico m ON m.conversa_id = h.id
  LEFT JOIN public.historico_complementos x ON x.mensagem_id = m.id
  LEFT JOIN public.historico_arquivos a ON a.sha256 = coalesce(m.arquivo_sha256, x.arquivo_sha256)
  LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('emoji', e.emoji, 'equipe', e.da_equipe) ORDER BY e.reagiu_em, e.da_equipe) AS reacoes
    FROM public.historico_reacoes e WHERE e.mensagem_id = m.id) r ON true
  WHERE h.id = p_conversa_id AND h.contact_id IS NULL
    AND (p_antes_de IS NULL OR (m.criada_em, m.ordem, m.id) <
      (p_antes_de, coalesce(p_antes_ordem, 0), coalesce(p_antes_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  ORDER BY m.criada_em DESC, m.ordem DESC, m.id DESC
  LIMIT least(greatest(coalesce(p_limite, 50), 1), 200);
END;
$function$;

-- Arquivo recuperado depois segue a mesma regra: quem vê a conversa abre.
CREATE OR REPLACE FUNCTION public.historico_pode_abrir_arquivo(p_caminho text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.historico_arquivos a
    JOIN public.mensagens_historico m ON m.arquivo_sha256 = a.sha256
      OR m.id IN (SELECT x.mensagem_id FROM public.historico_complementos x WHERE x.arquivo_sha256 = a.sha256)
    JOIN public.historico_conversas h ON h.id = m.conversa_id
    WHERE a.caminho = p_caminho AND CASE WHEN h.contact_id IS NULL THEN public.is_admin_or_supervisor(auth.uid())
      ELSE public.is_contact_visible_to_user(h.contact_id, auth.uid()) END);
$function$;

RESET lock_timeout;
