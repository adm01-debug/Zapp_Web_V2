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

-- >>> PARTE MODELO_AB
-- PR #4616: teste A/B do Talk X com 2 ou 3 textos volta a salvar
-- (veio de 20261226141300_talkx_variantes_ab_com_texto.sql)
-- save_talkx_template_variants: passa a salvar teste A/B com 2 ou 3 textos (PLPG-02).
-- Corrige quatro defeitos do corpo de 20261010151242:
--   1. consultava talkx_recipients.template_id, coluna que nao existe (42703); agora chega
--      aos destinatarios pelas variantes do template (talkx_recipients.variant_id);
--   2. exigia exatamente uma variante com texto, recusando o A/B com dois textos; agora toda
--      variante precisa de texto (erro variant_content_required);
--   3. gravava as demais como '', recusado por talkx_template_variants_content_check;
--   4. terminava em UPDATE talkx_templates SET updated_at, que a trava
--      guard_talkx_template_update recusa (42501). Salvar variantes nao altera o template, entao
--      o UPDATE saiu: a trava fica como esta e o editor continua com o updated_at que leu
--      (p_expected_updated_at segue detectando edicao do template feita por outra pessoa).
-- Tambem trava a linha do template (FOR NO KEY UPDATE) para duas gravacoes simultaneas nao
-- colidirem em UNIQUE(template_id,label); vale a ultima. Assinatura, owner e grants nao mudam.
-- Rollback: reexecutar o CREATE OR REPLACE FUNCTION de
-- supabase/migrations/20261010151242_save_talkx_template_variants.sql (volta o corpo anterior,
-- com os quatro defeitos; nenhum dado e alterado por esta migration).

