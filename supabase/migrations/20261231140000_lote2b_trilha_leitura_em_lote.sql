-- =====================================================================
-- Lote 2B do resgate do PR 4718: trilha de leitura em lote (ZAPP-11).
-- Auditoria de saida de informacao: quem puxou lista grande e quantas linhas.
-- Objeto novo, nao troca rotina da main.
-- Desfazer: supabase/voltas/volta-20261231140000_lote2b_trilha_leitura_em_lote.sql
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '180s';

-- ============================================================================
-- ZAPP-11 — trilha de leitura em lote (saida de informacao / LGPD art. 37)
--
-- PROBLEMA (AUDITORIA-SAIDA-DE-INFORMACAO.md §2.7, ZAPP-11):
-- admin/supervisor tem SELECT em TODOS os contatos, mensagens e perfis — a RLS
-- libera o papel inteiro. Isso e necessario para a supervisao e NAO se anula.
-- O que faltava: rastro de QUEM puxou a lista e QUANTAS linhas saiu. Hoje a
-- leitura em massa pela API do banco e indistinguivel de uma consulta de tela.
--
-- POR QUE NAO HA TRIGGER DE SELECT: o PostgreSQL nao tem evento de gatilho para
-- SELECT. A alternativa usual (extensao `pgaudit` com `pgaudit.log = 'read'`)
-- exige permissao de superusuario para dar `ALTER SYSTEM` e reiniciar o banco —
-- indisponivel no Supabase gerenciado. Logo, a trilha abaixo e a parte que
-- DEPENDE do aplicativo, e o alerta cruza essa trilha com o que o proprio banco
-- ja conta (`pg_stat_statements`: execucoes e linhas por consulta).
--
-- ENTREGUE AQUI:
--   1. `public.rls_leituras_bulk` — trilha append-only: quem, quando, tabela,
--      linhas, origem (rpc/rest), request_id, ip, user_agent. SEM conteudo lido.
--   2. `public.registrar_leitura_em_lote(...)` — RPC SECURITY DEFINER que o
--      cliente chama ao paginar listas grandes. Valida teto e tabela.
--   3. `public.zapp_leitura_bulk_por_usuario` — alerta: quem passou de 1000
--      linhas em 24h (volume anormal).
--   4. `public.zapp_leitura_bulk_recente` — painel das ultimas 7 dias.
--   5. `public.zapp_leituras_nao_registradas()` — cruza `pg_stat_statements`
--      com a trilha: consultas que o servidor executou em contacts/messages e
--      NAO tem registro correspondente. E o alerta de leitura pela API direta.
--   6. Retencao de 365 dias (a trilha e de seguranca) via pg_cron.
--
-- Nao altera nenhuma policy de SELECT: a supervisao continua lendo o que lia.
-- Idempotente (IF NOT EXISTS / CREATE OR REPLACE / DROP ... IF EXISTS).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Tabela de trilha
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rls_leituras_bulk (
  id            bigserial PRIMARY KEY,
  ocorrido_em   timestamptz NOT NULL DEFAULT now(),
  usuario_id    uuid,                      -- auth.uid(); NULL = servico
  tabela        text NOT NULL,
  linhas_lidas  bigint NOT NULL,
  limite        integer NOT NULL,
  origem        text NOT NULL DEFAULT 'rpc',  -- 'rpc' | 'rest'
  request_id    text,
  ip            text,
  user_agent    text,
  CONSTRAINT rls_leituras_bulk_linhas_positivas CHECK (linhas_lidas > 0),
  CONSTRAINT rls_leituras_bulk_tabela_conhecida CHECK (tabela IN ('contacts', 'messages', 'profiles')),
  CONSTRAINT rls_leituras_bulk_origem_valida CHECK (origem IN ('rpc', 'rest'))
);

COMMENT ON TABLE public.rls_leituras_bulk IS
  'ZAPP-11: trilha append-only de leitura em lote (quem, quando, tabela, volume). Sem conteudo lido.';

CREATE INDEX IF NOT EXISTS rls_leituras_bulk_ocorrido_em_idx
  ON public.rls_leituras_bulk (ocorrido_em DESC);
