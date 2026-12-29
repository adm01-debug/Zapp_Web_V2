CREATE OR REPLACE FUNCTION public.inbox_unread_total()
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH ctx AS MATERIALIZED (
    SELECT
      (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v) AS visible_ids,
      public.get_profile_id_for_user(auth.uid())                            AS profile_id,
      public.is_admin_or_supervisor(auth.uid())                             AS is_admin
  ),
  candidatos AS MATERIALIZED (
    SELECT DISTINCT m.contact_id
    FROM public.messages AS m
    WHERE m.sender = 'contact'
      AND m.is_read IS NOT TRUE
      AND m.contact_id IS NOT NULL
  )
  SELECT COALESCE(count(*), 0)::bigint
  FROM candidatos AS c
  JOIN public.contacts AS ct ON ct.id = c.contact_id
  CROSS JOIN ctx
  WHERE public.can_edit_contact(ct.assigned_to, ct.queue_id, ctx.visible_ids, ctx.profile_id, ctx.is_admin);
$function$
