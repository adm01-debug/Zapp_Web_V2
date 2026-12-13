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
$function$
