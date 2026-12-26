-- E030 (plano de pendencias, etapa 30): a conta manda no proprio acesso.
--
-- Problemas fechados aqui:
--   1) public.login_attempts (e-mail + IP de quem falhou o login) era legivel por
--      SUPERVISOR via RLS. Supervisor nao responde por acesso de conta: passa a ler
--      so por RPC auditada, com e-mail mascarado. Admin continua lendo a tabela.
--   2) a RPC public.trusted_domains_effective() expoe a lista de dominios
--      confiaveis (mesma precedencia de handle_new_user_role) sem abrir app_settings
--      para quem nao e admin - o convite de usuario consulta por ela.
--   3) admin_login_attempts() e admin_blocked_accounts(): leitura paginada e
--      auditada das tentativas e dos bloqueios ativos, sem IP em claro.
--
-- Nada e destrutivo: nenhuma coluna, linha ou politica de escrita e removida.

-- ---------------------------------------------------------------------------
-- 1) login_attempts: leitura direta so para admin
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Admins and supervisors can view login attempts" ON public.login_attempts;
DROP POLICY IF EXISTS "Only admins can view login attempts" ON public.login_attempts;
CREATE POLICY "Only admins can view login attempts"
  ON public.login_attempts FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

COMMENT ON POLICY "Only admins can view login attempts" ON public.login_attempts IS
  'E030: e-mail e IP de tentativas de login sao dado de conta - so admin le direto. Supervisor consulta por admin_login_attempts()/admin_blocked_accounts(), com e-mail mascarado e auditoria.';

-- ---------------------------------------------------------------------------
-- 2) dominios confiaveis: leitura para quem ja pode convidar
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trusted_domains_effective()
RETURNS text[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_actor   uuid := auth.uid();
  v_lista   text;
BEGIN
  IF v_actor IS NULL OR NOT public.is_admin_or_supervisor(v_actor) THEN
    RAISE EXCEPTION 'admin_or_supervisor_required' USING ERRCODE = '42501';
  END IF;

  -- Mesma precedencia e mesmo default de public.handle_new_user_role().
  SELECT value INTO v_lista FROM public.app_settings WHERE key = 'trusted_domains';
  v_lista := coalesce(
    nullif(v_lista, ''),
    nullif(current_setting('app.settings.trusted_domains', true), ''),
    'promobrindes.com.br'
  );

  RETURN ARRAY(
    SELECT lower(btrim(d))
    FROM unnest(string_to_array(v_lista, ',')) AS d
    WHERE btrim(d) <> ''
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.trusted_domains_effective() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trusted_domains_effective() TO authenticated, service_role;

COMMENT ON FUNCTION public.trusted_domains_effective() IS
  'E030: lista de dominios confiaveis em lowercase, na precedencia de handle_new_user_role (app_settings -> app.settings.trusted_domains -> promobrindes.com.br). Exige admin ou supervisor; service_role usa no convite de usuario.';

-- ---------------------------------------------------------------------------
-- 2b) mascara de e-mail: uma implementacao so, usada pela leitura e pelo desbloqueio
-- ---------------------------------------------------------------------------
-- O chamador devolve o valor MASCARADO que recebeu (a tela nunca ve o e-mail
-- completo), entao o banco precisa reconhecer o mascarado de volta. Como a
-- mascara preserva o dominio, ela e injetiva dentro do dominio; o desbloqueio
-- recusa quando existe mais de uma conta com a mesma mascara (ambiguidade).
CREATE OR REPLACE FUNCTION public.mask_email(p_email text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $fn$
  SELECT CASE
    WHEN p_email IS NULL THEN '***'
    WHEN position('@' IN p_email) > 0
      THEN left(split_part(p_email, '@', 1), 1) || '***@' || split_part(p_email, '@', 2)
    ELSE '***'
  END;
$fn$;

REVOKE ALL ON FUNCTION public.mask_email(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mask_email(text) TO authenticated, service_role;

COMMENT ON FUNCTION public.mask_email(text) IS
  'E030: "primeira letra + ***@dominio". Unica implementacao da mascara, usada pela leitura auditada e pelo desbloqueio por e-mail mascarado.';

-- admin_unlock_login passa a aceitar o e-mail mascarado que a tela recebeu:
-- 1) tenta a chave exata (e-mail completo, caminho antigo, sem mudanca);
-- 2) se nao houver linha, resolve o mascarado entre as tentativas existentes;
-- 3) mascarado ambiguo (mesma mascara em duas linhas) -> recusa, sem efeito.
DROP FUNCTION IF EXISTS public.admin_unlock_login(text);
CREATE OR REPLACE FUNCTION public.admin_unlock_login(p_email text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_actor        uuid := auth.uid();
  v_alvo         text := lower(btrim(p_email));
  v_chave        text;
  v_emails       text[];
  v_attempt_id   uuid;
  v_attempts     integer;
  v_locked_until timestamptz;
BEGIN
  -- Autorizacao ANTES de qualquer efeito: um nao-admin nao pode inferir o
  -- estado da conta pelo silencio da RPC.
  IF NOT public.is_admin(v_actor) THEN
    RAISE EXCEPTION 'admin_required' USING ERRCODE = '42501';
  END IF;

  IF v_alvo IS NULL OR v_alvo = '' THEN
    RAISE EXCEPTION 'invalid_email' USING ERRCODE = '22023';
  END IF;

  v_chave := v_alvo;
  IF NOT EXISTS (SELECT 1 FROM public.login_attempts la WHERE la.email = v_chave) THEN
    SELECT array_agg(la.email) INTO v_emails FROM public.login_attempts la WHERE public.mask_email(la.email) = v_alvo;
    IF v_emails IS NULL OR cardinality(v_emails) = 0 THEN
      RETURN;  -- nada a destravar: sem efeito, sem trilha
    END IF;
    IF cardinality(v_emails) > 1 THEN
      RAISE EXCEPTION 'masked_email_ambiguous'
        USING ERRCODE = '22023', HINT = 'informe o e-mail completo';
    END IF;
    v_chave := v_emails[1];
  END IF;

  DELETE FROM public.login_attempts la
  WHERE la.email = v_chave
  RETURNING la.id, la.attempt_count, la.locked_until
  INTO v_attempt_id, v_attempts, v_locked_until;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_actor,
    'login_unlock',
    'login_attempts',
    v_attempt_id,
    jsonb_build_object(
      'email_masked', public.mask_email(v_chave),
      'attempts', v_attempts,
      'was_locked', (v_locked_until IS NOT NULL AND v_locked_until > now())
    )
  );