CREATE OR REPLACE FUNCTION public.save_talkx_template_variants(
  p_template_id uuid,
  p_expected_updated_at timestamptz,
  p_variants jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $f$
DECLARE
  v_current_updated_at timestamptz;
  v_is_owner boolean;
  v_is_admin boolean;
  v_variant_count integer;
  v_bad_count bigint;
  v_weight_sum integer;
  v_recipient_count bigint;
  v_input_ids uuid[];
  v_removed_count integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;

  SELECT t.updated_at INTO v_current_updated_at
  FROM public.talkx_templates t
  WHERE t.id = p_template_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'template_not_found');
  END IF;

  SELECT EXISTS (
           SELECT 1 FROM public.talkx_templates t
           JOIN public.profiles p ON p.id = t.created_by
           WHERE t.id = p_template_id AND p.user_id = auth.uid()
         ),
         public.is_admin_or_supervisor(auth.uid())
  INTO v_is_owner, v_is_admin;
  IF v_is_owner IS NOT TRUE AND v_is_admin IS NOT TRUE THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authorized');
  END IF;

  -- Serializa gravacoes do mesmo template: a segunda espera a primeira terminar.
  SELECT t.updated_at INTO v_current_updated_at
  FROM public.talkx_templates t
  WHERE t.id = p_template_id
  FOR NO KEY UPDATE;

  IF p_expected_updated_at IS NOT NULL
     AND p_expected_updated_at IS DISTINCT FROM v_current_updated_at THEN
    RETURN jsonb_build_object('ok', false, 'error', 'stale_template');
  END IF;

  -- Payload precisa ser array: nao normalizar para [] (nao apagar variantes por payload invalido)
  IF p_variants IS NULL OR jsonb_typeof(p_variants) <> 'array' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_variants_payload');
  END IF;

  v_variant_count := jsonb_array_length(p_variants);
  IF v_variant_count NOT IN (0, 2, 3) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_variant_count');
  END IF;

  -- 0 variantes: remove todas, desde que nenhuma tenha destinatario
  IF v_variant_count = 0 THEN
    SELECT COUNT(*) INTO v_recipient_count
    FROM public.talkx_recipients r
    WHERE r.variant_id IN (
      SELECT t.id FROM public.talkx_template_variants t WHERE t.template_id = p_template_id
    );
    IF v_recipient_count > 0 THEN
      RETURN jsonb_build_object('ok', false, 'error', 'talkx_variant_in_use');
    END IF;

    DELETE FROM public.talkx_template_variants WHERE template_id = p_template_id;
    GET DIAGNOSTICS v_removed_count = ROW_COUNT;

    RETURN jsonb_build_object('ok', true, 'saved_count', 0, 'removed_count', v_removed_count);
  END IF;

  -- Toda variante do conjunto tem texto proprio (so espacos/quebras de linha nao conta)
  SELECT COUNT(*) INTO v_bad_count
  FROM jsonb_array_elements(p_variants) AS v
  WHERE COALESCE(v->>'content', '') !~ '\S';
  IF v_bad_count > 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'variant_content_required');
  END IF;

  -- Labels validos
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_variants) AS v
    WHERE v->>'label' IS NULL OR v->>'label' NOT IN ('A', 'B', 'C')
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_label');
  END IF;

  -- Labels duplicados
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_variants) AS v
    GROUP BY v->>'label' HAVING COUNT(*) > 1
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'duplicate_label');
  END IF;

  -- Pesos: inteiro de 1 a 100 (regex de 1-3 digitos; CASE garante a ordem do cast)
  SELECT COUNT(*) INTO v_bad_count
  FROM jsonb_array_elements(p_variants) AS v
  WHERE NOT (v ? 'weight')
     OR jsonb_typeof(v->'weight') <> 'number'
     OR CASE WHEN (v->>'weight') ~ '^[0-9]{1,3}$' THEN (v->>'weight')::numeric <= 0 OR (v->>'weight')::numeric > 100
             ELSE true END;
  IF v_bad_count > 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_weight');
  END IF;

  SELECT SUM((v->>'weight')::integer) INTO v_weight_sum
  FROM jsonb_array_elements(p_variants) AS v;
  IF v_weight_sum <> 100 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'weights_must_sum_to_100');
  END IF;

  -- ids do input: precisam ter formato uuid (quando presentes)
  SELECT COUNT(*) INTO v_bad_count
  FROM jsonb_array_elements(p_variants) AS v
  WHERE v->>'id' IS NOT NULL
    AND (v->>'id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  IF v_bad_count > 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_variant_id');
  END IF;

  SELECT array_agg(DISTINCT (v->>'id')::uuid)
  INTO v_input_ids
  FROM jsonb_array_elements(p_variants) AS v
  WHERE v->>'id' IS NOT NULL;

  -- ids do input precisam pertencer a este template
  IF v_input_ids IS NOT NULL THEN
    SELECT COUNT(*) INTO v_bad_count
    FROM unnest(v_input_ids) AS x(id)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.talkx_template_variants t
      WHERE t.id = x.id AND t.template_id = p_template_id
    );
    IF v_bad_count > 0 THEN
      RETURN jsonb_build_object('ok', false, 'error', 'variant_not_found');
    END IF;
  END IF;

  -- Troca de label entre variantes que sobrevivem (A->B e B->A) violaria
  -- UNIQUE(template_id,label) no UPDATE unico; recusar com erro estruturado.
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT (v->>'id')::uuid AS id, v->>'label' AS label
      FROM jsonb_array_elements(p_variants) AS v
      WHERE v->>'id' IS NOT NULL
    ) n
    JOIN public.talkx_template_variants cur
      ON cur.id = n.id AND cur.template_id = p_template_id
    WHERE n.label <> cur.label
      AND EXISTS (
        SELECT 1 FROM public.talkx_template_variants o
        WHERE o.template_id = p_template_id
          AND o.label = n.label
          AND o.id <> n.id
          AND o.id = ANY (v_input_ids)
      )
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'label_conflict');
  END IF;

  -- Recusar remocao de variante que ja tem destinatario
  SELECT COUNT(*) INTO v_recipient_count
  FROM public.talkx_recipients r
  WHERE r.variant_id IN (
    SELECT t.id FROM public.talkx_template_variants t
    WHERE t.template_id = p_template_id
      AND (v_input_ids IS NULL OR t.id <> ALL(v_input_ids))
  );
  IF v_recipient_count > 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'talkx_variant_in_use');
  END IF;

  -- Remover (num unico DELETE) as variantes que nao estao no input
  DELETE FROM public.talkx_template_variants
  WHERE template_id = p_template_id
    AND (v_input_ids IS NULL OR id <> ALL(v_input_ids));
  GET DIAGNOSTICS v_removed_count = ROW_COUNT;

  -- Atualizar as existentes pelo id (preserva o id)
  UPDATE public.talkx_template_variants t
  SET label      = n.label,
      content    = n.content,
      media_url  = n.media_url,
      media_type = n.media_type,
      weight     = n.weight
  FROM (
    SELECT (v->>'id')::uuid            AS id,
           v->>'label'                 AS label,
           COALESCE(v->>'content', '') AS content,
           v->>'media_url'             AS media_url,
           v->>'media_type'            AS media_type,
           (v->>'weight')::integer     AS weight
    FROM jsonb_array_elements(p_variants) AS v
    WHERE v->>'id' IS NOT NULL
  ) AS n
  WHERE t.id = n.id AND t.template_id = p_template_id;

  -- Inserir apenas as novas (sem id)
  INSERT INTO public.talkx_template_variants (template_id, label, content, media_url, media_type, weight)
  SELECT p_template_id,
         v->>'label',
         COALESCE(v->>'content', ''),
         v->>'media_url',
         v->>'media_type',
         (v->>'weight')::integer
  FROM jsonb_array_elements(p_variants) AS v
  WHERE v->>'id' IS NULL;

  RETURN jsonb_build_object('ok', true, 'saved_count', v_variant_count, 'removed_count', v_removed_count);
