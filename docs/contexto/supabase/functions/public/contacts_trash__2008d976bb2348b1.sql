CREATE OR REPLACE FUNCTION public.contacts_trash(p_search text DEFAULT NULL::text, p_limit integer DEFAULT 200, p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, name text, phone text, company text, deleted_at timestamp with time zone, purge_after timestamp with time zone, days_left integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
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
$function$
