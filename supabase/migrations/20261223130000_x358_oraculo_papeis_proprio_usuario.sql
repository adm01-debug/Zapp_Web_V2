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
--   * UNICO uso com terceiro: public.save_talkx_campaign_draft valida se o responsavel escolhido
--     tem papel admin/supervisor. Essa leitura passa a usar a variante interna
--     role_oracle_internal_ok, restrita a service_role e ao corpo de funcao DEFINER.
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

-- save_talkx_campaign_draft: unico ponto que consulta o papel de OUTRO usuario. Reemite o corpo
-- vigente (20261002381230) trocando apenas a checagem do responsavel por checagem direta em
-- user_roles — a autorizacao que valia (admin/supervisor) continua a mesma.
CREATE OR REPLACE FUNCTION public.save_talkx_campaign_draft(
  p_campaign_id uuid,
  p_name text,
  p_objective text,
  p_audience_source text,
  p_template_id uuid DEFAULT NULL,
  p_scheduled_at timestamp with time zone DEFAULT NULL,
  p_send_window_start time without time zone DEFAULT NULL,
  p_send_window_end time without time zone DEFAULT NULL,
  p_respect_suppression boolean DEFAULT true,
  p_respect_optout boolean DEFAULT true,
  p_schedule_timezone text DEFAULT 'America/Sao_Paulo'::text,
  p_business_hours_only boolean DEFAULT false,
  p_message_body text DEFAULT NULL,
  p_responsible_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_actor_profile_id uuid;
  v_responsible_profile_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'talkx_auth_required' USING ERRCODE = '42501';
  END IF;

  SELECT profile.id
    INTO v_actor_profile_id
    FROM public.profiles AS profile
   WHERE profile.user_id = auth.uid();

  IF v_actor_profile_id IS NULL THEN
    RAISE EXCEPTION 'talkx_profile_not_found' USING ERRCODE = '42501';
  END IF;

  IF p_campaign_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
      FROM public.talkx_campaigns AS c
     WHERE c.id = p_campaign_id
       AND (c.created_by = v_actor_profile_id
            OR COALESCE(public.is_admin_or_supervisor(auth.uid()), false) IS TRUE)
  ) THEN
    RAISE EXCEPTION 'talkx_campaign_not_authorized' USING ERRCODE = '42501';
  END IF;

  IF p_responsible_id IS NULL THEN
    v_responsible_profile_id := v_actor_profile_id;
  ELSE
    v_responsible_profile_id := p_responsible_id;
    -- x358: checagem direta em user_roles em vez de perguntar o papel do responsavel ao oraculo.
    IF NOT EXISTS (
      SELECT 1
        FROM public.profiles AS responsible
        JOIN public.user_roles AS ur ON ur.user_id = responsible.user_id
       WHERE responsible.id = v_responsible_id
         AND responsible.is_active = true
         AND ur.role IN ('admin', 'supervisor')
    ) THEN
      RAISE EXCEPTION 'talkx_responsible_not_authorized' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF p_campaign_id IS NULL THEN
    INSERT INTO public.talkx_campaigns (
      name, objective, audience_source, template_id, scheduled_at,
      send_window_start, send_window_end, respect_suppression, respect_optout,
      schedule_timezone, business_hours_only, message_body, responsible_profile_id, created_by
    ) VALUES (
      p_name, p_objective, p_audience_source, p_template_id, p_scheduled_at,
      p_send_window_start, p_send_window_end, p_respect_suppression, p_respect_optout,
      p_schedule_timezone, p_business_hours_only, p_message_body, v_responsible_profile_id,
      v_actor_profile_id
    )
    RETURNING id INTO p_campaign_id;
    RETURN p_campaign_id;
  END IF;

  UPDATE public.talkx_campaigns AS c
     SET name = p_name,
         objective = p_objective,
         audience_source = p_audience_source,
         template_id = p_template_id,
         scheduled_at = p_scheduled_at,
         send_window_start = p_send_window_start,
         send_window_end = p_send_window_end,
         respect_suppression = p_respect_suppression,
         respect_optout = p_respect_optout,
         schedule_timezone = p_schedule_timezone,
         business_hours_only = p_business_hours_only,
         message_body = p_message_body,
         responsible_profile_id = v_responsible_profile_id,
         updated_at = now()
   WHERE c.id = p_campaign_id;

  RETURN p_campaign_id;
END;
$function$;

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