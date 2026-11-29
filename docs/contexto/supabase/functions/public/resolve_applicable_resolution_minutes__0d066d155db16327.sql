CREATE OR REPLACE FUNCTION public.resolve_applicable_resolution_minutes(p_contact_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_company text;
  v_job_title text;
  v_contact_type text;
  v_queue_id uuid;
  v_assigned_to uuid;
  v_minutes integer;
BEGIN
  SELECT c.company, c.job_title, c.contact_type, c.queue_id, c.assigned_to
  INTO v_company, v_job_title, v_contact_type, v_queue_id, v_assigned_to
  FROM public.contacts c
  WHERE c.id = p_contact_id;

  -- Mesma precedência de resolve_applicable_first_response_minutes, numa
  -- consulta só: cada nível vale na ausência dos mais específicos.
  SELECT rule.resolution_minutes
  INTO v_minutes
  FROM public.sla_rules rule
  WHERE rule.is_active = true
    AND (
      (rule.contact_id IS NOT NULL AND rule.contact_id = p_contact_id)
      OR (rule.contact_id IS NULL AND rule.company IS NOT NULL AND rule.company = v_company)
      OR (rule.contact_id IS NULL AND rule.company IS NULL
          AND rule.job_title IS NOT NULL AND rule.job_title = v_job_title)
      OR (rule.contact_id IS NULL AND rule.company IS NULL AND rule.job_title IS NULL
          AND rule.contact_type IS NOT NULL AND rule.contact_type = v_contact_type)
      OR (rule.contact_id IS NULL AND rule.queue_id IS NOT NULL AND rule.queue_id = v_queue_id)
      OR (rule.contact_id IS NULL AND rule.agent_id IS NOT NULL AND rule.agent_id = v_assigned_to)
    )
  ORDER BY
    CASE
      WHEN rule.contact_id IS NOT NULL THEN 1
      WHEN rule.company IS NOT NULL THEN 2
      WHEN rule.job_title IS NOT NULL THEN 3
      WHEN rule.contact_type IS NOT NULL THEN 4
      WHEN rule.queue_id IS NOT NULL THEN 5
      ELSE 6
    END,
    rule.priority DESC,
    rule.created_at,
    rule.id
  LIMIT 1;

  IF v_minutes IS NOT NULL THEN
    RETURN v_minutes;
  END IF;

  SELECT sc.resolution_minutes
  INTO v_minutes
  FROM public.sla_configurations sc
  WHERE sc.is_active = true AND sc.is_default = true
  LIMIT 1;

  RETURN coalesce(v_minutes, 60);
END;
$function$
