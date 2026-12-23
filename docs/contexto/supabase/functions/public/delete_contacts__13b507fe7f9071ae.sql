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
$function$