END;
$f$;

REVOKE EXECUTE ON FUNCTION public.save_talkx_template_variants(uuid, timestamptz, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_talkx_template_variants(uuid, timestamptz, jsonb) TO authenticated;

-- <<< PARTE MODELO_AB

-- >>> PARTE ALERTA_DE_FILA
-- PR #4384: dispensa de alerta de fila passa a ser guardada (cobre #3893, #4055, #4246)
-- (veio de 20261213150500_filaper_profile_id_aponta_para_profiles.sql)
-- FILA-PER: corrige o vinculo de `profile_id` em queue_alert_dismissals.
--
-- A tabela nasceu (migration 20261212070000) com `profile_id uuid default auth.uid() references
-- profiles(id)` e policies comparando `profile_id = auth.uid()`. Em `profiles` o id NAO e o id do
-- `auth.users` — o vinculo e `profiles.user_id`. Resultado: nenhuma dispensa entrava (FK violada)
-- e a tela continuava mostrando o alerta mesmo depois de dispensado.
--
-- Esta migration:
--  1) garante a tabela em ambiente novo (idempotente quando a 20261212070000 ja aplicou);
--  2) troca o default e as policies para `current_profile_id()`, o mesmo criterio das outras
--     tabelas que guardam `profile_id` (ex.: queue_members);
--  3) normaliza no servidor quem ainda manda `auth.uid()` no insert, para que a tela em uso nao
--     perca a dispensa enquanto o cliente nao é atualizado.

