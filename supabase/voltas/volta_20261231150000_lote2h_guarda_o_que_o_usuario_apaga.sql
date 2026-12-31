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

-- 5) notificacao: DELETE e o comentario da tabela voltam como estao na producao
DROP POLICY IF EXISTS "Users can delete their own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can delete own notifications" ON public.notifications;
CREATE POLICY "Users can delete own notifications" ON public.notifications
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));
-- O comentario de producao e do catalogo semantico do projeto (CATALOGUE): o
-- desfazer devolve o texto lido da producao, nao NULL.
COMMENT ON TABLE public.notifications IS
  'Descricao funcional nao estava registrada no catalogo; o conteudo abaixo documenta a estrutura observavel, sem inferir regras de negocio nao declaradas.'
  || chr(10) || chr(10) ||
  '[CATALOGUE SEMANTICO DO PROJETO] Objeto: public.notifications (tabela). RLS habilitada: t; RLS forcada: f.';

-- 4) aviso de fila: table, indice, trigger, policies ACRESCENTADOS pelo lote 2h
-- saem de novo. A tabela JA EXISTIA na producao (nasceu fora das migrations e foi
-- declarada em 20261219246000): por isso nao se apaga a tabela, so o que o 2h
-- acrescentou. Sem DROP TABLE / DROP INDEX de index ou tabela de producao.
DROP POLICY IF EXISTS queue_alert_dismissals_own_insert ON public.queue_alert_dismissals;
DROP POLICY IF EXISTS queue_alert_dismissals_own_read ON public.queue_alert_dismissals;
DROP TRIGGER IF EXISTS queue_alert_dismissals_normaliza_profile ON public.queue_alert_dismissals;
DROP FUNCTION IF EXISTS public.queue_alert_dismissals_normaliza_profile();
ALTER TABLE public.queue_alert_dismissals ALTER COLUMN profile_id SET DEFAULT auth.uid();
CREATE POLICY queue_alert_dismissals_own_read ON public.queue_alert_dismissals
  FOR SELECT TO authenticated
  USING (profile_id = (SELECT auth.uid()));
CREATE POLICY queue_alert_dismissals_own_insert ON public.queue_alert_dismissals
  FOR INSERT TO authenticated
  WITH CHECK (
    profile_id = (SELECT auth.uid())
    AND (
      public.is_admin_or_supervisor((SELECT auth.uid()))
      OR EXISTS (
        SELECT 1 FROM public.queue_members m
        WHERE m.queue_id = queue_alert_dismissals.queue_id
          AND m.profile_id = (SELECT auth.uid())
          AND m.is_active
      )
    )
  );
-- Privilégios exatamente como medidos na producao (aclexplode relacl).
REVOKE ALL ON TABLE public.queue_alert_dismissals FROM authenticated, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.queue_alert_dismissals TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.queue_alert_dismissals TO service_role;
DO $zapp_leitura$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zapp_agente_leitura') THEN
    EXECUTE 'GRANT SELECT ON TABLE public.queue_alert_dismissals TO zapp_agente_leitura';
  END IF;
END
$zapp_leitura$;

-- 3) conexao de WhatsApp: volta a UNICA policy de DELETE da producao.
-- Estado medido: "Admins can delete connections" (is_admin). NAO existe
-- "Supervisors can delete connections" no ar: nao se recria.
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
DROP POLICY IF EXISTS "Supervisors can delete connections" ON public.whatsapp_connections;
DROP POLICY IF EXISTS "Admins can delete connections" ON public.whatsapp_connections;
CREATE POLICY "Admins can delete connections"
  ON public.whatsapp_connections FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));
-- Comentario de tabela: volta o texto de producao (nao NULL).
COMMENT ON TABLE public.whatsapp_connections IS
  'Instancias da Evolution GO conectadas (instance_id unico), status da sessao e configuracao de webhook.'
  || chr(10) || chr(10) ||
  '[CATALOGUE SEMANTICO DO PROJETO] Objeto: public.whatsapp_connections (tabela). RLS habilitada: t; RLS forcada: f.';
-- Privilegios: DELETE so para authenticated (nunca anon).
REVOKE DELETE ON TABLE public.whatsapp_connections FROM anon;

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
-- Comentario da tabela volta ao texto medido em producao (obj_description), nao NULL.
COMMENT ON TABLE public.gmail_accounts IS
  'Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.';
GRANT DELETE ON TABLE public.email_threads     TO authenticated;
GRANT DELETE ON TABLE public.email_messages    TO authenticated;
GRANT DELETE ON TABLE public.email_attachments TO authenticated;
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

-- A RPC de purga e o wrapper legado voltam com a definicao lida da PRODUCAO
-- (pg_get_functiondef em 31/12). ACL de producao = postgres, authenticated.
CREATE OR REPLACE FUNCTION public.purge_gmail_account_data(p_account_id uuid, p_confirm text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_account public.gmail_accounts; v_mask text;
  v_att bigint:=0; v_msg bigint:=0; v_thr bigint:=0; v_draft bigint:=0; v_details jsonb;
BEGIN
  IF public.is_admin(auth.uid()) IS NOT TRUE THEN RAISE EXCEPTION 'admin_required' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_account FROM public.gmail_accounts WHERE id=p_account_id FOR UPDATE;
  IF NOT FOUND OR v_account.is_active IS TRUE OR p_confirm IS DISTINCT FROM v_account.email_address THEN RAISE EXCEPTION 'purge_not_allowed' USING ERRCODE='22023'; END IF;
  DELETE FROM public.email_attachments a WHERE a.email_message_id IN (SELECT m.id FROM public.email_messages m WHERE m.gmail_account_id=p_account_id);
  GET DIAGNOSTICS v_att=ROW_COUNT;
  DELETE FROM public.email_messages WHERE gmail_account_id=p_account_id;
  GET DIAGNOSTICS v_msg=ROW_COUNT;
  DELETE FROM public.email_threads WHERE gmail_account_id=p_account_id;
  GET DIAGNOSTICS v_thr=ROW_COUNT;
  IF to_regclass('public.email_drafts') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.email_drafts WHERE gmail_account_id=$1' USING p_account_id;
    GET DIAGNOSTICS v_draft=ROW_COUNT;
  END IF;
  v_mask:=left(split_part(v_account.email_address,'@',1),1)||'***@***';
  v_details:=jsonb_build_object('account_id',p_account_id,'email_masked',v_mask,'deleted',jsonb_build_object('email_attachments',v_att,'email_messages',v_msg,'email_threads',v_thr,'email_drafts',v_draft),'total_rows',v_att+v_msg+v_thr+v_draft);
  INSERT INTO public.audit_logs (user_id,action,entity_type,entity_id,details) VALUES (auth.uid(),'gmail_account_data_purged','gmail_account',p_account_id,v_details);
  RETURN v_details;
END;
$function$;

-- O wrapper legado (uuid) -> jsonb nao existe em producao; quem existisse no banco
-- de ensaio some, como no desfazer anterior.
DROP FUNCTION IF EXISTS public.purge_gmail_account_data_inner(uuid);

REVOKE ALL ON FUNCTION public.purge_gmail_account_data(uuid, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.purge_gmail_account_data(uuid, text) TO authenticated;

COMMIT;