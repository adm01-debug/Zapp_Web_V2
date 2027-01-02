CREATE OR REPLACE FUNCTION public.historico_buscar(p_termo text, p_tipo text DEFAULT NULL::text, p_so_links boolean DEFAULT false, p_desde timestamp with time zone DEFAULT NULL::timestamp with time zone, p_tags text[] DEFAULT NULL::text[], p_limite integer DEFAULT 20)
 RETURNS TABLE(id uuid, contact_id uuid, contato_nome text, tipo text, conteudo text, criada_em timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
 SET plan_cache_mode TO 'force_custom_plan'
AS $function$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
  v_ve_tudo boolean := public.is_admin_or_supervisor(auth.uid());
  -- Mesma regra de is_contact_visible_to_user, calculada uma vez: por mensagem, a busca passava de 8 s.
  v_donos uuid[] := ARRAY(SELECT public.get_visible_agent_ids(auth.uid()));
  v_filas uuid[] := ARRAY(SELECT q.queue_id FROM public.queue_members q WHERE q.profile_id = public.get_profile_id_for_user(auth.uid()) AND q.is_active);
  -- Curingas do LIKE digitados pela pessoa valem como texto.
  v_termo text := '%' || replace(replace(replace(btrim(p_termo), '\', '\\'), '%', '\%'), '_', '\_') || '%';
BEGIN
  IF v_uid IS NULL OR (length(btrim(coalesce(p_termo, ''))) < 2 AND p_tipo IS NULL AND p_so_links IS NOT TRUE) THEN
    RETURN;
  END IF;
  RETURN QUERY
  SELECT m.id, c.id, btrim(c.name || ' ' || coalesce(c.surname, '')), m.tipo, public.historico_assinatura_atual(m.conteudo, m.autor = 'atendente'), m.criada_em
  FROM public.mensagens_historico m
  JOIN public.historico_conversas h ON h.id = m.conversa_id
  JOIN public.contacts c ON c.id = h.contact_id
  WHERE (m.message_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.messages z WHERE z.id = m.message_id AND z.anonymized_at IS NULL))
    AND NOT EXISTS (SELECT 1 FROM public.historico_ajustes j WHERE j.mensagem_id = m.id AND j.oculta)
    AND (v_termo IS NULL OR m.conteudo ILIKE v_termo)
    AND (p_tipo IS NULL OR m.tipo = p_tipo)
    AND (p_so_links IS NOT TRUE OR m.conteudo ILIKE '%http://%' OR m.conteudo ILIKE '%https://%' OR m.conteudo ILIKE '%www.%')
    AND (p_desde IS NULL OR m.criada_em >= p_desde)
    AND (p_tags IS NULL OR c.tags && p_tags)
    AND (v_ve_tudo OR c.assigned_to = ANY (v_donos) OR c.queue_id = ANY (v_filas))
  ORDER BY m.criada_em DESC, m.id DESC
  LIMIT least(greatest(coalesce(p_limite, 20), 1), 100);
END;
$function$
