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
$function$