create table if not exists public.queue_alert_dismissals (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid not null references public.queues(id) on delete cascade,
  alert_type text not null check (alert_type in ('waiting_contacts', 'wait_time', 'messages_pending', 'assignment_rate')),
  kind text not null default 'dismiss' check (kind in ('dismiss', 'restore')),
  severity text not null default 'warning' check (severity in ('warning', 'critical')),
  metric_value numeric,
  threshold_value numeric,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.queue_alert_dismissals is
  'FILA-PER: historico de dispensa/reexibicao de alerta de fila por usuario. Append-only.';

-- O default errado (`auth.uid()`) nao existe em `profiles.id`.
alter table public.queue_alert_dismissals
  alter column profile_id set default public.current_profile_id();

create index if not exists queue_alert_dismissals_latest_idx
  on public.queue_alert_dismissals (queue_id, alert_type, profile_id, created_at desc);

-- Quem ainda envia `auth.uid()` (cliente anterior a esta correcao) tem o valor trocado pelo
-- profile real do usuario logado ANTES do WITH CHECK da policy. Valor de outro usuario nao e
-- tocado: a policy recusa, como deve.
create or replace function public.queue_alert_dismissals_normaliza_profile()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
  if new.profile_id is null or new.profile_id = auth.uid() then
    new.profile_id := public.current_profile_id();
  end if;
  return new;
end;
$function$;

drop trigger if exists queue_alert_dismissals_normaliza_profile on public.queue_alert_dismissals;
create trigger queue_alert_dismissals_normaliza_profile
  before insert on public.queue_alert_dismissals
  for each row execute function public.queue_alert_dismissals_normaliza_profile();

alter table public.queue_alert_dismissals enable row level security;

-- Leitura: so o proprio historico.
drop policy if exists queue_alert_dismissals_own_read on public.queue_alert_dismissals;
create policy queue_alert_dismissals_own_read on public.queue_alert_dismissals
  for select to authenticated
  using (profile_id = public.current_profile_id());

-- Escrita: em nome proprio e so em fila de que o usuario e membro ativo (admin/supervisor
-- dispensam em nome proprio sem pertencer a fila). Sem policy de UPDATE/DELETE: append-only.
drop policy if exists queue_alert_dismissals_own_insert on public.queue_alert_dismissals;
create policy queue_alert_dismissals_own_insert on public.queue_alert_dismissals
  for insert to authenticated
  with check (
    profile_id = public.current_profile_id()
    and (
      public.is_admin_or_supervisor(auth.uid())
      or exists (
        select 1
        from public.queue_members m
        where m.queue_id = queue_alert_dismissals.queue_id
          and m.profile_id = public.current_profile_id()
          and m.is_active
      )
    )
  );

grant select, insert on public.queue_alert_dismissals to authenticated;

-- <<< PARTE ALERTA_DE_FILA

-- >>> PARTE FILA_SINGU_LID
-- PR #4352: fila do Singu nao trata codigo LID do WhatsApp como telefone
-- (veio de 20261221210000_crm_outbox_nao_enfileira_lid_como_telefone.sql)
-- 20261221210000_crm_outbox_nao_enfileira_lid_como_telefone
-- Conversa encerrada de contato LID legado ia para a fila do Singu com o codigo
-- interno do WhatsApp (14-15 digitos) no lugar do telefone.
--
-- CAUSA (banco oficial, 21/12/2026): `enqueue_crm_sync_from_closure` aceitava de
-- 8 a 15 digitos; o Singu recusa acima de 13 ("deve ter entre 8 e 13 digitos").
-- Cada linha gastava as 20 tentativas e morria como CRM_SYNC: 28 de 28 casos com
-- `contacts.is_lid_legacy = true`.
--
-- O QUE MUDA: so a condicao de telefone valido. Contato LID ou numero fora de
-- 8-13 digitos entra direto como dead_letter/INVALID_PHONE, caminho que a funcao
-- ja tinha: a conversa continua registrada na fila, sem tentativa inutil.
--
-- NATUREZA: DDL (CREATE OR REPLACE), idempotente; nao altera linhas existentes.
-- Rollback: reaplicar a definicao da 20260930500000 (between 8 and 15).

create or replace function public.enqueue_crm_sync_from_closure()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_contact public.contacts%rowtype;
  v_phone text;
  v_phone_valid boolean;
begin
  select * into v_contact from public.contacts where id = NEW.contact_id;
  if not found then return NEW; end if;

  v_phone := regexp_replace(coalesce(v_contact.phone, ''), '[^0-9]', '', 'g');
  -- LID do WhatsApp (14-15 digitos) nao e telefone; o Singu so aceita 8 a 13.
  v_phone_valid := length(v_phone) between 8 and 13
    and not coalesce(v_contact.is_lid_legacy, false);

  insert into public.crm_sync_outbox (
    closure_id, contact_id, idempotency_key, normalized_phone, payload,
    status, last_error_code
  ) values (
    NEW.id,
    NEW.contact_id,
    'closure:' || NEW.id::text,
    case when v_phone_valid then v_phone else null end,
    jsonb_strip_nulls(jsonb_build_object(
      'channel', coalesce(v_contact.channel_type, 'whatsapp'),
      'direction', 'inbound',
      'assunto', left('Conversa encerrada - ' || v_contact.name, 300),
      'resumo', left(coalesce(NEW.notes, NEW.close_reason), 2000),
      -- Ausencia e ausencia: nada e inventado na fronteira com o CRM.
      'sentiment', v_contact.ai_sentiment,
      'zapp_conversation_id', NEW.id::text
    )),
    case when v_phone_valid then 'pending' else 'dead_letter' end,
    case when v_phone_valid then null else 'INVALID_PHONE' end
  ) on conflict (closure_id) do nothing;
  return NEW;
end;
$function$;

revoke all on function public.enqueue_crm_sync_from_closure() from public;

-- <<< PARTE FILA_SINGU_LID

-- >>> PARTE SLA_ABRE_CICLO
-- PR #4626: conversa sem resposta passa a aparecer nos paineis de SLA
-- (veio de 20261226152000_sla_abre_ciclo_na_mensagem_do_cliente.sql)
-- I091 · Conversa sem resposta passa a existir no SLA
--
-- CAUSA: a única função que insere em public.conversation_sla é
-- register_first_response_internal, chamada quando o ATENDENTE responde. Cliente que escreveu e
-- nunca foi respondido não tem linha: some da conta, que por isso mostrava 100% respondidas
-- (medido em 26/12/2026: 4.826 ciclos, 0 com first_response_at nulo; 758 contatos escreveram
-- nos últimos 30 dias sem nenhuma resposta de atendente).
--
-- O QUE MUDA: a mensagem recebida do cliente abre o ciclo com first_response_at nulo quando o
-- contato não tem ciclo em aberto. A resposta fecha a espera no MESMO ciclo, pelo caminho que já
-- existe (20261219316000, passo 1). As telas já leem a tabela: painel de SLA ("pendentes"),
-- War Room, alertas e linha do tempo da conversa.
--
-- NÃO ABRE CICLO: grupo; mensagem apagada; contato na lixeira; conversa que continua encerrada
-- (ex.: nota de pesquisa, que não reabre); mensagem antiga trazida por importação (mais de 24 h,
-- a mesma janela de check_sla_alert_events); mensagem já respondida depois.
-- SEM carga do passado: vale das próximas mensagens em diante.
-- Falha aqui NUNCA derruba o recebimento da mensagem (vira WARNING).
--
-- Rollback:
--   DROP TRIGGER IF EXISTS trg_messages_sla_open_cycle ON public.messages;
--   DROP FUNCTION IF EXISTS public.messages_sla_open_cycle_trigger();

CREATE OR REPLACE FUNCTION public.messages_sla_open_cycle_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_phone text;
  v_status text;
  v_deleted timestamptz;
BEGIN
  IF NEW.created_at < now() - interval '24 hours' THEN
    RETURN NULL;
  END IF;

  -- Roda depois de trg_conversation_reopen_on_inbound (ordem alfabética): se a mensagem
  -- reabriu a conversa, o status lido aqui já é o novo.
  SELECT c.phone, c.conversation_status, c.deleted_at
    INTO v_phone, v_status, v_deleted
    FROM public.contacts c
   WHERE c.id = NEW.contact_id;

  IF NOT FOUND OR v_deleted IS NOT NULL OR v_status IN ('resolved', 'archived') THEN
    RETURN NULL;
  END IF;

  IF v_phone LIKE '%@g.us'
     OR EXISTS (SELECT 1 FROM public.whatsapp_groups g
                 WHERE replace(g.group_id, '@g.us', '') = v_phone) THEN
    RETURN NULL;
  END IF;

  -- Mesma trava de register_first_response_internal: pergunta e resposta quase
  -- simultâneas não abrem dois ciclos.
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.contact_id::text, 42));

  IF EXISTS (SELECT 1 FROM public.conversation_sla cs
              WHERE cs.contact_id = NEW.contact_id AND cs.resolved_at IS NULL)
     OR EXISTS (SELECT 1 FROM public.messages r
                 WHERE r.contact_id = NEW.contact_id
                   AND r.sender = 'agent'
                   AND r.status IN ('sent', 'delivered', 'read')
                   AND r.created_at > NEW.created_at) THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.conversation_sla (contact_id, first_message_at)
  VALUES (NEW.contact_id, NEW.created_at)
  ON CONFLICT (contact_id) WHERE first_response_at IS NULL DO NOTHING;

  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'messages_sla_open_cycle_trigger: ciclo nao aberto (%)', SQLSTATE;
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.messages_sla_open_cycle_trigger() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_messages_sla_open_cycle ON public.messages;
CREATE TRIGGER trg_messages_sla_open_cycle
  AFTER INSERT ON public.messages
  FOR EACH ROW
  WHEN (NEW.sender = 'contact'
        AND NEW.contact_id IS NOT NULL
        AND NEW.whatsapp_group_id IS NULL
        AND NEW.is_deleted IS NOT TRUE)
  EXECUTE FUNCTION public.messages_sla_open_cycle_trigger();

