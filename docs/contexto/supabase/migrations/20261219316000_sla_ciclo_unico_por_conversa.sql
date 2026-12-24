CREATE OR REPLACE FUNCTION public.register_first_response_internal(p_contact_id uuid, p_responded_at timestamp with time zone, p_before_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_first_message_at timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_contact_id::text, 42));

  SELECT min(m.created_at)
  INTO v_first_message_at
  FROM public.messages m
  WHERE m.contact_id = p_contact_id
    AND m.sender = 'contact'
    AND m.created_at <= p_responded_at
    AND m.created_at > coalesce(
      (SELECT max(r.created_at)
       FROM public.messages r
       WHERE r.contact_id = p_contact_id
         AND r.sender = 'agent'
         AND r.status IN ('sent','delivered','read')
         AND r.created_at < coalesce(p_before_created_at, p_responded_at)),
      timestamptz '-infinity'
    );

  IF v_first_message_at IS NULL THEN
    RETURN;
  END IF;

  -- (1) Ciclo em aberto ainda sem resposta: a primeira resposta e dele.
  --     O relogio corre desde o first_message_at DO CICLO, nao desde o
  --     v_first_message_at recem-calculado.
  UPDATE public.conversation_sla cs
     SET first_response_at = p_responded_at,
         first_response_breached = p_responded_at > cs.first_message_at
           + make_interval(mins => public.resolve_applicable_first_response_minutes(p_contact_id)),
         updated_at = now()
   WHERE cs.id = (
     SELECT c2.id
       FROM public.conversation_sla c2
      WHERE c2.contact_id = p_contact_id
        AND c2.resolved_at IS NULL
      ORDER BY c2.created_at DESC, c2.id DESC
      LIMIT 1
   )
     AND cs.first_response_at IS NULL;

  IF NOT FOUND THEN
    -- (2) Ciclo em aberto ja respondido -> nada a fazer.
    -- (3) Nenhum ciclo em aberto -> abre um.
    IF NOT EXISTS (
      SELECT 1
        FROM public.conversation_sla c3
       WHERE c3.contact_id = p_contact_id
         AND c3.resolved_at IS NULL
    ) THEN
      INSERT INTO public.conversation_sla (contact_id, first_message_at, first_response_at, first_response_breached)
      VALUES (
        p_contact_id,
        v_first_message_at,
        p_responded_at,
        p_responded_at > v_first_message_at
          + make_interval(mins => public.resolve_applicable_first_response_minutes(p_contact_id))
      );
    END IF;
  END IF;
END;
$function$

COMMENT ON FUNCTION public.register_first_response_internal(uuid, timestamptz, timestamptz) IS
  'Grava a primeira resposta no ciclo de SLA em aberto do contato; so cria ciclo novo quando nao ha nenhum aberto. Antes de 20261219316000 o ON CONFLICT nunca casava e cada resposta inseria um ciclo.'

REVOKE ALL ON FUNCTION public.register_first_response_internal(uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated

REVOKE ALL ON FUNCTION public.resolve_applicable_first_response_minutes(uuid) FROM PUBLIC, anon, authenticated
