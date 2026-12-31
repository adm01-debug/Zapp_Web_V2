-- =====================================================================
-- Desfazer de 20261231150000_lote2h_guarda_o_que_o_usuario_apaga.sql
-- Devolve as colunas, o DELETE e as policies ao estado anterior.
-- Observacao: useCRUD/useNotifications seguem arquivando no front (nao
-- regridem); este desfazer so reabre a porta do banco.
-- =====================================================================
-- GUARDA: todas as colunas que o desfazer remove sao criadas pelo 2H em branco
-- (ADD COLUMN sem default). Se alguma tiver valor, ha conteudo SO nelas (nota
-- apagada, e-mail arquivado, conexao removida) e o desfazer aborta inteiro em
-- vez de apagar o historico em silencio.
DO $volta2h$
DECLARE
  v_com_valor text[] := '{}';
  v_qtd bigint;
BEGIN
  IF to_regclass('public.contact_notes') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='contact_notes' AND column_name='deleted_at') THEN
    EXECUTE 'SELECT count(*) FROM public.contact_notes WHERE deleted_at IS NOT NULL' INTO v_qtd;
    IF v_qtd > 0 THEN v_com_valor := v_com_valor || format('contact_notes.deleted_at=%s', v_qtd); END IF;
  END IF;

  IF to_regclass('public.email_threads') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='email_threads' AND column_name='archived_at') THEN
    EXECUTE 'SELECT count(*) FROM public.email_threads WHERE archived_at IS NOT NULL' INTO v_qtd;
    IF v_qtd > 0 THEN v_com_valor := v_com_valor || format('email_threads.archived_at=%s', v_qtd); END IF;
  END IF;

  IF to_regclass('public.email_messages') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='email_messages' AND column_name='archived_at') THEN
    EXECUTE 'SELECT count(*) FROM public.email_messages WHERE archived_at IS NOT NULL' INTO v_qtd;
    IF v_qtd > 0 THEN v_com_valor := v_com_valor || format('email_messages.archived_at=%s', v_qtd); END IF;
  END IF;

  IF to_regclass('public.email_attachments') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='email_attachments' AND column_name='archived_at') THEN
    EXECUTE 'SELECT count(*) FROM public.email_attachments WHERE archived_at IS NOT NULL' INTO v_qtd;
    IF v_qtd > 0 THEN v_com_valor := v_com_valor || format('email_attachments.archived_at=%s', v_qtd); END IF;
  END IF;

  IF to_regclass('public.whatsapp_connections') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='whatsapp_connections' AND column_name='removed_at') THEN
    EXECUTE 'SELECT count(*) FROM public.whatsapp_connections WHERE removed_at IS NOT NULL' INTO v_qtd;
    IF v_qtd > 0 THEN v_com_valor := v_com_valor || format('whatsapp_connections.removed_at=%s', v_qtd); END IF;
  END IF;

  IF array_length(v_com_valor, 1) > 0 THEN
    RAISE EXCEPTION 'volta 2h abortada: colunas do lote 2h com dado real (%). Migre ou descarte o conteudo antes de desfazer.',
      array_to_string(v_com_valor, ', ');
  END IF;
END
$volta2h$;

BEGIN;
SET LOCAL lock_timeout = '5s';

-- 5) notificacao: DELETE volta para o dono
COMMENT ON TABLE public.notifications IS NULL;
GRANT DELETE ON TABLE public.notifications TO authenticated, anon;
DROP POLICY IF EXISTS "Users can delete their own notifications" ON public.notifications;
CREATE POLICY "Users can delete own notifications" ON public.notifications
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- 4) aviso de fila
DROP POLICY IF EXISTS queue_alert_dismissals_own_insert ON public.queue_alert_dismissals;
DROP POLICY IF EXISTS queue_alert_dismissals_own_read ON public.queue_alert_dismissals;
DROP TRIGGER IF EXISTS queue_alert_dismissals_normaliza_profile ON public.queue_alert_dismissals;
DROP FUNCTION IF EXISTS public.queue_alert_dismissals_normaliza_profile();
DROP INDEX IF EXISTS public.queue_alert_dismissals_latest_idx;
DROP TABLE IF EXISTS public.queue_alert_dismissals;

