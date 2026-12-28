-- PLPG-01 — Talk X: salvar edicao de modelo (com e sem nota) e excluir modelo
-- com historico falhavam com 42883 "function ... does not exist".
--
-- Causa raiz: guard_talkx_template_version_immutable() descobre o dono da RPC
-- canonica convertendo a ASSINATURA dela para regprocedure. A 20261206090000
-- (x096) acrescentou o 12o parametro (jsonb) a
-- update_talkx_template_with_snapshot e nao atualizou o gatilho, que continuou
-- apontando para a assinatura de 11 parametros. Como o gatilho roda em todo
-- INSERT/UPDATE/DELETE de talkx_template_versions, os tres caminhos caiam.
--
-- Junto vai a checagem de dono em save_talkx_template (salvamento com nota): a
-- funcao e SECURITY DEFINER e so exigia sessao com perfil, enquanto a RPC sem
-- nota, a exclusao e a policy de UPDATE exigem dono OU admin/supervisor. O
-- defeito acima escondia o furo; corrigir so o gatilho o reabriria.
--
-- Contrato inalterado (mesmas assinaturas, CREATE OR REPLACE preserva a ACL):
-- nao depende de deploy do front.
--
-- Rollback (SQL executavel: os corpos anteriores; reabre o defeito e o furo):
--   CREATE OR REPLACE FUNCTION public.guard_talkx_template_version_immutable()
--   RETURNS trigger
--   LANGUAGE plpgsql
--   SECURITY INVOKER
--   SET search_path = public, pg_temp
--   AS $function$
--   DECLARE
--     v_rpc_owner name;
--   BEGIN
--     SELECT role.rolname INTO v_rpc_owner
--     FROM pg_proc procedure
--     JOIN pg_roles role ON role.oid = procedure.proowner
--     WHERE procedure.oid = 'public.update_talkx_template_with_snapshot(uuid,timestamptz,text,text,text,text,text,text,text[],text,text[])'::regprocedure;
--
--     -- Em um ON DELETE CASCADE o pai ja nao esta visivel. Isso preserva a
--     -- exclusao canonica do template, sem permitir DELETE direto do historico
--     -- enquanto o pai ainda existe.
--     IF TG_OP = 'DELETE' AND NOT EXISTS (
--       SELECT 1
--       FROM public.talkx_templates AS template
--       WHERE template.id = OLD.template_id
--     ) THEN
--       RETURN OLD;
--     END IF;
--
--     IF current_user IS DISTINCT FROM v_rpc_owner
--        AND current_user IS DISTINCT FROM 'service_role'::name THEN
--       RAISE EXCEPTION 'talkx_template_history_requires_authorized_rpc'
--         USING ERRCODE = '42501';
--     END IF;
--     RETURN COALESCE(NEW, OLD);
--   END;
--   $function$;
--   CREATE OR REPLACE FUNCTION public.save_talkx_template(
--     p_template_id uuid,
--     p_expected_updated_at timestamptz,
--     p_name text,
--     p_content text,
--     p_category text,
--     p_status text,
--     p_media_url text,
--     p_media_type text,
--     p_tags text[],
--     p_custom_variables text[],
--     p_note text,
--     p_interactive jsonb DEFAULT NULL
--   )
--   RETURNS uuid
--   LANGUAGE plpgsql
--   SECURITY DEFINER
--   SET search_path = public, pg_temp
--   AS $function$
--   DECLARE
--     v_template public.talkx_templates%ROWTYPE;
--     v_current_updated_at timestamptz;
--     v_version_number integer;
--     v_version_id uuid;
--     v_actor_profile_id uuid;
--     v_saved_at timestamptz := statement_timestamp();
--   BEGIN
--     IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
--       RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501';
--     END IF;
--
--     v_actor_profile_id := public.get_profile_id_for_user(auth.uid());
--     IF v_actor_profile_id IS NULL THEN
--       RAISE EXCEPTION 'authenticated_profile_not_found' USING ERRCODE = '42501';
--     END IF;
--
--     IF public.talkx_template_interactive_valid(p_interactive) IS NOT TRUE THEN
--       RAISE EXCEPTION 'invalid_talkx_template' USING ERRCODE = '22023';
--     END IF;
--
--     SELECT * INTO v_template
--     FROM public.talkx_templates
--     WHERE id = p_template_id
--     FOR UPDATE;
--
--     IF NOT FOUND THEN
--       RAISE EXCEPTION 'talkx_template_not_found' USING ERRCODE = 'P0002';
--     END IF;
--
--     v_current_updated_at := v_template.updated_at;
--     IF v_current_updated_at IS DISTINCT FROM p_expected_updated_at THEN
--       RAISE EXCEPTION 'optimistic_lock_failed' USING ERRCODE = '40001';
--     END IF;
--
--     SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_version_number
--     FROM public.talkx_template_versions
--     WHERE template_id = p_template_id;
--
--     INSERT INTO public.talkx_template_versions (
--       template_id, version_number, name, description, content, category, status,
--       media_url, media_type, tags, custom_variables, saved_by, created_at, note
--     ) VALUES (
--       p_template_id, v_version_number, v_template.name, v_template.description,
--       v_template.content, v_template.category, v_template.status,
--       v_template.media_url, v_template.media_type, v_template.tags,
--       v_template.custom_variables, v_actor_profile_id, v_saved_at, p_note
--     )
--     RETURNING id INTO v_version_id;
--
--     UPDATE public.talkx_templates
--     SET name = p_name,
--         content = p_content,
--         category = p_category,
--         status = p_status,
--         media_url = p_media_url,
--         media_type = p_media_type,
--         tags = COALESCE(p_tags, '{}'),
--         custom_variables = COALESCE(p_custom_variables, '{}'),
--         interactive = CASE WHEN p_interactive = '{}'::jsonb THEN NULL ELSE p_interactive END,
--         updated_at = now()
--     WHERE id = p_template_id;
--
--     RETURN v_version_id;
--   END;
--   $function$;

