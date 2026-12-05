-- CS1/CS2 — Consentimento LGPD por contato: histórico versionado.
--
-- `contacts.consent_status` já guarda o estado ATUAL (granted/unknown/revoked) e a guarda
-- `enforce_contacts_consent_status_guard` (20261016010744) restringe a escrita a admin /
-- service_role / rotina interna. O que faltava para a tela e para a LGPD (art. 8º §3 e
-- art. 37: comprovar quando o consentimento foi dado e retirado) é o REGISTRO da mudança.
--
-- Esta migration: (1) remove a coluna duplicada que o `ADD COLUMN IF NOT EXISTS` antigo criou
-- (mesmo nome, sem default), (2) cria `contact_consent_history`, (3) grava uma linha no mesmo
-- gatilho que já barra a troca, antes do check de papel — só quando a mudança é aceita.

-- (1) Coluna duplicada.
DO $dedup$
DECLARE
  duplicadas int;
BEGIN
  SELECT count(*) INTO duplicadas
    FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'contacts'
     AND column_name = 'consent_status';

  IF duplicadas > 1 THEN
    ALTER TABLE public.contacts DROP COLUMN consent_status;
    ALTER TABLE public.contacts RENAME COLUMN consent_status TO consent_status;
  END IF;
END;
$dedup$;

-- (2) Histórico.
CREATE TABLE IF NOT EXISTS public.contact_consent_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  from_status text CHECK (from_status IS NULL OR from_status IN ('granted', 'unknown', 'revoked')),
  to_status text NOT NULL CHECK (to_status IN ('granted', 'unknown', 'revoked')),
  /** Como a decisão entrou: `admin` (tela), `agent` (rotina interna via service_role), `system` (migração/backfill). */
  source text NOT NULL DEFAULT 'system' CHECK (source IN ('admin', 'agent', 'system')),
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  note text,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contact_consent_history_contact
  ON public.contact_consent_history (contact_id, changed_at DESC);

COMMENT ON TABLE public.contact_consent_history IS
  'CS1: trilha de consentimento LGPD por contato. Uma linha por mudança aceita de contacts.consent_status (quem, quando, de/para, origem).';

ALTER TABLE public.contact_consent_history ENABLE ROW LEVEL SECURITY;

-- Leitura: admin/supervisor veem tudo; o atendente vê o histórico dos contatos que já atende.
DROP POLICY IF EXISTS contact_consent_history_select ON public.contact_consent_history;
CREATE POLICY contact_consent_history_select
  ON public.contact_consent_history
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin_or_supervisor(auth.uid())
    OR contact_id IN (
      SELECT c.id FROM public.contacts c
       WHERE c.assigned_to IN (SELECT public.get_visible_agent_ids(auth.uid()))
    )
  );

-- Escrita só pelas rotinas do servidor (o gatilho é SECURITY DEFINER); o navegador não insere.
REVOKE INSERT, UPDATE, DELETE ON public.contact_consent_history FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.contact_consent_history FROM anon;
GRANT SELECT ON public.contact_consent_history TO authenticated;
GRANT ALL ON public.contact_consent_history TO service_role;

-- (3) O gatilho de guarda grava a trilha quando a mudança é aceita.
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
$function$;

COMMENT ON FUNCTION public.enforce_contacts_consent_status_guard() IS
  'Guarda LGPD de public.contacts.consent_status: barra a troca fora de admin/service_role/rotina interna (registrando a tentativa em audit_logs) e, quando aceita, grava a decisão em public.contact_consent_history.';

COMMENT ON TABLE public.contact_consent_history IS
  'CS1: consentimento LGPD por contato — uma linha por mudança aceita, com autor, data, de/para e origem.';
