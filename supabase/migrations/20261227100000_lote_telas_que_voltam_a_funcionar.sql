-- LOTE DE BANCO 1: telas e rotinas que hoje falham ou nao aparecem.
--
-- Um arquivo so, dividido em partes marcadas (">>> PARTE X" / "<<< PARTE X"): cada parte e a
-- migration de uma PR, com o motivo e a volta dela. Junto porque o caminho oficial de aplicacao
-- (.github/workflows/db-migrate.yml) aceita uma versao pendente por vez.
-- Teste de cada parte: scripts/db-audit/parte-da-migration.sh extrai o trecho.
--
-- Nao apaga linha de nenhuma tabela. Reaplicavel (ensaiado duas vezes sobre a estrutura real).
-- Rollback: cada parte traz o seu; a volta completa e ensaiada fica com o coordenador
-- (estado anterior das funcoes, politicas e gatilhos tocados).
SET LOCAL lock_timeout = '5s';

-- >>> PARTE IDENTIDADES
-- PR #4613: aba Identidades da administracao volta a abrir
-- (veio de 20261226141200_get_identity_matrix_email_text.sql)
-- PLPG-04: a aba Identidades da administracao sempre falhava com 42804
-- "Returned type character varying(255) does not match expected type text in column 2":
-- auth.users.email e varchar(255) e a coluna de retorno e declarada text.
-- Unica mudanca no corpo: u.email::text. Assinatura, guarda de papel, SECURITY DEFINER,
-- search_path, dono e ACL permanecem (CREATE OR REPLACE preserva dono e grants).
CREATE OR REPLACE FUNCTION public.get_identity_matrix()
 RETURNS TABLE(auth_user_id uuid, email text, last_sign_in_at timestamp with time zone, is_banned boolean, profile_id uuid, display_name text, is_active boolean, profile_role_cached text, access_level text, user_roles_list text, effective_permissions text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: admin or supervisor role required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    u.id                                                                AS auth_user_id,
    u.email::text,
    u.last_sign_in_at,
    (u.banned_until IS NOT NULL)                                        AS is_banned,
    p.id                                                                AS profile_id,
    p.name                                                              AS display_name,
    p.is_active,
    p.role                                                              AS profile_role_cached,
    p.access_level,
    (
      SELECT string_agg(r.role::text, ',' ORDER BY r.role::text)
      FROM public.user_roles r WHERE r.user_id = u.id
    )                                                                   AS user_roles_list,
    (
      SELECT string_agg(pm.name, ',' ORDER BY pm.name)
      FROM public.user_roles r
      JOIN public.role_permissions rp ON rp.role = r.role
      JOIN public.permissions pm      ON pm.id = rp.permission_id
      WHERE r.user_id = u.id
    )                                                                   AS effective_permissions,
    u.created_at
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.user_id = u.id
  ORDER BY u.created_at;
END;
$function$;

-- <<< PARTE IDENTIDADES

-- >>> PARTE MODELO_STATUS
-- PR #4614: aprovar, devolver, revisar e arquivar modelo do Talk X
-- (veio de 20261226141100_talkx_template_status_e_arquivo_no_guard.sql)
-- Talk X: aprovar, devolver, enviar para revisao e arquivar template voltam a funcionar.
--
-- Causa: guard_talkx_template_update() so libera UPDATE com snapshot na mesma
-- instrucao ou incremento de use_count. talkx_set_template_status (X090) nao
-- grava snapshot, e a X096 (20261206090000) recriou o gatilho sem o ramo de
-- archived_at da 20261126213000. As RPCs levantavam 42501
-- talkx_template_update_requires_authorized_rpc.
--
-- Correcao: um ramo novo, antes dos de snapshot, libera a mudanca que toca
-- SOMENTE status/approved_by/approved_at/rejection_reason/archived_at e SOMENTE
-- quando quem executa e o dono da tabela, isto e, dentro das RPCs SECURITY
-- DEFINER, que conferem o papel. UPDATE direto do cliente (authenticated/anon)
-- continua barrado; os demais ramos ficam iguais aos da X096. O mesmo ramo
-- cobre o ON DELETE SET NULL de approved_by (a acao referencial roda como o dono
-- da tabela).
--
-- Rollback: reaplicar o CREATE OR REPLACE FUNCTION public.guard_talkx_template_update()
-- da secao 1 de 20261206090000_x096_interactive_no_template.sql.

CREATE OR REPLACE FUNCTION public.guard_talkx_template_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_state_columns constant text[] :=
    ARRAY['status', 'approved_by', 'approved_at', 'rejection_reason', 'archived_at'];
BEGIN
  IF current_user = 'service_role'::name THEN
    RETURN NEW;
  END IF;

  IF current_user = (
       SELECT pg_get_userbyid(relation.relowner)
       FROM pg_catalog.pg_class AS relation
       WHERE relation.oid = TG_RELID
     )
     AND (to_jsonb(NEW) - v_state_columns) = (to_jsonb(OLD) - v_state_columns) THEN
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

REVOKE ALL ON FUNCTION public.guard_talkx_template_update()
  FROM PUBLIC, anon, authenticated;

-- <<< PARTE MODELO_STATUS

-- >>> PARTE MODELO_HISTORICO
-- PR #4615: salvar modelo do Talk X com nota e historico
-- (veio de 20261226141000_talkx_historico_versao_assinatura_e_dono.sql)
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


-- 3) Excluir modelo passa a arquivar (ajuste do lote, fora da PR original).
-- Com o gatilho corrigido, delete_talkx_template voltaria a apagar o modelo e, por cascata, todo o
-- historico de versoes. Regra do dono (15/12/2026): "nunca excluir, no maximo soft delete".
-- Mesma assinatura, mesma permissao e mesma recusa de modelo em uso por campanha.
-- Depende da parte MODELO_STATUS (o gatilho do modelo so aceita mudar archived_at por ela).
-- Rollback: voltar o corpo de 20261126213000 (DELETE FROM public.talkx_templates).
CREATE OR REPLACE FUNCTION public.delete_talkx_template(p_template_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_caller uuid := auth.uid();
  v_profile_id uuid;
  v_owner uuid;
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;

  v_profile_id := public.get_profile_id_for_user(v_caller);
  IF v_profile_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authorized');
  END IF;

  SELECT created_by INTO v_owner
  FROM public.talkx_templates WHERE id = p_template_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'template_not_found');
  END IF;

  IF NOT (v_owner = v_profile_id OR public.is_admin_or_supervisor(v_caller)) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authorized');
  END IF;

  -- N-127b: trava a linha do template ate o fim da transacao antes de conferir
  -- o uso em campanha. Sem ela, EXISTS + DELETE em comandos separados deixam
  -- uma campanha vinculada no meio do caminho (TOCTOU) e a FK SET NULL a orfa.
  PERFORM 1 FROM public.talkx_templates WHERE id = p_template_id FOR UPDATE;

  IF EXISTS (
    SELECT 1 FROM public.talkx_campaigns WHERE template_id = p_template_id
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'talkx_template_in_use');
  END IF;

  -- Arquiva: o modelo e o historico ficam guardados e archive_talkx_template(id, false) devolve.
  UPDATE public.talkx_templates
     SET archived_at = now()
   WHERE id = p_template_id
     AND archived_at IS NULL;

  RETURN jsonb_build_object('ok', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.delete_talkx_template(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_talkx_template(uuid) TO authenticated, service_role;

-- <<< PARTE MODELO_HISTORICO