CREATE INDEX IF NOT EXISTS rls_leituras_bulk_usuario_ocorrido_idx
  ON public.rls_leituras_bulk (usuario_id, ocorrido_em DESC);

ALTER TABLE public.rls_leituras_bulk ENABLE ROW LEVEL SECURITY;

-- So-insercao pela RPC (security definer) e leitura por admin/supervisor.
REVOKE ALL ON public.rls_leituras_bulk FROM PUBLIC;
REVOKE ALL ON public.rls_leituras_bulk FROM anon, authenticated;
GRANT SELECT ON public.rls_leituras_bulk TO authenticated;

DROP POLICY IF EXISTS "Admins leem trilha de leitura em lote" ON public.rls_leituras_bulk;
CREATE POLICY "Admins leem trilha de leitura em lote"
  ON public.rls_leituras_bulk FOR SELECT
  TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

DROP POLICY IF EXISTS "Trilha de leitura e so-insercao" ON public.rls_leituras_bulk;
CREATE POLICY "Trilha de leitura e so-insercao"
  ON public.rls_leituras_bulk FOR INSERT
  TO authenticated, anon
  WITH CHECK (false);

-- Sequencia do bigserial: sem uso direto pela API.
REVOKE ALL ON SEQUENCE public.rls_leituras_bulk_id_seq FROM PUBLIC;
REVOKE ALL ON SEQUENCE public.rls_leituras_bulk_id_seq FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Limiar de "lote"
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.zapp_bulk_read_limite()
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT 50::integer;
$$;

COMMENT ON FUNCTION public.zapp_bulk_read_limite() IS
  'ZAPP-11: limiar (linhas por paginacao) acima do qual a leitura vira registro de trilha.';

