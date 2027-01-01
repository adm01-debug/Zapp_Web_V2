-- Desfaz a 20270101060000_e117_arquivamento_contatos_mesclagem_departamentos.
-- Formato igual ao da 20270101030000: funcoes voltam a forma anterior (delete direto);
-- as tabelas/colunas novas so saem se estiverem vazias; com dado gravado elas ficam e
-- reaplicar a migration volta a usa-las. Nenhum dado e apagado.
-- Rollback: reaplicar a migration 20270101060000.
SET lock_timeout = '5s';
SET statement_timeout = '180s';
BEGIN;

CREATE OR REPLACE FUNCTION public.delete_contact(p_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE v_id uuid; BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE public.contacts c
     SET deleted_at = now()
   WHERE c.id = p_id
     AND c.deleted_at IS NULL
     AND public.can_edit_contact(c.assigned_to, c.queue_id,
              (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
              (SELECT public.get_profile_id_for_user(auth.uid())),
              (SELECT public.is_admin_or_supervisor(auth.uid())))
  RETURNING c.id INTO v_id;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Contato nao encontrado ou sem permissao para excluir.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  DELETE FROM public.copilot_sessions WHERE contact_id = v_id;
  DELETE FROM public.copilot_feedback WHERE contact_id = v_id;
  DELETE FROM public.copilot_help_requests WHERE contact_id = v_id;
  DELETE FROM public.copilot_outcomes WHERE contact_id = v_id;
  DELETE FROM public.copilot_conversation_scores WHERE conversation_id = v_id;
  DELETE FROM public.copilot_learning_moments WHERE conversation_id = v_id;
  DELETE FROM public.copilot_objection_catalog WHERE conversation_id = v_id;

  RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.delete_contacts(p_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE v_count integer; v_ids uuid[]; BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  WITH excluidos AS (
    UPDATE public.contacts c
       SET deleted_at = now()
     WHERE c.id = ANY(p_ids)
       AND c.deleted_at IS NULL
       AND public.can_edit_contact(c.assigned_to, c.queue_id,
                (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
                (SELECT public.get_profile_id_for_user(auth.uid())),
                (SELECT public.is_admin_or_supervisor(auth.uid())))
    RETURNING c.id
  )
  SELECT array_agg(id), count(*) INTO v_ids, v_count FROM excluidos;

  v_count := coalesce(v_count, 0);

  IF v_count = 0 THEN
    RAISE EXCEPTION 'Nenhum contato excluido: sem permissao ou ja excluido.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  DELETE FROM public.copilot_sessions WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_feedback WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_help_requests WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_outcomes WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_conversation_scores WHERE conversation_id = ANY(v_ids);
  DELETE FROM public.copilot_learning_moments WHERE conversation_id = ANY(v_ids);
  DELETE FROM public.copilot_objection_catalog WHERE conversation_id = ANY(v_ids);

  RETURN v_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.contacts_trash(
  p_search text DEFAULT NULL,
  p_limit integer DEFAULT 200,
  p_offset integer DEFAULT 0
)
RETURNS TABLE(
  id uuid,
  name text,
  phone text,
  company text,
  deleted_at timestamptz,
  purge_after timestamptz,
  days_left integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT c.id,
         c.name,
         c.phone,
         c.company,
         c.deleted_at,
         public.contact_trash_purge_after(c.deleted_at) AS purge_after,
         -- Expurgo desligado: NULL em vez de 0, para nenhum cliente calcular
         -- "faltam 0 dias" e oferecer apagar de vez.
         CASE
           WHEN public.contact_trash_purge_after(c.deleted_at) IS NULL THEN NULL
           ELSE GREATEST(0, ceil(extract(epoch FROM (public.contact_trash_purge_after(c.deleted_at) - now())) / 86400))::integer
         END AS days_left
    FROM public.contacts c
   WHERE c.deleted_at IS NOT NULL
     AND public.can_edit_contact(
           c.assigned_to,
           c.queue_id,
           (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
           (SELECT public.get_profile_id_for_user(auth.uid())),
           (SELECT public.is_admin_or_supervisor(auth.uid()))
         )
     AND (
           v_search IS NULL
           OR c.name ILIKE '%' || v_search || '%'
           OR c.phone ILIKE '%' || v_search || '%'
           OR coalesce(c.company, '') ILIKE '%' || v_search || '%'
         )
   ORDER BY c.deleted_at DESC
   LIMIT LEAST(GREATEST(coalesce(p_limit, 200), 1), 500)
  OFFSET GREATEST(coalesce(p_offset, 0), 0);
END;
$function$;

CREATE OR REPLACE FUNCTION public.restore_contacts(p_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  WITH restaurados AS (
    UPDATE public.contacts c
       SET deleted_at = NULL
     WHERE c.id = ANY(p_ids)
       AND c.deleted_at IS NOT NULL
       AND public.can_edit_contact(
             c.assigned_to,
             c.queue_id,
             (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
             (SELECT public.get_profile_id_for_user(auth.uid())),
             (SELECT public.is_admin_or_supervisor(auth.uid()))
           )
    RETURNING c.id
  )
  SELECT count(*) INTO v_count FROM restaurados;

  IF coalesce(v_count, 0) = 0 THEN
    RAISE EXCEPTION 'Nenhum contato restaurado: sem permissao ou o contato nao esta na lixeira.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN v_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.merge_contacts_atomic(
  p_primary_id uuid,
  p_secondary_ids uuid[],
  p_merged_fields jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_secondary_ids uuid[];
  v_expected integer;
  v_locked integer;
  v_relation record;
  v_moved bigint := 0;
  v_affected bigint;
  v_secondary_link public.crm_contact_links%ROWTYPE;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND COALESCE(public.is_admin_or_supervisor(auth.uid()), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'insufficient_privilege' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(DISTINCT id ORDER BY id), count(DISTINCT id)
  INTO v_secondary_ids, v_expected
  FROM unnest(COALESCE(p_secondary_ids, ARRAY[]::uuid[])) AS ids(id)
  WHERE id IS NOT NULL AND id <> p_primary_id;

  IF p_primary_id IS NULL OR v_expected IS NULL OR v_expected < 1 OR v_expected > 50 THEN
    RAISE EXCEPTION 'invalid_contact_merge_set' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(COALESCE(p_merged_fields, '{}'::jsonb)) <> 'object'
     OR EXISTS (
       SELECT 1 FROM jsonb_object_keys(COALESCE(p_merged_fields, '{}'::jsonb)) AS key
       WHERE key NOT IN ('name','surname','nickname','phone','email','company','job_title','contact_type','avatar_url','tags')
     ) THEN
    RAISE EXCEPTION 'invalid_contact_merge_fields' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.contacts
  WHERE id = p_primary_id OR id = ANY(v_secondary_ids)
  ORDER BY id
  FOR UPDATE;
  GET DIAGNOSTICS v_locked = ROW_COUNT;
  IF v_locked <> v_expected + 1 THEN
    RAISE EXCEPTION 'contact_merge_target_missing' USING ERRCODE = 'P0002';
  END IF;

  IF EXISTS (SELECT 1 FROM public.crm_contact_links WHERE zapp_contact_id = p_primary_id)
     AND EXISTS (SELECT 1 FROM public.crm_contact_links WHERE zapp_contact_id = ANY(v_secondary_ids)) THEN
    RAISE EXCEPTION 'crm_contact_link_conflict' USING ERRCODE = '23505';
  END IF;
  SELECT * INTO v_secondary_link
  FROM public.crm_contact_links
  WHERE zapp_contact_id = ANY(v_secondary_ids)
  ORDER BY zapp_contact_id
  LIMIT 1;
  IF FOUND AND (
    SELECT count(*) FROM public.crm_contact_links WHERE zapp_contact_id = ANY(v_secondary_ids)
  ) > 1 THEN
    RAISE EXCEPTION 'crm_contact_link_conflict' USING ERRCODE = '23505';
  END IF;
  IF v_secondary_link.id IS NOT NULL THEN
    UPDATE public.crm_contact_links
    SET zapp_contact_id = p_primary_id, verified_at = now()
    WHERE id = v_secondary_link.id;
  END IF;

  -- Mesclagem autorizada em andamento: o loop abaixo reatribui contact_id das notas (e demais
  -- FKs) do secundario para o primario. O guard de identidade das notas aceita essa reatribuicao
  -- SOMENTE enquanto este sinal transacional estiver ligado.
  PERFORM set_config('app.contact_merge_identity', 'on', true);

  -- Move todas as FKs simples atuais e futuras que apontem para contacts(id).
  -- Unique/conflict em qualquer dependencia aborta e reverte a transacao inteira.
  FOR v_relation IN
    SELECT ns.nspname AS schema_name, rel.relname AS table_name, att.attname AS column_name
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = rel.relnamespace
    JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = con.conkey[1]
    WHERE con.contype = 'f'
      AND con.confrelid = 'public.contacts'::regclass
      AND array_length(con.conkey, 1) = 1
      AND array_length(con.confkey, 1) = 1
      AND ns.nspname = 'public'
      AND rel.relname <> 'crm_contact_links'
  LOOP
    EXECUTE format(
      'UPDATE %I.%I SET %I = $1 WHERE %I = ANY($2)',
      v_relation.schema_name, v_relation.table_name,
      v_relation.column_name, v_relation.column_name
    ) USING p_primary_id, v_secondary_ids;
    GET DIAGNOSTICS v_affected = ROW_COUNT;
    v_moved := v_moved + v_affected;
  END LOOP;

  -- Desliga o sinal: o resto da funcao/transacao volta ao caminho padrao (nota imutavel).
  PERFORM set_config('app.contact_merge_identity', 'off', true);

  DELETE FROM public.contacts WHERE id = ANY(v_secondary_ids);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'contact_merge_delete_failed' USING ERRCODE = 'P0002';
  END IF;

  -- Grava os campos escolhidos no primario SOMENTE depois que os secundarios ja foram apagados:
  -- se p_merged_fields->>'phone' for o telefone do secundario, o valor so fica livre apos o
  -- DELETE acima (contacts_phone_key e UNIQUE NOT DEFERRABLE).
  UPDATE public.contacts
  SET
    name = CASE WHEN p_merged_fields ? 'name' THEN NULLIF(p_merged_fields->>'name', '') ELSE name END,
    surname = CASE WHEN p_merged_fields ? 'surname' THEN p_merged_fields->>'surname' ELSE surname END,
    nickname = CASE WHEN p_merged_fields ? 'nickname' THEN p_merged_fields->>'nickname' ELSE nickname END,
    phone = CASE WHEN p_merged_fields ? 'phone' THEN NULLIF(p_merged_fields->>'phone', '') ELSE phone END,
    email = CASE WHEN p_merged_fields ? 'email' THEN p_merged_fields->>'email' ELSE email END,
    company = CASE WHEN p_merged_fields ? 'company' THEN p_merged_fields->>'company' ELSE company END,
    job_title = CASE WHEN p_merged_fields ? 'job_title' THEN p_merged_fields->>'job_title' ELSE job_title END,
    contact_type = CASE WHEN p_merged_fields ? 'contact_type' THEN p_merged_fields->>'contact_type' ELSE contact_type END,
    avatar_url = CASE WHEN p_merged_fields ? 'avatar_url' THEN p_merged_fields->>'avatar_url' ELSE avatar_url END,
    tags = CASE WHEN p_merged_fields ? 'tags' THEN ARRAY(
      SELECT DISTINCT value FROM jsonb_array_elements_text(p_merged_fields->'tags') AS value
    ) ELSE tags END,
    updated_at = now()
  WHERE id = p_primary_id;

  RETURN jsonb_build_object(
    'primary_id', p_primary_id,
    'merged_contacts', v_expected,
    'moved_relations', v_moved
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_message_provenance_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
  c_status_default constant text := 'sent';
  c_deleted_content constant text := '[Mensagem apagada]';
BEGIN
  IF current_user IN ('postgres', 'service_role') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.sender IS DISTINCT FROM 'agent' THEN
      RAISE EXCEPTION 'message_sender_forbidden' USING ERRCODE = '42501';
    END IF;
    IF NEW.external_id IS NOT NULL THEN
      RAISE EXCEPTION 'message_external_id_forbidden' USING ERRCODE = '42501';
    END IF;
    IF NEW.media_url IS NOT NULL THEN
      RAISE EXCEPTION 'message_media_url_forbidden' USING ERRCODE = '42501';
    END IF;

    -- (SEC-RLS-01) status e os carimbos de entrega sao do banco, nao do cliente.
    IF NEW.status IS DISTINCT FROM c_status_default THEN
      RAISE EXCEPTION 'message_status_forbidden' USING ERRCODE = '42501';
    END IF;
    IF NEW.created_at IS DISTINCT FROM now() THEN
      RAISE EXCEPTION 'message_created_at_forbidden' USING ERRCODE = '42501';
    END IF;
    IF NEW.status_updated_at IS DISTINCT FROM now() THEN
      RAISE EXCEPTION 'message_status_updated_at_forbidden' USING ERRCODE = '42501';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.media_url IS DISTINCT FROM OLD.media_url
       OR NEW.contact_id IS DISTINCT FROM OLD.contact_id
       OR NEW.sender IS DISTINCT FROM OLD.sender
       OR NEW.agent_id IS DISTINCT FROM OLD.agent_id
       OR NEW.external_id IS DISTINCT FROM OLD.external_id THEN
      RAISE EXCEPTION 'message_provenance_forbidden' USING ERRCODE = '42501';
    END IF;

    -- (SEC-RLS-01) carimbos de entrega: nao se escolhe status nem instante numa
    -- linha existente (era o vetor de forjar o SLA com 'failed' -> 'sent').
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'message_status_forbidden' USING ERRCODE = '42501';
    END IF;
    IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'message_created_at_forbidden' USING ERRCODE = '42501';
    END IF;
    IF NEW.status_updated_at IS DISTINCT FROM OLD.status_updated_at THEN
      RAISE EXCEPTION 'message_status_updated_at_forbidden' USING ERRCODE = '42501';
    END IF;

    -- (SEC-RLS-01) o texto do cliente nao se reescreve. Unica excecao: o par
    -- exato do "apagar" usado pelo inbox em qualquer origem, com o caption
    -- intacto.
    IF OLD.sender = 'contact'
       AND (NEW.content IS DISTINCT FROM OLD.content
            OR NEW.caption IS DISTINCT FROM OLD.caption)
       AND NOT (NEW.is_deleted IS TRUE
                AND NEW.content = c_deleted_content
                AND NEW.caption IS NOT DISTINCT FROM OLD.caption) THEN
      RAISE EXCEPTION 'message_contact_content_forbidden' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_message_immutable_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
BEGIN
  -- Edges (service_role) continuam atualizando status, external_id e midia.
  IF current_user = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Identidade da mensagem: nunca muda pelo cliente autenticado. O dono da RPC
  -- (postgres) nao e barrado aqui porque complete_outbound_message troca
  -- external_id/status; o conteudo tem guarda propria abaixo, que vale para ele
  -- tambem.
  IF current_user <> 'postgres' THEN
    IF NEW.sender IS DISTINCT FROM OLD.sender
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.external_id IS DISTINCT FROM OLD.external_id
       OR NEW.contact_id IS DISTINCT FROM OLD.contact_id
       OR NEW.agent_id IS DISTINCT FROM OLD.agent_id THEN
      RAISE EXCEPTION 'message_immutable_columns_forbidden'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Conteudo: so pela RPC edit_message (dono + marca de sessao) ou no soft
  -- delete inicial com o tombstone padrao. Um UPDATE direto de content por
  -- authenticated cai aqui, mesmo dentro da janela de edicao; ligar is_deleted=true
  -- com outro texto, reescrever uma mensagem ja apagada ou desfazer is_deleted
  -- nao vira atalho.
  IF OLD.is_deleted IS TRUE
     AND NEW.is_deleted IS NOT TRUE
     AND current_user NOT IN ('postgres', 'service_role') THEN
    RAISE EXCEPTION 'message_undelete_forbidden'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.content IS DISTINCT FROM OLD.content
     AND NOT (OLD.is_deleted IS NOT TRUE
              AND NEW.is_deleted IS TRUE
              AND NEW.content = '[Mensagem apagada]')
     AND NOT (current_user = 'postgres'
              AND coalesce(current_setting('app.edit_message_rpc', true), 'off') = 'on')
     -- Expurgo por prazo (LGPD, 20261128190000 + 20261204160000): o dono da funcao
     -- SECURITY DEFINER grava o tombstone de retencao na primeira anonimizacao da linha.
     AND NOT (current_user = 'postgres'
              AND OLD.anonymized_at IS NULL
              AND NEW.anonymized_at IS NOT NULL
              AND NEW.content = '[mensagem expurgada por prazo de retencao]') THEN
    RAISE EXCEPTION 'message_content_edit_requires_rpc'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.delete_department(
  p_department_id uuid,
  p_move_to uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_department_name text;
  v_members integer := 0;
  v_conversations integer := 0;
  v_queues integer := 0;
  v_moved_members integer := 0;
  v_moved_conversations integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin(v_uid) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT d.name INTO v_department_name
  FROM public.departments d
  WHERE d.id = p_department_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'department_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF p_move_to IS NOT NULL THEN
    IF p_move_to = p_department_id THEN
      RAISE EXCEPTION 'invalid_move_target' USING ERRCODE = '22023';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.departments d WHERE d.id = p_move_to) THEN
      RAISE EXCEPTION 'move_target_not_found' USING ERRCODE = 'P0002';
    END IF;

    -- O indice unico idx_team_conversations_dept_unique admite UMA conversa de
    -- type='department' por departamento: mover duas colidiria. Recusa antes do DML.
    IF EXISTS (
         SELECT 1 FROM public.team_conversations tc
          WHERE tc.department_id = p_department_id AND tc.type = 'department'
       )
       AND EXISTS (
         SELECT 1 FROM public.team_conversations tc
          WHERE tc.department_id = p_move_to AND tc.type = 'department'
       )
    THEN
      RAISE EXCEPTION 'move_target_already_has_department_conversation' USING ERRCODE = '22023';
    END IF;
  END IF;

  SELECT count(*) INTO v_members
  FROM public.profiles p
  WHERE p.department_id = p_department_id;

  SELECT count(*) INTO v_conversations
  FROM public.team_conversations tc
  WHERE tc.department_id = p_department_id;

  SELECT count(DISTINCT qm.queue_id) INTO v_queues
  FROM public.queue_members qm
  JOIN public.profiles p ON p.id = qm.profile_id
  WHERE p.department_id = p_department_id
    AND qm.is_active IS NOT FALSE;

  IF (v_members > 0 OR v_conversations > 0 OR v_queues > 0) AND p_move_to IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'department_in_use',
      'members', v_members,
      'conversations', v_conversations,
      'queues', v_queues
    );
  END IF;

  IF p_move_to IS NOT NULL THEN
    -- O gatilho update_profiles_updated_at regrava updated_at em QUALQUER UPDATE. Uma
    -- movimentacao de vinculo (quem pertence a qual departamento) nao e mudanca de conteudo
    -- do perfil, entao a data nao deve ser reescrita (recusa real de 06/10). Desliga SO esse
    -- gatilho durante o UPDATE e o religa logo depois, na MESMA transacao: erro adiante
    -- aborta tudo e o gatilho volta intacto (DDL e transacional).
    ALTER TABLE public.profiles DISABLE TRIGGER update_profiles_updated_at;
    UPDATE public.profiles
       SET department_id = p_move_to
     WHERE department_id = p_department_id;
    GET DIAGNOSTICS v_moved_members = ROW_COUNT;
    ALTER TABLE public.profiles ENABLE TRIGGER update_profiles_updated_at;

    -- Mesmo motivo para as conversas migradas.
    ALTER TABLE public.team_conversations DISABLE TRIGGER update_team_conversations_updated_at;
    UPDATE public.team_conversations
       SET department_id = p_move_to
     WHERE department_id = p_department_id;
    GET DIAGNOSTICS v_moved_conversations = ROW_COUNT;
    -- A FK de team_conversations e DEFERRABLE: o UPDATE deixa evento pendente e o
    -- ALTER ... ENABLE recusaria com "pending trigger events". Forco as checagens
    -- diferidas agora (SET CONSTRAINTS e do escopo da transacao) e religo o gatilho.
    SET CONSTRAINTS ALL IMMEDIATE;
    ALTER TABLE public.team_conversations ENABLE TRIGGER update_team_conversations_updated_at;
  END IF;

  DELETE FROM public.departments WHERE id = p_department_id;

  IF p_move_to IS NOT NULL THEN
    INSERT INTO public.department_audit_logs (department_id, action, profile_id, details)
    VALUES (
      p_move_to,
      'delete_department',
      public.current_profile_id(),
      jsonb_build_object(
        'deleted_department_id', p_department_id,
        'deleted_department_name', v_department_name,
        'moved_members', v_moved_members,
        'moved_conversations', v_moved_conversations
      )
    );
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    'delete_department',
    'department',
    p_department_id,
    jsonb_build_object(
      'department_name', v_department_name,
      'move_to', p_move_to,
      'moved_members', v_moved_members,
      'moved_conversations', v_moved_conversations,
      'had_queue_links', v_queues
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'department_id', p_department_id,
    'name', v_department_name,
    'moved_members', v_moved_members,
    'moved_conversations', v_moved_conversations
  );
END;
$fn$;

CREATE OR REPLACE FUNCTION public.departments_overview()
RETURNS TABLE (
  department_id uuid,
  name text,
  is_active boolean,
  member_count bigint,
  queue_count bigint,
  conversation_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $fn$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    d.id,
    d.name,
    d.is_active,
    (SELECT count(*) FROM public.profiles p WHERE p.department_id = d.id),
    (SELECT count(DISTINCT qm.queue_id)
       FROM public.queue_members qm
       JOIN public.profiles p2 ON p2.id = qm.profile_id
      WHERE p2.department_id = d.id
        AND qm.is_active IS NOT FALSE),
    (SELECT count(*) FROM public.team_conversations tc WHERE tc.department_id = d.id)
  FROM public.departments d
  ORDER BY d.name;
END;
$fn$;


-- Recria o vocabulario de department_audit_logs como na main (sem archive_department/restore_department).
ALTER TABLE public.department_audit_logs
  DROP CONSTRAINT IF EXISTS department_audit_logs_action_check;
ALTER TABLE public.department_audit_logs
  ADD CONSTRAINT department_audit_logs_action_check CHECK (action IN (
    'accept_invite', 'create_invite', 'join_department', 'leave_department',
    'remove_member', 'update_settings', 'delete_department', 'create_department',
    'update_role', 'kick_member', 'create_group', 'delete_group',
    'whatsapp_updated', 'access_requested',
    'invite_created', 'invite_revoked', 'invite_accepted', 'member_added',
    'member_removed', 'department_transferred',
    'add_member', 'delete_invite'
  )) NOT VALID;

-- Funcoes que so existiam por causa da E117.
DROP FUNCTION IF EXISTS public.restore_contact_merge(uuid[]);
DROP FUNCTION IF EXISTS public.restore_department(uuid);
DROP FUNCTION IF EXISTS public.departments_archived();

-- Triggers e funcao da trilha de arquivamento de contato.
DROP TRIGGER IF EXISTS trg_audit_contact_archival_change ON public.contacts;
DROP FUNCTION IF EXISTS public.audit_contact_archival_change();

-- ACL: devolve o DELETE direto que a main tinha (authenticated em departments; o de contacts
-- na main era o padrao da tabela - nada a devolver alem de retirar o REVOKE da E117).
GRANT DELETE ON public.departments TO authenticated;

-- Colunas e indices da E117 (so saem se nao ha linha arquivada/mesclada).
DO $do$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.contacts
   WHERE archived_at IS NOT NULL OR archived_by IS NOT NULL OR archived_reason IS NOT NULL OR merged_into_contact_id IS NOT NULL;
  IF v_n = 0 THEN
    DROP INDEX IF EXISTS public.idx_contacts_merged_into;
    ALTER TABLE public.contacts
      DROP COLUMN IF EXISTS archived_at,
      DROP COLUMN IF EXISTS archived_by,
      DROP COLUMN IF EXISTS archived_reason,
      DROP COLUMN IF EXISTS merged_into_contact_id;
  ELSE
    RAISE NOTICE 'contacts: % linhas arquivadas/mescladas; colunas archived_* mantidas', v_n;
  END IF;
END
$do$;

DO $do$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.departments WHERE archived_at IS NOT NULL OR archived_by IS NOT NULL;
  IF v_n = 0 THEN
    DROP INDEX IF EXISTS public.idx_departments_active;
    ALTER TABLE public.departments
      DROP COLUMN IF EXISTS archived_at,
      DROP COLUMN IF EXISTS archived_by;
  ELSE
    RAISE NOTICE 'departments: % linhas arquivadas; colunas archived_* mantidas', v_n;
  END IF;
END
$do$;

-- Colunas extras em contact_deletion_audit e constraint original.
DO $do$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.contact_deletion_audit
   WHERE operation IN ('archive','unarchive') OR archived_at_from IS NOT NULL OR archived_at_to IS NOT NULL;
  IF v_n = 0 THEN
    ALTER TABLE public.contact_deletion_audit
      DROP CONSTRAINT IF EXISTS contact_deletion_audit_operation_check,
      DROP CONSTRAINT IF EXISTS contact_deletion_audit_shape_check;
    ALTER TABLE public.contact_deletion_audit
      DROP COLUMN IF EXISTS archived_at_from,
      DROP COLUMN IF EXISTS archived_at_to;
    ALTER TABLE public.contact_deletion_audit
      ADD CONSTRAINT contact_deletion_audit_operation_check CHECK (operation = ANY (ARRAY['delete','restore','update_marker','purge']));
    ALTER TABLE public.contact_deletion_audit
      ADD CONSTRAINT contact_deletion_audit_shape_check CHECK (
        ((operation = 'delete'::text) AND (deleted_at_from IS NULL) AND (deleted_at_to IS NOT NULL)) OR
        ((operation = 'restore'::text) AND (deleted_at_from IS NOT NULL) AND (deleted_at_to IS NULL)) OR
        ((operation = 'purge'::text) AND (NOT (deleted_at_from IS DISTINCT FROM deleted_at_to))) OR
        ((operation = 'update_marker'::text) AND (deleted_at_from IS NOT NULL) AND (deleted_at_to IS NOT NULL) AND (deleted_at_from IS DISTINCT FROM deleted_at_to))
      );
  ELSE
    RAISE NOTICE 'contact_deletion_audit: % linhas de arquivamento; colunas archived_* mantidas', v_n;
  END IF;
END
$do$;

-- Tabelas novas: so saem se vazias.
DO $do$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.contact_archival_audit;
  IF v_n = 0 THEN
    DROP TABLE IF EXISTS public.contact_archival_audit;
  ELSE
    RAISE NOTICE 'contact_archival_audit: % linhas; tabela mantida', v_n;
  END IF;
  SELECT count(*) INTO v_n FROM public.contact_archival_manifest;
  IF v_n = 0 THEN
    DROP TABLE IF EXISTS public.contact_archival_manifest;
  ELSE
    RAISE NOTICE 'contact_archival_manifest: % linhas; tabela mantida', v_n;
  END IF;
END
$do$;

COMMIT;