-- 3) conexao de WhatsApp: DELETE volta para admin e supervisor
COMMENT ON COLUMN public.whatsapp_connections.removed_reason IS NULL;
COMMENT ON COLUMN public.whatsapp_connections.removed_by IS NULL;
COMMENT ON COLUMN public.whatsapp_connections.removed_at IS NULL;
DROP TRIGGER IF EXISTS whatsapp_connections_marca_remocao ON public.whatsapp_connections;
DROP FUNCTION IF EXISTS public.whatsapp_connections_marca_remocao();
DROP INDEX IF EXISTS public.whatsapp_connections_ativas_idx;
ALTER TABLE public.whatsapp_connections
  DROP COLUMN IF EXISTS removed_reason,
  DROP COLUMN IF EXISTS removed_by,
  DROP COLUMN IF EXISTS removed_at;
GRANT DELETE ON public.whatsapp_connections TO authenticated;
DROP POLICY IF EXISTS "Admins can delete connections" ON public.whatsapp_connections;
CREATE POLICY "Admins can delete connections"
  ON public.whatsapp_connections FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "Supervisors can delete connections" ON public.whatsapp_connections;
CREATE POLICY "Supervisors can delete connections"
  ON public.whatsapp_connections FOR DELETE TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

-- 2) notas de contato: DELETE volta
GRANT DELETE ON public.contact_notes TO authenticated;
DROP TRIGGER IF EXISTS contact_notes_marca_arquivamento ON public.contact_notes;
DROP FUNCTION IF EXISTS public.contact_notes_marca_arquivamento();
DROP INDEX IF EXISTS public.contact_notes_ativas_idx;
ALTER TABLE public.contact_notes
  DROP COLUMN IF EXISTS deleted_by,
  DROP COLUMN IF EXISTS deleted_at;
DROP POLICY IF EXISTS "contact_notes_delete_policy" ON public.contact_notes;
CREATE POLICY "contact_notes_delete_policy"
  ON public.contact_notes
  FOR DELETE
  TO authenticated
  USING (
    author_id = public.get_profile_id_for_user(auth.uid())
    AND public.is_contact_visible_to_user(contact_id, auth.uid())
  );

-- 1) Gmail: DELETE e purga voltam
COMMENT ON TABLE public.gmail_accounts IS NULL;
GRANT DELETE ON TABLE public.email_threads     TO authenticated, anon;
GRANT DELETE ON TABLE public.email_messages    TO authenticated, anon;
GRANT DELETE ON TABLE public.email_attachments TO authenticated, anon;
DROP TRIGGER IF EXISTS email_attachments_append_only ON public.email_attachments;
DROP TRIGGER IF EXISTS email_messages_append_only ON public.email_messages;
DROP TRIGGER IF EXISTS email_threads_append_only ON public.email_threads;
DROP FUNCTION IF EXISTS public.email_content_append_only();
COMMENT ON COLUMN public.email_attachments.archived_at IS NULL;
COMMENT ON COLUMN public.email_messages.archived_at IS NULL;
COMMENT ON COLUMN public.email_threads.archived_at IS NULL;
ALTER TABLE public.email_attachments
  DROP COLUMN IF EXISTS archived_reason,
  DROP COLUMN IF EXISTS archived_by,
  DROP COLUMN IF EXISTS archived_at;
ALTER TABLE public.email_messages
  DROP COLUMN IF EXISTS archived_reason,
  DROP COLUMN IF EXISTS archived_by,
  DROP COLUMN IF EXISTS archived_at;
ALTER TABLE public.email_threads
  DROP COLUMN IF EXISTS archived_reason,
  DROP COLUMN IF EXISTS archived_by,
  DROP COLUMN IF EXISTS archived_at;

COMMIT;