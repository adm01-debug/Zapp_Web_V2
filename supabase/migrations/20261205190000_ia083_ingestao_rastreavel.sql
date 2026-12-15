-- IA-083 — Ingestao rastreavel.
--
-- O pipeline de base de conhecimento (`ai-kb-ingest`) publicava o artigo mas nao
-- deixava registro de PROCEDENCIA: nao dava para saber de que bytes o texto veio,
-- nem responder "este documento ja foi ingerido antes?" ou "o arquivo mudou?".
--
-- Tres colunas, todas de leitura para o retrieval:
--  * content_sha256  — hash do TEXTO EXTRAIDO (nao do arquivo), para deduplicar
--                      reingestao do mesmo documento e detectar alteracao;
--  * chunk_count     — quantos trechos recuperaveis o documento gerou;
--  * source_origin   — de onde veio (bucket/caminho do storage), para auditoria.
--
-- Nada de NOT NULL: artigos escritos a mao, pela UI, continuam validos sem hash.

ALTER TABLE public.knowledge_base_articles
  ADD COLUMN IF NOT EXISTS content_sha256 text,
  ADD COLUMN IF NOT EXISTS chunk_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS source_origin text;

COMMENT ON COLUMN public.knowledge_base_articles.content_sha256 IS
  'IA-083: sha256 do texto extraido do documento de origem (null para artigo escrito a mao)';
COMMENT ON COLUMN public.knowledge_base_articles.chunk_count IS
  'IA-083: numero de trechos recuperaveis gerados na extracao (0 para artigo escrito a mao)';
COMMENT ON COLUMN public.knowledge_base_articles.source_origin IS
  'IA-083: bucket/caminho no storage de onde o documento foi extraido';

-- Reingestao do MESMO documento nao precisa criar artigo novo: a busca acha por hash.
CREATE INDEX IF NOT EXISTS idx_kb_articles_content_sha256
  ON public.knowledge_base_articles (content_sha256)
  WHERE content_sha256 IS NOT NULL;

-- Trechos: o artigo continua sendo a unidade de publicacao, mas o retrieval
-- passa a poder citar o trecho. Tabela filha para nao tocar no search_vector.
CREATE TABLE IF NOT EXISTS public.knowledge_base_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES public.knowledge_base_articles(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL,
  content text NOT NULL,
  char_start integer NOT NULL,
  char_end integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT knowledge_base_chunks_ordem_uk UNIQUE (article_id, chunk_index),
  CONSTRAINT knowledge_base_chunks_intervalo_ck CHECK (char_end > char_start)
);

ALTER TABLE public.knowledge_base_chunks ENABLE ROW LEVEL SECURITY;

-- Leitura: quem pode ler artigo publicado. Escrita: so service_role (o pipeline).
DROP POLICY IF EXISTS kb_chunks_leitura_publicada ON public.knowledge_base_chunks;
CREATE POLICY kb_chunks_leitura_publicada
  ON public.knowledge_base_chunks
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.knowledge_base_articles a
      WHERE a.id = knowledge_base_chunks.article_id
        AND (a.is_published = true OR public.is_admin_or_supervisor(auth.uid()))
    )
  );

GRANT SELECT ON public.knowledge_base_chunks TO authenticated;
GRANT ALL ON public.knowledge_base_chunks TO service_role;
