-- Audit ZAPP-16 (AUDITORIA-SAIDA-DE-INFORMACAO.md §2.7): excluir artigo/arquivo
-- da base de conhecimento apagava de verdade (artigo levava o arquivo por
-- cascade e o objeto do Storage). O material que treinou a IA é fonte de
-- auditoria: passa a ser ARQUIVADO (`deleted_at` + `deleted_by`), sai das listas
-- e da busca; o objeto no bucket `whatsapp-media` NÃO é removido.

-- 1) Colunas de arquivamento nos dois lados da base.
ALTER TABLE public.knowledge_base_articles
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID;

ALTER TABLE public.knowledge_base_files
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID;

COMMENT ON COLUMN public.knowledge_base_articles.deleted_at IS
  'Quando o artigo foi arquivado (exclusao logica). NULL = ativo.';
COMMENT ON COLUMN public.knowledge_base_files.deleted_at IS
  'Quando o arquivo foi arquivado (exclusao logica). NULL = ativo.';

-- 2) Índices das listas ativas.
CREATE INDEX IF NOT EXISTS knowledge_base_articles_ativos_idx
  ON public.knowledge_base_articles (updated_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS knowledge_base_files_ativos_idx
  ON public.knowledge_base_files (created_at DESC)
  WHERE deleted_at IS NULL;

-- 3) Invariantes do arquivamento (mesmo padrão da nota de contato e da conexão
--    de WhatsApp): autor = usuário logado, coerência entre data e autor,
--    arquivamento definitivo.
CREATE OR REPLACE FUNCTION public.knowledge_base_marca_arquivamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    IF TG_TABLE_NAME = 'knowledge_base_articles' THEN
      -- Artigo arquivado não pode continuar publicado para a IA.
      NEW.is_published := false;
    END IF;
    IF auth.uid() IS NOT NULL THEN
      NEW.deleted_by := public.get_profile_id_for_user(auth.uid());
    END IF;
    IF NEW.deleted_by IS NULL THEN
      RAISE EXCEPTION 'knowledge base archival requires an author'
        USING ERRCODE = '23502';
    END IF;
  ELSIF NEW.deleted_at IS NULL AND OLD.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'knowledge base archival is final'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS knowledge_base_articles_marca_arquivamento ON public.knowledge_base_articles;
CREATE TRIGGER knowledge_base_articles_marca_arquivamento
  BEFORE UPDATE ON public.knowledge_base_articles
  FOR EACH ROW
  EXECUTE FUNCTION public.knowledge_base_marca_arquivamento();

DROP TRIGGER IF EXISTS knowledge_base_files_marca_arquivamento ON public.knowledge_base_files;
CREATE TRIGGER knowledge_base_files_marca_arquivamento
  BEFORE UPDATE ON public.knowledge_base_files
  FOR EACH ROW
  EXECUTE FUNCTION public.knowledge_base_marca_arquivamento();

-- 4) Sem DELETE nas duas tabelas: fora as policies e fora o privilégio.
DO $$
DECLARE p record; t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['knowledge_base_articles', 'knowledge_base_files'] LOOP
    FOR p IN
      SELECT policyname FROM pg_policy
      WHERE polrelid = format('public.%I', t)::regclass AND polcmd = 'd'
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, t);
    END LOOP;
    EXECUTE format('REVOKE DELETE ON public.%I FROM authenticated, anon', t);
  END LOOP;
END;
$$;

-- Rollback (manual, decisão do dono):
--   DROP TRIGGER IF EXISTS knowledge_base_articles_marca_arquivamento ON public.knowledge_base_articles;
--   DROP TRIGGER IF EXISTS knowledge_base_files_marca_arquivamento ON public.knowledge_base_files;
--   DROP FUNCTION IF EXISTS public.knowledge_base_marca_arquivamento();
--   DROP INDEX IF EXISTS public.knowledge_base_articles_ativos_idx;
--   DROP INDEX IF EXISTS public.knowledge_base_files_ativos_idx;
--   ALTER TABLE public.knowledge_base_articles DROP COLUMN IF EXISTS deleted_by, DROP COLUMN IF EXISTS deleted_at;
--   ALTER TABLE public.knowledge_base_files DROP COLUMN IF EXISTS deleted_by, DROP COLUMN IF EXISTS deleted_at;