-- 1) Gatilho do historico: assinatura atual da RPC canonica.
CREATE OR REPLACE FUNCTION public.guard_talkx_template_version_immutable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_rpc_owner name;
BEGIN
  SELECT role.rolname INTO v_rpc_owner
  FROM pg_proc procedure
  JOIN pg_roles role ON role.oid = procedure.proowner
  WHERE procedure.oid = 'public.update_talkx_template_with_snapshot(uuid,timestamptz,text,text,text,text,text,text,text[],text,text[],jsonb)'::regprocedure;

  -- Em um ON DELETE CASCADE o pai ja nao esta visivel. Isso preserva a
  -- exclusao canonica do template, sem permitir DELETE direto do historico
  -- enquanto o pai ainda existe.
  IF TG_OP = 'DELETE' AND NOT EXISTS (
    SELECT 1
    FROM public.talkx_templates AS template
    WHERE template.id = OLD.template_id
  ) THEN
    RETURN OLD;
  END IF;

  IF current_user IS DISTINCT FROM v_rpc_owner
     AND current_user IS DISTINCT FROM 'service_role'::name THEN
    RAISE EXCEPTION 'talkx_template_history_requires_authorized_rpc'
      USING ERRCODE = '42501';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_talkx_template_version_immutable()
  FROM PUBLIC, anon, authenticated;

-- 2) Salvamento com nota: so o dono do modelo ou admin/supervisor.
CREATE OR REPLACE FUNCTION public.save_talkx_template(
  p_template_id uuid,
  p_expected_updated_at timestamptz,
  p_name text,
  p_content text,
  p_category text,
  p_status text,
  p_media_url text,
  p_media_type text,
  p_tags text[],
  p_custom_variables text[],
  p_note text,
  p_interactive jsonb DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_template public.talkx_templates%ROWTYPE;
  v_current_updated_at timestamptz;
  v_version_number integer;
  v_version_id uuid;
  v_actor_profile_id uuid;
  v_saved_at timestamptz := statement_timestamp();
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501';
  END IF;

  v_actor_profile_id := public.get_profile_id_for_user(auth.uid());
  IF v_actor_profile_id IS NULL THEN
    RAISE EXCEPTION 'authenticated_profile_not_found' USING ERRCODE = '42501';
  END IF;

  IF public.talkx_template_interactive_valid(p_interactive) IS NOT TRUE THEN
    RAISE EXCEPTION 'invalid_talkx_template' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_template
  FROM public.talkx_templates
  WHERE id = p_template_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'talkx_template_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_template.created_by IS DISTINCT FROM v_actor_profile_id
     AND COALESCE(public.is_admin_or_supervisor(auth.uid()), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'talkx_template_not_authorized' USING ERRCODE = '42501';
  END IF;

  v_current_updated_at := v_template.updated_at;
  IF v_current_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'optimistic_lock_failed' USING ERRCODE = '40001';
  END IF;

  SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_version_number
  FROM public.talkx_template_versions
  WHERE template_id = p_template_id;

  INSERT INTO public.talkx_template_versions (
    template_id, version_number, name, description, content, category, status,
    media_url, media_type, tags, custom_variables, saved_by, created_at, note
  ) VALUES (
    p_template_id, v_version_number, v_template.name, v_template.description,
    v_template.content, v_template.category, v_template.status,
    v_template.media_url, v_template.media_type, v_template.tags,
    v_template.custom_variables, v_actor_profile_id, v_saved_at, p_note
  )
  RETURNING id INTO v_version_id;

  UPDATE public.talkx_templates
  SET name = p_name,
      content = p_content,
      category = p_category,
      status = p_status,
      media_url = p_media_url,
      media_type = p_media_type,
      tags = COALESCE(p_tags, '{}'),
      custom_variables = COALESCE(p_custom_variables, '{}'),
      interactive = CASE WHEN p_interactive = '{}'::jsonb THEN NULL ELSE p_interactive END,
      updated_at = now()
  WHERE id = p_template_id;

  RETURN v_version_id;
END;
$function$;

REVOKE ALL ON FUNCTION
  public.save_talkx_template(uuid, timestamptz, text, text, text, text, text, text, text[], text[], text, jsonb)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.save_talkx_template(uuid, timestamptz, text, text, text, text, text, text, text[], text[], text, jsonb)
  TO authenticated, service_role;
