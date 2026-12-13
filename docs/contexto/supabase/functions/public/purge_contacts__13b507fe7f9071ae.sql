CREATE OR REPLACE FUNCTION public.purge_contacts(p_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ids uuid[];
  v_count integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT coalesce((SELECT public.is_admin_or_supervisor(auth.uid())), false) THEN
    RAISE EXCEPTION 'Expurgo definitivo exige admin ou supervisor.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  SELECT array_agg(c.id) INTO v_ids
    FROM public.contacts c
   WHERE c.id = ANY(p_ids)
     AND c.deleted_at IS NOT NULL
     AND public.contact_trash_purge_after(c.deleted_at) <= now();

  IF v_ids IS NULL THEN
    RAISE EXCEPTION 'Nenhum contato elegivel: o expurgo definitivo so libera depois de 30 dias na lixeira.'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  DELETE FROM public.copilot_sessions        WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_feedback        WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_help_requests   WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_outcomes        WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_conversation_scores WHERE contact_id = ANY(v_ids);

  BEGIN
    DELETE FROM public.contacts WHERE id = ANY(v_ids);
    GET DIAGNOSTICS v_count = ROW_COUNT;
  EXCEPTION WHEN foreign_key_violation THEN
    RAISE EXCEPTION 'Expurgo bloqueado: o contato ainda tem vinculos (conversas/mensagens) que precisam de tratamento antes.'
      USING ERRCODE = 'foreign_key_violation';
  END;

  RETURN v_count;
END;
$function$