COMMENT ON FUNCTION public.messages_sla_open_cycle_trigger() IS
  'Abre o ciclo de SLA (first_response_at nulo) na mensagem do cliente quando não há ciclo em aberto, para a conversa sem resposta aparecer.';

-- <<< PARTE SLA_ABRE_CICLO

-- >>> PARTE TALKX_DESPACHANTE
-- PR #4464: despachante do Talk X nao marca como feito o job que nao rodou
-- (veio de 20261221140000_x036_despachante_nao_marca_job_sem_fonte.sql)
-- ============================================================================
-- X036 · despachante nao pode marcar `sync_contact_attributes` como cumprido
--
-- SINTOMA MEDIDO EM PRODUCAO (tnnnlkbymytvtqngbbqh, 21/12/2026, via pg_net):
--   `talkx_data_jobs.sync_contact_attributes` (360 min, enabled = true) rodava a
--   cada 15 minutos e devolvia sempre
--     {"processed":0,"updated":0,"batches":0,"failed":0,"skipped":"not_due"}
--   A projecao `talkx_contact_attributes` tinha 4780 linhas e apenas 1 com
--   `crm_synced_at` (10/12); `city`/`state` em 0 linhas. O painel "Jobs de dados"
--   mostrava o job em dia, porque `last_finished_at` era regravado a cada tick.
--
-- CAUSA (arquivo:linha antes desta migration): `public.talkx_run_data_jobs`
--   entrava no ramo do job, NAO chamava rotina nenhuma (so anotava o motivo
--   `fonte externa (edge crm-integration)`) e mesmo assim gravava
--   `last_started_at`/`last_finished_at`. A edge que faz a varredura de verdade
--   (`talkx-data-jobs`) le `last_finished_at` como inicio do intervalo e, ao ver
--   o carimbo fresco do despachante, respondia `not_due` — o job nunca mais
--   varria. Auto-sabotagem: um job que nunca executa renovando o proprio prazo.
--
-- O QUE ESTA MIGRATION MUDA:
--   1. `sync_contact_attributes` sai da lista de rotinas do despachante (o CASE
--      passa a devolver NULL → motivo `sem rotina mapeada para este job`), e
--   2. o despachante deixa de carimbar inicio/fim de job que NAO executou. Quem
--      carimba e quem executa: `attribute_purchases`/`recompute_purchase_metrics`
--      continuam iguais (a rotina roda antes do carimbo de fim); o job da edge
--      passa a ter o intervalo contado a partir da execucao real dela.
--   O agendador `talkx-data-jobs-sync-attrs` (migration 20261201120000, */15)
--   continua sendo o unico disparo do job — nada muda no cron.
--
-- Rollback:
--   Reaplicar a definicao de 20261205183000_x041_atribuicao_restaurada_sobre_conversoes
--   (volta o CASE com sync_contact_attributes e o carimbo incondicional).
--
-- Sem BEGIN/COMMIT de topo: o replay/gateway controla a transacao.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.talkx_run_data_jobs(p_force boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_job    record;
  v_run    boolean;
  v_motivo text;
  v_resumo jsonb := '[]'::jsonb;
  v_rotina text;
BEGIN
  FOR v_job IN
    SELECT job, interval_minutes, enabled, last_started_at
      FROM public.talkx_data_jobs
     ORDER BY job
  LOOP
    v_motivo := NULL;
    v_run := false;
    -- sync_contact_attributes NAO entra: a varredura e a edge talkx-data-jobs,
    -- disparada pelo agendador proprio. O despachante nao tem o payload, entao
    -- executar aqui so servia para carimbar um job que nunca rodava.
    v_rotina := CASE v_job.job
                  WHEN 'recompute_purchase_metrics' THEN 'talkx_recompute_purchase_metrics'
                  WHEN 'attribute_purchases'        THEN 'talkx_attribute_purchases'
                END;

    IF NOT v_job.enabled THEN
      v_motivo := 'desabilitado';
    ELSIF v_rotina IS NULL THEN
      v_motivo := 'sem rotina mapeada para este job';
    ELSIF NOT p_force
          AND v_job.last_started_at IS NOT NULL
          AND v_job.last_started_at > now() - make_interval(mins => GREATEST(v_job.interval_minutes, 1)) THEN
      v_motivo := 'intervalo nao vencido';
    ELSIF NOT EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = v_rotina
    ) THEN
      v_motivo := 'rotina ausente (' || v_rotina || ')';
    ELSE
      v_run := true;
    END IF;

    IF v_run THEN
      -- Carimbo so para job que roda de fato: um job que nao executa nao pode
      -- renovar o proprio prazo (era o que travava a varredura de atributos).
      -- Marca o inicio ANTES de rodar: dois ticks concorrentes nao disparam o mesmo job.
      UPDATE public.talkx_data_jobs
         SET last_started_at = now(), updated_at = now()
       WHERE job = v_job.job;

      BEGIN
        IF v_job.job = 'recompute_purchase_metrics' THEN
          PERFORM public.talkx_recompute_purchase_metrics(500);
        ELSIF v_job.job = 'attribute_purchases' THEN
          PERFORM public.talkx_attribute_purchases();
        END IF;
      EXCEPTION WHEN OTHERS THEN
        v_motivo := 'erro: ' || SQLERRM;
      END;

      UPDATE public.talkx_data_jobs
         SET last_finished_at = now(), updated_at = now()
       WHERE job = v_job.job;
    END IF;

    v_resumo := v_resumo || jsonb_build_object(
      'job', v_job.job,
      'executou', v_run,
      'motivo', v_motivo
    );
  END LOOP;

  RETURN jsonb_build_object('at', now(), 'jobs', v_resumo);
