-- x358: os oraculos de papel (has_role, is_admin_or_supervisor, is_admin) so respondem
-- sobre o proprio chamador, e o UPDATE de email_messages ganha WITH CHECK.
--
-- Rollback:
--   CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
--     LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
--     AS $function$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $function$;
--   CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
--     LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
--     AS $function$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin', 'supervisor')) $function$;
--   CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid) RETURNS boolean
--     LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
--     AS $function$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'admin'::app_role) $function$;
--   DROP POLICY IF EXISTS "Users can update messages of own accounts" ON public.email_messages;
--   CREATE POLICY "Users can update messages of own accounts" ON public.email_messages FOR UPDATE
--     TO authenticated USING (EXISTS (SELECT 1 FROM public.gmail_accounts ga WHERE ga.id = gmail_account_id AND ga.user_id = auth.uid()));
--
-- Por que: as tres funcoes tem EXECUTE para authenticated e respondem sobre _user_id arbitrario —
-- qualquer pessoa logada descobria o papel de qualquer colega (reconhecimento para escalar acesso).
-- A mesma protecao ja existe em public.secd_caller_ok (20261007004545), aplicada em
-- user_has_permission e is_team_conversation_member. Aqui ela alcanca os tres oraculos de papel.
--
-- Usos levantados antes da mudanca (policies, funcoes, rpc no front e nas edges):
--   * policies e funcoes: SEMPRE com auth.uid() como sujeito -> seguem identicas;
--   * src/ (useMultiplixSendConnections, useMultiplixSavedAudiences, useCRMAdminAccess) e todas as
--     edges: passam o proprio user.id -> seguem identicas; as edges com chave de servico caem no
--     ramo interno (auth.uid() nulo) -> seguem identicas;
--   * nenhum uso com sujeito de terceiro sobrou para corrigir: o antigo save_talkx_campaign_draft
--     (20261002381230) consultava o papel do responsavel escolhido, mas o corpo vigente (x119,
--     20261129190100) nao faz mais — so consulta auth.uid(). Na varredura, os demais usos de
--     is_admin_or_supervisor/has_role com variavel (ia108b, x125, x146, x090, x103) leem a
--     variavel de auth.uid().
--
-- Comportamento para chamada de aplicacao (authenticated/anon): sujeito de outro usuario devolve
-- false; sujeito nulo devolve false. Nao levanta excecao porque estas funcoes sao chamadas dentro
-- de expressoes de POLICY e uma excecao derrubaria a query inteira em vez de restringir a linha.

CREATE OR REPLACE FUNCTION public.role_oracle_internal_ok(p_subject_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    -- contexto interno (cron, service_role, gatilho/funcao DEFINER): responde sobre qualquer sujeito
    CASE WHEN auth.uid() IS NULL THEN true
         -- chamador de aplicacao: so sobre o proprio sujeito
         ELSE p_subject_user_id = auth.uid()
    END;
$function$;

REVOKE ALL ON FUNCTION public.role_oracle_internal_ok(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.role_oracle_internal_ok(uuid) TO service_role;

COMMENT ON FUNCTION public.role_oracle_internal_ok(uuid) IS
'x358: decide se o chamador pode consultar o papel do sujeito. Interno (auth.uid() nulo) passa; chamada de aplicacao so sobre o proprio sujeito.';

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
      AND public.role_oracle_internal_ok(_user_id)
  )
$function$;

CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('admin', 'supervisor')
      AND public.role_oracle_internal_ok(_user_id)
  )
$function$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role = 'admin'::public.app_role
      AND public.role_oracle_internal_ok(_user_id)
  )
$function$;

REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_admin_or_supervisor(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;

-- email_messages: o UPDATE so tinha USING. Sem WITH CHECK a linha pode sair da conta do dono
-- (gmail_account_id passa a apontar para conta alheia) porque o WITH CHECK ausente herda o USING
-- da linha ANTIGA. Repetir o USING como WITH CHECK fecha esse caminho.
DROP POLICY IF EXISTS "Users can update messages of own accounts" ON public.email_messages;
CREATE POLICY "Users can update messages of own accounts"
  ON public.email_messages FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.gmail_accounts ga WHERE ga.id = gmail_account_id AND ga.user_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.gmail_accounts ga WHERE ga.id = gmail_account_id AND ga.user_id = auth.uid())
  );

-- Guard: falha fechado se algum objeto saiu diferente do esperado.
DO $guard$
DECLARE
  v_missing text[] := ARRAY[]::text[];
BEGIN
  IF to_regprocedure('public.role_oracle_internal_ok(uuid)') IS NULL THEN
    v_missing := v_missing || 'role_oracle_internal_ok';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public' AND tablename = 'email_messages'
       AND policyname = 'Users can update messages of own accounts'
       AND cmd = 'UPDATE' AND with_check IS NOT NULL
  ) THEN
    v_missing := v_missing || 'email_messages_with_check';
  END IF;
  IF has_function_privilege('anon', 'public.role_oracle_internal_ok(uuid)', 'EXECUTE') THEN
    v_missing := v_missing || 'role_oracle_internal_ok_anon';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.has_role(uuid, public.app_role)', 'EXECUTE') THEN
    v_missing := v_missing || 'has_role_authenticated';
  END IF;
  IF array_length(v_missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'x358_objetos_ausentes: %', array_to_string(v_missing, ', ');
  END IF;
END;
$guard$;