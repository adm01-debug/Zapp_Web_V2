-- LOTE DE BANCO 3: regras de acesso.
--
-- Um arquivo so, dividido em partes marcadas (">>> PARTE X" / "<<< PARTE X"): cada parte vem de
-- uma PR. Junto porque o caminho oficial de aplicacao (.github/workflows/db-migrate.yml) aceita uma
-- versao pendente por vez. Teste de cada parte: scripts/db-audit/parte-da-migration.sh.
--
-- Nao apaga linha de nenhuma tabela. Reaplicavel (ensaiado duas vezes sobre a estrutura real).
-- Rollback: a volta completa e ensaiada fica com o coordenador (estado anterior das funcoes,
-- politicas, permissoes e gatilhos tocados).
SET LOCAL lock_timeout = '5s';

-- >>> PARTE PAPEL_PROPRIO
-- PR #4569: consulta de papel responde so sobre quem pergunta; e-mail so muda dentro da propria conta
-- (veio de 20261223130000_x358_oraculo_papeis_proprio_usuario.sql)
-- has_role, is_admin e is_admin_or_supervisor respondem sobre quem esta chamando; chamadas internas
-- (sem usuario na sessao) seguem iguais. A regra de alteracao de email_messages passa a valer tambem
-- para a linha nova.
CREATE OR REPLACE FUNCTION public.role_oracle_internal_ok(p_subject_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    CASE WHEN auth.uid() IS NULL THEN true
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

-- <<< PARTE PAPEL_PROPRIO
