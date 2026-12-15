-- EVO-2 — Pressao de contato unificada.
--
-- Especificacao do Multiplix §12: "mostrar comunicacoes recentes provenientes
-- de Campanhas e Multiplix e alertar quando a pessoa ja foi acionada. A regra
-- precisa considerar finalidade e contexto; um aviso operacional necessario
-- nao deve ser confundido com uma repeticao de marketing."
--
-- Por que RPC e nao SELECT do navegador: a resposta agrega TRES origens —
-- `multiplix_recipients` e `campaign_contacts` (campanhas) e as conversas
-- ativas em `contacts`. No navegador isso seriam tres consultas com RLS
-- diferentes e a contagem divergiria entre perfis; no servidor a regra e uma
-- so para todo mundo e o filtro por empresa vem do proprio RPC, nunca de uma
-- lista montada no front.
--
-- O que NAO e pressao: conversa em atendimento. O cliente que escreveu para a
-- empresa nao esta sendo acionado por ela — conta como contexto, nao como
-- acionamento. So disparo (Multiplix ou campanha) marca `acionada`.

CREATE OR REPLACE FUNCTION public.multiplix_pressao_de_contato(
  p_company_ids uuid[],
  p_dias integer DEFAULT 30
)
RETURNS TABLE (
  company_id uuid,
  empresa text,
  acionamentos bigint,
  ultimo_acionamento timestamptz,
  origens text[],
  canal_marketing bigint,
  canal_operacional bigint,
  em_conversa boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH janela AS (
    SELECT now() - (GREATEST(COALESCE(p_dias, 30), 1) || ' days')::interval AS desde
  ),
  alvo AS (
    -- `UNNEST` sem `DISTINCT`: a chamada nunca pede a mesma empresa duas vezes
    -- e o `GROUP BY` final ja consolida.
    SELECT UNNEST(COALESCE(p_company_ids, '{}'::uuid[])) AS id
  ),
  disparos AS (
    SELECT r.company_id, 'multiplix'::text AS origem, r.sent_at AS quando,
           -- Multiplix e acionamento de relacionamento; campanha pode ser
           -- aviso operacional e e classificada na origem dela.
           'operacional'::text AS finalidade
    FROM public.multiplix_recipients AS r
    CROSS JOIN janela
    WHERE r.company_id IN (SELECT id FROM alvo)
      AND r.sent_at IS NOT NULL
      AND r.sent_at >= janela.desde
  ),
  campanhas AS (
    SELECT ct.id AS company_id, 'campanha'::text AS origem, cc.sent_at AS quando,
           'marketing'::text AS finalidade
    FROM public.campaign_contacts AS cc
    JOIN public.contacts AS ct ON ct.id = cc.contact_id
    CROSS JOIN janela
    WHERE ct.id IN (SELECT id FROM alvo)
      AND cc.sent_at IS NOT NULL
      AND cc.sent_at >= janela.desde
  ),
  todos AS (
    SELECT * FROM disparos
    UNION ALL
    SELECT * FROM campanhas
  ),
  conversa AS (
    SELECT ct.id AS company_id
    FROM public.contacts AS ct
    WHERE ct.id IN (SELECT id FROM alvo)
      AND ct.whatsapp_connection_id IS NOT NULL
  )
  SELECT a.id AS company_id,
         MAX(ct.name) AS empresa,
         COUNT(t.quando) AS acionamentos,
         MAX(t.quando) AS ultimo_acionamento,
         COALESCE(ARRAY_AGG(DISTINCT t.origem ORDER BY t.origem) FILTER (WHERE t.origem IS NOT NULL), '{}'::text[]) AS origens,
         COUNT(*) FILTER (WHERE t.finalidade = 'marketing') AS canal_marketing,
         COUNT(*) FILTER (WHERE t.finalidade = 'operacional') AS canal_operacional,
         (EXISTS (SELECT 1 FROM conversa c WHERE c.company_id = a.id)) AS em_conversa
  FROM alvo AS a
  LEFT JOIN public.contacts AS ct ON ct.id = a.id
  LEFT JOIN todos AS t ON t.company_id = a.id
  GROUP BY a.id
  ORDER BY acionamentos DESC, a.id;
$$;

COMMENT ON FUNCTION public.multiplix_pressao_de_contato(uuid[], integer) IS
  'EVO-2 — quantas vezes cada empresa foi acionada (Multiplix + campanhas) na janela, separando marketing de operacional.';

REVOKE ALL ON FUNCTION public.multiplix_pressao_de_contato(uuid[], integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.multiplix_pressao_de_contato(uuid[], integer) TO authenticated;

-- rollback:
-- DROP FUNCTION IF EXISTS public.multiplix_pressao_de_contato(uuid[], integer);