END;
$function$;

COMMENT ON FUNCTION public.talkx_run_data_jobs(boolean) IS
  'X036: despachante dos jobs de DADOS do Talk X (talkx_data_jobs). Respeita interval_minutes; p_force ignora o intervalo. X041: mapeia attribute_purchases. X036 r2: nao mapeia sync_contact_attributes (edge talkx-data-jobs) nem carimba job que nao executou.';

REVOKE ALL ON FUNCTION public.talkx_run_data_jobs(boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.talkx_run_data_jobs(boolean) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.talkx_run_data_jobs(boolean) TO service_role;

-- <<< PARTE TALKX_DESPACHANTE

-- >>> PARTE RESUMO_DE_ERROS
-- PR #4603: resumo diario dos erros do app para os administradores
-- (veio de 20261226110000_resumo_diario_erros_do_app.sql)
-- Resumo diario dos erros do app para os administradores (auditoria do front-end, 25/12/2026).
--
-- CAUSA: o app ja grava os erros do navegador em audit_logs (action = 'client_error'), mas
-- ninguem e avisado: so aparecem para quem abre Telemetria > Navegador.
--
-- MUDANCA: uma vez por dia, as 8h de Sao Paulo, cada admin recebe UMA notificacao no app com o
-- total de erros do dia anterior, quantas pessoas foram afetadas e os tres mais frequentes.
-- Dia sem erro nao gera aviso. Nao cria tabela, nao apaga nada e nao envia nada para fora.
--
-- Idempotencia: dedupe_key 'client-errors:<dia>' + ux_notifications_user_dedupe_key.
-- So admin recebe porque audit_logs so e legivel por admin.
--
-- rollback: SELECT cron.unschedule('client-errors-daily-digest');
-- rollback: DROP FUNCTION IF EXISTS public.notify_client_errors_daily();

CREATE OR REPLACE FUNCTION public.notify_client_errors_daily()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dia     date := (now() AT TIME ZONE 'America/Sao_Paulo')::date - 1;
  v_inicio  timestamptz := v_dia::timestamp AT TIME ZONE 'America/Sao_Paulo';
  v_fim     timestamptz := (v_dia + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
  v_total   integer;
  v_pessoas integer;
  v_top     text;
  v_count   integer;
BEGIN
  SELECT count(*), count(DISTINCT user_id) INTO v_total, v_pessoas
  FROM public.audit_logs
  WHERE action = 'client_error' AND created_at >= v_inicio AND created_at < v_fim;

  IF v_total = 0 THEN
    RETURN 0;
  END IF;

  SELECT string_agg(t.msg || ' (' || t.n || 'x)', '; ' ORDER BY t.n DESC, t.msg) INTO v_top
  FROM (
    SELECT left(regexp_replace(
             coalesce(nullif(btrim(details->>'message'), ''), 'sem mensagem'),
             '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27}|[0-9]+', '#', 'g'), 120) AS msg,
           count(*) AS n
    FROM public.audit_logs
    WHERE action = 'client_error' AND created_at >= v_inicio AND created_at < v_fim
    GROUP BY 1
    ORDER BY 2 DESC, 1
    LIMIT 3
  ) t;

  INSERT INTO public.notifications (user_id, title, message, type, metadata, dedupe_key)
  SELECT DISTINCT ur.user_id,
         CASE WHEN v_total = 1 THEN '1 erro no app em ' ELSE v_total || ' erros no app em ' END
           || to_char(v_dia, 'DD/MM'),
         'Pessoas afetadas: ' || v_pessoas || '. Mais frequentes: ' || v_top
           || '. Veja em Telemetria, aba Navegador.',
         'client_errors_daily',
         jsonb_build_object('dia', v_dia, 'total', v_total, 'pessoas', v_pessoas),
         'client-errors:' || v_dia
  FROM public.user_roles ur
  WHERE ur.role = 'admin'
  ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_client_errors_daily() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_client_errors_daily() TO service_role;

DO $agenda$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'client-errors-daily-digest',
      '0 11 * * *',
      $cron$SELECT public.notify_client_errors_daily()$cron$
    );
  END IF;
END
$agenda$;

-- <<< PARTE RESUMO_DE_ERROS

-- >>> PARTE ANEXO_DE_EMAIL
-- PR #4470: anexo do Gmail deixa de se repetir a cada sincronizacao (cobre #4335 e #4618)
-- (veio de 20261219346000_email_attachments_part_id_estavel.sql)
-- email_attachments: chave de upsert estavel pelo partId da parte MIME
--
-- CAUSA
-- O upsert dos anexos usa `onConflict: email_message_id,gmail_attachment_id`
-- (`supabase/functions/_shared/gmail-helpers.ts:385` e
-- `supabase/functions/gmail-webhook/index.ts:313`), mas o `attachmentId` do
-- Gmail **nao e estavel**: a API devolve um id novo a cada `messages.get` da
-- mesma mensagem. A constraint `email_attachments_msg_att_key` existe e esta
-- correta para o que declara -- ela so nunca casa, porque o lado direito da
-- chave muda. Cada re-sincronizacao da mesma mensagem insere o anexo de novo.
--
-- MEDIDO EM PRODUCAO (21/12/2026, so leitura)
--   email_attachments: 84.790 linhas para 245 e-mails = 346,1 por mensagem
--   pior mensagem: 485e1be4-e154-41ec-ade4-e15b14b64ccc, 10.328 linhas para 2
--     arquivos
--   outra: 4e1d6b46..., 5.233 copias de cada um dos 3 arquivos
--
-- O `partId` da parte MIME, ao contrario, e fixo para a mensagem: identifica a
-- posicao da parte na arvore MIME, que nao muda depois que a mensagem foi
-- entregue.
--
-- EFEITO NA TELA
-- `src/hooks/integrations/useGmail.ts:394` lista os anexos paginando ate o fim:
-- abrir a thread da pior mensagem carrega 10.328 linhas para mostrar 2 arquivos.
-- `supabase/functions/gmail-sync/index.ts:448` autoriza o download procurando
-- `gmail_attachment_id`; com a chave estavel a linha passa a guardar sempre o id
-- MAIS RECENTE, entao esse caminho melhora -- hoje ele pode nao achar o anexo
-- quando o id que o front tem envelheceu.
--
-- O QUE MUDA
-- Coluna `gmail_part_id` e indice unico `(email_message_id, gmail_part_id)`.
-- O indice e TOTAL de proposito: as 84.790 linhas antigas ficam com NULL, e no
-- Postgres NULLs sao distintos entre si num indice unico, entao elas nao
-- conflitam. Indice parcial nao serviria: `ON CONFLICT (a, b)` so infere um
-- indice parcial se o INSERT repetir o predicado, e o PostgREST nao o repete.
--
-- O QUE ESTA MIGRATION NAO FAZ
-- Nao apaga nenhuma das 84.790 linhas -- deleção de dado e decisão do dono.
-- Para a conta crescer, nao a encolhe. Na primeira re-sincronizacao de uma
-- mensagem antiga o upsert por `partId` nao casa as linhas de NULL e insere UMA
-- linha nova por anexo; dai em diante casa sempre.
-- Nao remove `email_attachments_msg_att_key`: ela continua barrando o par
-- (mensagem, attachmentId) repetido, e o UPDATE do upsert atualiza a propria
-- linha, sem violar.
--
-- ROLLBACK
--   DROP INDEX IF EXISTS public.email_attachments_part_unico;
--   ALTER TABLE public.email_attachments DROP COLUMN IF EXISTS gmail_part_id;

ALTER TABLE public.email_attachments
  ADD COLUMN IF NOT EXISTS gmail_part_id text;

COMMENT ON COLUMN public.email_attachments.gmail_part_id IS
  'partId da parte MIME no Gmail: fixo para a mensagem, ao contrario de gmail_attachment_id, que muda a cada messages.get. E a chave de upsert dos anexos. NULL nas linhas gravadas antes de 20261219346000.';

CREATE UNIQUE INDEX IF NOT EXISTS email_attachments_part_unico
  ON public.email_attachments (email_message_id, gmail_part_id);

-- <<< PARTE ANEXO_DE_EMAIL
