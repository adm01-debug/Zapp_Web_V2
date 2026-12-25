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
         CASE
           WHEN position('@' IN la.email) > 0
             THEN left(split_part(la.email, '@', 1), 1) || '***@' || split_part(la.email, '@', 2)
           ELSE '***'
         END AS email_masked,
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
  SELECT CASE
           WHEN position('@' IN la.email) > 0
             THEN left(split_part(la.email, '@', 1), 1) || '***@' || split_part(la.email, '@', 2)
           ELSE '***'
         END,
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
--   DROP POLICY IF EXISTS "Only admins can view login attempts" ON public.login_attempts;
--   CREATE POLICY "Admins and supervisors can view login attempts"
--     ON public.login_attempts FOR SELECT USING (is_admin_or_supervisor(auth.uid()));