END;
$fn$;
REVOKE EXECUTE ON FUNCTION public.admin_unlock_login(text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.admin_unlock_login(text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3) leitura auditada para supervisor
-- ---------------------------------------------------------------------------
-- E-mail mascarado na saida (primeira letra + ***@dominio) e IP nao sai em claro:
-- a aba Acessos precisa saber QUEM travou e QUANDO, nao registrar o dispositivo.
CREATE OR REPLACE FUNCTION public.admin_login_attempts(p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
RETURNS TABLE (
  id uuid,
  email_masked text,
  attempt_count integer,
  last_attempt_at timestamptz,
  locked_until timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_actor uuid := auth.uid();
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
BEGIN
  IF NOT public.is_admin_or_supervisor(v_actor) THEN
    RAISE EXCEPTION 'admin_or_supervisor_required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, details)
  VALUES (
    v_actor, 'login_attempts_viewed', 'login_attempts',
    jsonb_build_object('limit', v_limit, 'offset', v_offset)
  );

  RETURN QUERY
  SELECT la.id,
         public.mask_email(la.email) AS email_masked,
         la.attempt_count,
         la.last_attempt_at,
         la.locked_until
  FROM public.login_attempts la
  ORDER BY la.last_attempt_at DESC
  LIMIT v_limit OFFSET v_offset;
END;
$fn$;

REVOKE ALL ON FUNCTION public.admin_login_attempts(integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_login_attempts(integer, integer) TO authenticated;

COMMENT ON FUNCTION public.admin_login_attempts(integer, integer) IS
  'E030: tentativas de login mais recentes, e-mail mascarado e sem IP, para admin e supervisor. Cada consulta grava login_attempts_viewed em audit_logs.';

CREATE OR REPLACE FUNCTION public.admin_blocked_accounts(p_limit integer DEFAULT 50)
RETURNS TABLE (
  email_masked text,
  attempt_count integer,
  locked_until timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_actor uuid := auth.uid();
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
BEGIN
  IF NOT public.is_admin_or_supervisor(v_actor) THEN
    RAISE EXCEPTION 'admin_or_supervisor_required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT public.mask_email(la.email),
         la.attempt_count,
         la.locked_until
  FROM public.login_attempts la
  WHERE la.locked_until IS NOT NULL AND la.locked_until > now()
  ORDER BY la.locked_until DESC
  LIMIT v_limit;
END;
$fn$;

REVOKE ALL ON FUNCTION public.admin_blocked_accounts(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_blocked_accounts(integer) TO authenticated;

COMMENT ON FUNCTION public.admin_blocked_accounts(integer) IS
  'E030: contas travadas agora, e-mail mascarado; leitura pura (sem trilha) para o cartao de bloqueios da aba Acessos.';

-- Rollback (rodar manualmente se precisar voltar):
--   DROP FUNCTION IF EXISTS public.admin_blocked_accounts(integer);
--   DROP FUNCTION IF EXISTS public.admin_login_attempts(integer, integer);
--   DROP FUNCTION IF EXISTS public.trusted_domains_effective();
--   DROP FUNCTION IF EXISTS public.mask_email(text);
--   -- admin_unlock_login volta a versao de 20261016005650_admin_unlock_login.sql
--   DROP POLICY IF EXISTS "Only admins can view login attempts" ON public.login_attempts;
--   CREATE POLICY "Admins and supervisors can view login attempts"
--     ON public.login_attempts FOR SELECT USING (is_admin_or_supervisor(auth.uid()));