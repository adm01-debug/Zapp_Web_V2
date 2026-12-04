CREATE OR REPLACE FUNCTION public.enforce_contacts_consent_status_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_autorizado boolean;
BEGIN
  IF NEW.consent_status IS NOT DISTINCT FROM OLD.consent_status THEN
    RETURN NEW;
  END IF;

  v_autorizado := COALESCE(auth.role(), '') IN ('service_role', '')
                  OR COALESCE(public.has_role(auth.uid(), 'admin'), false);

  IF NOT v_autorizado THEN
    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
    VALUES (
      auth.uid(),
      'contact_consent_status_change_denied',
      'contacts',
      OLD.id,
      jsonb_build_object('contact_id', OLD.id, 'from', OLD.consent_status, 'to', NEW.consent_status)
    );

    NEW.consent_status := OLD.consent_status;
    RETURN NEW;
  END IF;

  -- Mudança aceita: comprova a decisão (quem, quando, de/para, origem).
  INSERT INTO public.contact_consent_history (contact_id, from_status, to_status, source, changed_by)
  VALUES (
    NEW.id,
    OLD.consent_status,
    NEW.consent_status,
    CASE
      WHEN COALESCE(auth.role(), '') = 'service_role' THEN 'agent'
      WHEN auth.uid() IS NULL THEN 'system'
      ELSE 'admin'
    END,
    auth.uid()
  );

  RETURN NEW;
END;
$function$
