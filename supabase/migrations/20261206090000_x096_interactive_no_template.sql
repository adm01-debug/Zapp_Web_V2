-- X096 — botoes/enquete do template editaveis no editor de template.
--
-- Antes: `talkx_templates.interactive` existia (20261011000020), mas nenhuma RPC
-- de salvamento levava a coluna — o editor de template nao tinha o campo e o
-- CTA so podia ser criado no assistente de campanha. Agora a RPC canonica
-- (`update_talkx_template_with_snapshot`) e a de nota (`save_talkx_template`)
-- recebem o CTA. O parametro ganha DEFAULT NULL para os chamadores antigos
-- (overload nao e criado: CREATE OR REPLACE preserva a assinatura posicional).
--
-- Rollback (SQL executavel, na ordem):
--   drop function if exists public.update_talkx_template_with_snapshot(uuid, timestamptz, text, text, text, text, text, text, text[], text, text[], text, jsonb);
--   drop function if exists public.save_talkx_template(uuid, timestamptz, text, text, text, text, text, text, text[], text[], text, jsonb);
--   drop function if exists public.talkx_template_interactive_valid(jsonb);
--   (re)aplicar 20261011000017_talkx_template_snapshot_second_update.sql
--   (re)aplicar 20261011000012_talkx_template_save_rpc.sql

-- 1) Guard: o CTA entra no conjunto de campos mutaveis autorizados pelo snapshot.
CREATE OR REPLACE FUNCTION public.guard_talkx_template_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF current_user = 'service_role'::name THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS NOT DISTINCT FROM OLD.id
     AND NEW.name IS NOT DISTINCT FROM OLD.name
     AND NEW.description IS NOT DISTINCT FROM OLD.description
     AND NEW.category IS NOT DISTINCT FROM OLD.category
     AND NEW.content IS NOT DISTINCT FROM OLD.content
     AND NEW.media_url IS NOT DISTINCT FROM OLD.media_url
     AND NEW.media_type IS NOT DISTINCT FROM OLD.media_type
     AND NEW.tags IS NOT DISTINCT FROM OLD.tags
     AND NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.custom_variables IS NOT DISTINCT FROM OLD.custom_variables
     AND NEW.interactive IS NOT DISTINCT FROM OLD.interactive
     AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
     AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
     AND NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at
     AND NEW.use_count = OLD.use_count + 1 THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS NOT DISTINCT FROM OLD.id
     AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
     AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
     AND NEW.use_count IS NOT DISTINCT FROM OLD.use_count
     AND EXISTS (
    SELECT 1
    FROM public.talkx_template_versions AS history
    WHERE history.template_id = OLD.id
      AND history.created_at = statement_timestamp()
      AND history.saved_by = public.get_profile_id_for_user(auth.uid())
      AND history.name IS NOT DISTINCT FROM OLD.name
      AND history.description IS NOT DISTINCT FROM OLD.description
      AND history.category IS NOT DISTINCT FROM OLD.category
      AND history.content IS NOT DISTINCT FROM OLD.content
      AND history.media_url IS NOT DISTINCT FROM OLD.media_url
      AND history.media_type IS NOT DISTINCT FROM OLD.media_type
      AND history.tags IS NOT DISTINCT FROM OLD.tags
      AND history.status IS NOT DISTINCT FROM OLD.status
      AND history.custom_variables IS NOT DISTINCT FROM OLD.custom_variables
     ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'talkx_template_update_requires_authorized_rpc'
    USING ERRCODE = '42501';
END;
$function$;

-- 2) CTA validado no banco com as MESMAS regras do editor (MAX 3 botoes,
--    rotulo 1..20, link so em `https://`, OU enquete com 2..12 opcoes).
CREATE OR REPLACE FUNCTION public.talkx_template_interactive_valid(p_interactive jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_buttons jsonb;
  v_poll jsonb;
  v_has_buttons boolean;
  v_has_poll boolean;
BEGIN
  IF p_interactive IS NULL OR p_interactive = '{}'::jsonb THEN
    RETURN true;
  END IF;
  IF jsonb_typeof(p_interactive) <> 'object' THEN
    RETURN false;
  END IF;

  v_buttons := p_interactive -> 'buttons';
  v_poll := p_interactive -> 'poll';
  v_has_buttons := jsonb_typeof(v_buttons) = 'array' AND jsonb_array_length(v_buttons) > 0;
  v_has_poll := jsonb_typeof(v_poll) = 'object';
  IF v_has_buttons = v_has_poll THEN
    RETURN false;
  END IF;

  IF v_has_buttons THEN
    IF jsonb_array_length(v_buttons) > 3 THEN
      RETURN false;
    END IF;
    IF EXISTS (
      SELECT 1
      FROM jsonb_array_elements(v_buttons) AS button
      WHERE jsonb_typeof(button) <> 'object'
         OR COALESCE(button ->> 'type', '') NOT IN ('reply', 'link')
         OR length(btrim(COALESCE(button ->> 'label', ''))) NOT BETWEEN 1 AND 20
         OR (button ->> 'type' = 'link'
             AND COALESCE(button ->> 'url', '') !~* '^https://\S+$')
    ) THEN
      RETURN false;
    END IF;
    RETURN true;
  END IF;

  IF length(btrim(COALESCE(v_poll ->> 'question', ''))) NOT BETWEEN 1 AND 255 THEN
    RETURN false;
  END IF;
  IF jsonb_typeof(v_poll -> 'options') <> 'array'
     OR jsonb_array_length(v_poll -> 'options') NOT BETWEEN 2 AND 12 THEN
    RETURN false;
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(v_poll -> 'options') AS option
    WHERE length(btrim(option)) NOT BETWEEN 1 AND 24
  ) THEN
    RETURN false;
  END IF;
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.talkx_template_interactive_valid(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talkx_template_interactive_valid(jsonb) TO authenticated, service_role;

-- 3) RPC canonica (sem nota): grava o CTA junto do resto. Um parametro com DEFAULT
--    NO FIM nao casa com CREATE OR REPLACE: e preciso derrubar a assinatura antiga
--    (o grant acompanha a funcao nova, recriado no fim).
DROP FUNCTION IF EXISTS
  public.update_talkx_template_with_snapshot(uuid, timestamptz, text, text, text, text, text, text, text[], text, text[]);

