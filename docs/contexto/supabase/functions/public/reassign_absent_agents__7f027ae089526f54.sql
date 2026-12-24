CREATE OR REPLACE FUNCTION public.reassign_absent_agents(inactive_minutes integer DEFAULT 30)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_absent RECORD; v_new_agent UUID; v_reassigned INTEGER := 0; v_contact RECORD;
BEGIN
  IF (current_setting('request.jwt.claims', true)::jsonb->>'role') = 'authenticated'
     AND NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'reassign_absent_agents: requer perfil admin ou supervisor';
  END IF;
  -- GUARDA: mesma ideia -- sem nenhum membro de fila com sessao recente nao ha
  -- substituto possivel para contato nenhum.
  IF NOT EXISTS (
    SELECT 1 FROM queue_members qm JOIN profiles p ON p.id = qm.profile_id
    WHERE qm.is_active = true AND p.is_active = true
      AND EXISTS (SELECT 1 FROM user_sessions us WHERE us.user_id = p.user_id AND us.is_active = true
                  AND us.last_activity_at > now() - (inactive_minutes || ' minutes')::interval)
  ) THEN
    RETURN 0;
  END IF;
  FOR v_absent IN
    SELECT p.id AS agent_id FROM profiles p
    WHERE p.is_active = true AND EXISTS (SELECT 1 FROM contacts c WHERE c.assigned_to = p.id)
      AND NOT EXISTS (SELECT 1 FROM user_sessions us WHERE us.user_id = p.user_id AND us.is_active = true
        AND us.last_activity_at > now() - (inactive_minutes || ' minutes')::interval)
  LOOP
    FOR v_contact IN SELECT c.id, c.queue_id FROM contacts c WHERE c.assigned_to = v_absent.agent_id
    LOOP
      SELECT qm.profile_id INTO v_new_agent FROM queue_members qm JOIN profiles p ON p.id = qm.profile_id
      WHERE (v_contact.queue_id IS NULL OR qm.queue_id = v_contact.queue_id)
        AND qm.is_active = true AND p.is_active = true AND p.id != v_absent.agent_id
        AND EXISTS (SELECT 1 FROM user_sessions us WHERE us.user_id = p.user_id AND us.is_active = true
          AND us.last_activity_at > now() - (inactive_minutes || ' minutes')::interval)
      ORDER BY (SELECT COUNT(*) FROM contacts cc WHERE cc.assigned_to = qm.profile_id) ASC LIMIT 1;
      IF v_new_agent IS NOT NULL THEN
        UPDATE contacts SET assigned_to = v_new_agent WHERE id = v_contact.id;
        INSERT INTO conversation_events (contact_id, event_type, from_agent_id, to_agent_id, metadata)
        VALUES (v_contact.id, 'absence_reassign', v_absent.agent_id, v_new_agent,
                jsonb_build_object('reason','agent_inactive','inactive_minutes',inactive_minutes));
        v_reassigned := v_reassigned + 1;
      END IF;
    END LOOP;
  END LOOP;
  RETURN v_reassigned;
END; $function$