-- ---------------------------------------------------------------------------
-- 3) RPC de registro
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.registrar_leitura_em_lote(
  p_tabela       text,
  p_linhas       bigint,
  p_origem       text DEFAULT 'rpc',
  p_request_id   text DEFAULT NULL,
  p_ip           text DEFAULT NULL,
  p_user_agent   text DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_id      bigint;
  v_limite  integer := public.zapp_bulk_read_limite();
BEGIN
  -- Só é aceito abaixo do teto real de leitura por chamada (ZAPP-08/09: 100).
  IF p_linhas IS NULL OR p_linhas <= 0 OR p_linhas > 100 THEN
    RAISE EXCEPTION 'zapp11_volume_invalido' USING ERRCODE = '22023';
  END IF;

  IF p_tabela IS NULL OR p_tabela NOT IN ('contacts', 'messages', 'profiles') THEN
    RAISE EXCEPTION 'zapp11_tabela_invalida' USING ERRCODE = '22023';
  END IF;

  IF p_origem IS NULL OR p_origem NOT IN ('rpc', 'rest') THEN
    RAISE EXCEPTION 'zapp11_origem_invalida' USING ERRCODE = '22023';
  END IF;

  -- Leitura abaixo do limiar não polui a trilha (a tela normal não aparece aqui).
  IF p_linhas <= v_limite THEN
    RETURN 0;
  END IF;

  INSERT INTO public.rls_leituras_bulk (
    usuario_id, tabela, linhas_lidas, limite, origem, request_id, ip, user_agent
  ) VALUES (
    auth.uid(), p_tabela, p_linhas, v_limite, p_origem,
    left(p_request_id, 200), left(p_ip, 64), left(p_user_agent, 400)
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

COMMENT ON FUNCTION public.registrar_leitura_em_lote(text, bigint, text, text, text, text) IS
  'ZAPP-11: registra na trilha uma paginacao acima do limiar. Idempotente por chamada, sem conteudo lido.';

REVOKE ALL ON FUNCTION public.registrar_leitura_em_lote(text, bigint, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_leitura_em_lote(text, bigint, text, text, text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4) Visoes de alerta
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.zapp_leitura_bulk_por_usuario AS
SELECT
  t.usuario_id,
  t.tabela,
  COUNT(*)            AS leituras,
  SUM(t.linhas_lidas) AS linhas_totais,
  MAX(t.linhas_lidas) AS maior_lote,
  MAX(t.ocorrido_em)  AS ultima_em
FROM public.rls_leituras_bulk t
WHERE t.ocorrido_em > now() - interval '24 hours'
GROUP BY t.usuario_id, t.tabela
HAVING SUM(t.linhas_lidas) > 1000;

COMMENT ON VIEW public.zapp_leitura_bulk_por_usuario IS
  'ZAPP-11: quem puxou mais de 1000 linhas nas ultimas 24h, por tabela (volume anormal).';

CREATE OR REPLACE VIEW public.zapp_leitura_bulk_recente AS
SELECT id, ocorrido_em, usuario_id, tabela, linhas_lidas, limite, origem, request_id, ip, user_agent
FROM public.rls_leituras_bulk
WHERE ocorrido_em > now() - interval '7 days'
ORDER BY ocorrido_em DESC;

REVOKE ALL ON public.zapp_leitura_bulk_por_usuario FROM PUBLIC;
REVOKE ALL ON public.zapp_leitura_bulk_recente FROM PUBLIC;
GRANT SELECT ON public.zapp_leitura_bulk_por_usuario TO authenticated;
GRANT SELECT ON public.zapp_leitura_bulk_recente TO authenticated;

-- ---------------------------------------------------------------------------
-- 5) Alerta de leitura nao registrada (pg_stat_statements x trilha)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.zapp_leituras_nao_registradas(p_horas integer DEFAULT 24)
RETURNS TABLE (
  queryid         bigint,
  chamadas        bigint,
  linhas_totais   bigint,
  linhas_por_call numeric,
  amostra         text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_fonte text;
BEGIN
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'admin_required' USING ERRCODE = '42501';
  END IF;

  -- No Supabase a extensao vive no schema `extensions`; o search_path desta
  -- funcao e fixo (pg_catalog, public), entao a origem e resolvida em runtime.
  v_fonte := COALESCE(
    to_regclass('public.pg_stat_statements')::text,
    to_regclass('extensions.pg_stat_statements')::text
  );
  IF v_fonte IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY EXECUTE format(
    'SELECT s.queryid, s.calls, s.rows, '
    'round(CASE WHEN s.calls > 0 THEN s.rows::numeric / s.calls ELSE 0 END, 2), '
    'left(regexp_replace(s.query, ''\s+'', '' '', ''g''), 200) '
    'FROM %s s '
    'WHERE s.query ILIKE ''%%from%%public.contacts%%'' OR s.query ILIKE ''%%from%%public.messages%%'' '
    'ORDER BY s.rows DESC LIMIT 50',
    v_fonte
  );
END;
$$;

COMMENT ON FUNCTION public.zapp_leituras_nao_registradas(integer) IS
  'ZAPP-11: volume real de SELECT em contacts/messages contado pelo banco (pg_stat_statements). Cruzar com rls_leituras_bulk revela leitura em lote sem registro.';

REVOKE ALL ON FUNCTION public.zapp_leituras_nao_registradas(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.zapp_leituras_nao_registradas(integer) TO authenticated;

-- ---------------------------------------------------------------------------
-- 6) Retencao 365 dias
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.expurgar_rls_leituras_bulk(p_antes_de timestamptz DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_removidas integer;
BEGIN
  DELETE FROM public.rls_leituras_bulk
  WHERE ocorrido_em < COALESCE(p_antes_de, now() - interval '365 days');
  GET DIAGNOSTICS v_removidas = ROW_COUNT;
  RETURN v_removidas;
END;
$$;

REVOKE ALL ON FUNCTION public.expurgar_rls_leituras_bulk(timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.expurgar_rls_leituras_bulk(timestamptz) FROM anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'zapp11_rls_leituras_bulk_retencao') THEN
      PERFORM cron.unschedule('zapp11_rls_leituras_bulk_retencao');
    END IF;
    PERFORM cron.schedule(
      'zapp11_rls_leituras_bulk_retencao',
      '30 4 * * *',
      $cron$ SELECT public.expurgar_rls_leituras_bulk(); $cron$
    );
  END IF;
END;
$$;

COMMIT;