CREATE OR REPLACE FUNCTION public.update_talkx_template_with_snapshot(
  p_template_id uuid,
  p_expected_updated_at timestamptz,
  p_name text,
  p_description text,
  p_category text,
  p_content text,
  p_media_url text,
  p_media_type text,
  p_tags text[],
  p_status text,
  p_custom_variables text[],
  p_interactive jsonb DEFAULT NULL
) RETURNS TABLE(template_id uuid, updated_at timestamptz, version_number integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_actor_profile_id uuid;
  v_template public.talkx_templates%ROWTYPE;
  v_version_number integer;
  v_current_version_id uuid;
  v_current_version_number integer;
  v_snapshot_at timestamptz := statement_timestamp();
  v_updated_at timestamptz;
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501';
  END IF;

  v_actor_profile_id := public.get_profile_id_for_user(auth.uid());
  IF v_actor_profile_id IS NULL THEN
    RAISE EXCEPTION 'authenticated_profile_not_found' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_template
  FROM public.talkx_templates template
  WHERE template.id = p_template_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'talkx_template_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_template.created_by IS DISTINCT FROM v_actor_profile_id
     AND COALESCE(public.is_admin_or_supervisor(auth.uid()), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'talkx_template_not_authorized' USING ERRCODE = '42501';
  END IF;

  IF p_expected_updated_at IS NULL
     OR v_template.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'talkx_template_stale_version' USING ERRCODE = '40001';
  END IF;

  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 200
     OR p_category IS NULL OR length(btrim(p_category)) NOT BETWEEN 1 AND 100
     OR p_content IS NULL OR length(btrim(p_content)) NOT BETWEEN 1 AND 65536
     OR p_status IS NULL
     OR p_status NOT IN ('draft', 'review', 'approved')
     OR (p_description IS NOT NULL AND length(p_description) > 4000)
     OR (p_media_url IS NOT NULL AND (
       length(p_media_url) > 8192 OR p_media_url !~ '^https://'
     ))
     OR (p_media_type IS NOT NULL AND p_media_type NOT IN ('image', 'video', 'document', 'audio'))
     OR COALESCE(cardinality(p_tags), 0) > 50
     OR EXISTS (
       SELECT 1 FROM unnest(COALESCE(p_tags, '{}'::text[])) tag
       WHERE length(tag) NOT BETWEEN 1 AND 64
     )
     OR COALESCE(cardinality(p_custom_variables), 0) > 100
     OR EXISTS (
       SELECT 1 FROM unnest(COALESCE(p_custom_variables, '{}'::text[])) variable
       WHERE variable !~ '^[A-Za-z_][A-Za-z0-9_]{0,63}$'
     )
     OR cardinality(ARRAY(SELECT DISTINCT value FROM unnest(COALESCE(p_custom_variables, '{}'::text[])) value))
        IS DISTINCT FROM cardinality(COALESCE(p_custom_variables, '{}'::text[]))
     OR public.talkx_template_interactive_valid(p_interactive) IS NOT TRUE THEN
    RAISE EXCEPTION 'invalid_talkx_template' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(max(history.version_number), 0) + 1
  INTO v_version_number
  FROM public.talkx_template_versions history
  WHERE history.template_id = p_template_id;

  INSERT INTO public.talkx_template_versions (
    template_id, version_number, name, description, content, category, status,
    media_url, media_type, tags, custom_variables, saved_by, created_at
  ) VALUES (
    v_template.id, v_version_number, v_template.name, v_template.description,
    v_template.content, v_template.category, v_template.status, v_template.media_url,
    v_template.media_type, COALESCE(v_template.tags, '{}'::text[]),
    COALESCE(v_template.custom_variables, '{}'::text[]),
    v_actor_profile_id, v_snapshot_at
  );

  UPDATE public.talkx_templates template
  SET name = btrim(p_name),
      description = p_description,
      category = btrim(p_category),
      content = p_content,
      media_url = p_media_url,
      media_type = p_media_type,
      tags = COALESCE(p_tags, '{}'::text[]),
      status = p_status,
      custom_variables = COALESCE(p_custom_variables, '{}'::text[]),
      interactive = CASE WHEN p_interactive = '{}'::jsonb THEN NULL ELSE p_interactive END,
      updated_at = v_snapshot_at
  WHERE template.id = p_template_id;

  INSERT INTO public.talkx_template_versions (
    template_id, version_number, name, description, content, category, status,
    media_url, media_type, tags, custom_variables, saved_by, created_at
  ) VALUES (
    p_template_id, v_version_number + 1, btrim(p_name), p_description,
    p_content, btrim(p_category), p_status, p_media_url, p_media_type,
    COALESCE(p_tags, '{}'::text[]), COALESCE(p_custom_variables, '{}'::text[]),
    v_actor_profile_id, v_snapshot_at
  )
  RETURNING public.talkx_template_versions.id, public.talkx_template_versions.version_number
  INTO v_current_version_id, v_current_version_number;

  UPDATE public.talkx_templates template
  SET current_version_id = v_current_version_id
  WHERE template.id = p_template_id
  RETURNING template.updated_at INTO v_updated_at;

  RETURN QUERY SELECT p_template_id, v_updated_at, v_current_version_number;
END;
$function$;

-- 4) RPC com nota: mesmo tratamento do CTA.
DROP FUNCTION IF EXISTS
  public.save_talkx_template(uuid, timestamptz, text, text, text, text, text, text, text[], text[], text);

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

REVOKE ALL ON FUNCTION
  public.update_talkx_template_with_snapshot(uuid, timestamptz, text, text, text, text, text, text, text[], text, text[], text, jsonb)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.update_talkx_template_with_snapshot(uuid, timestamptz, text, text, text, text, text, text, text[], text, text[], text, jsonb)
  TO authenticated, service_role;
