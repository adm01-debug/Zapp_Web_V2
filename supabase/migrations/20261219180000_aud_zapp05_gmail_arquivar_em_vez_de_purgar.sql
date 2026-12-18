-- 20261219180000_aud_zapp05_gmail_arquivar_em_vez_de_purgar.sql
-- Auditoria SAIDA DE INFORMACAO, achado ZAPP-05 (MEDIA).
--
-- Causa: `purge_gmail_account_data` apagava, numa chamada so, TODO o corpo de
-- e-mail de uma conta Gmail ja desconectada -- anexos, mensagens, threads e
-- rascunhos (20261016033451:44-113). Registrava a contagem em audit_logs, mas
-- o conteudo sumia sem volta. Achado ZAPP-06 e o mesmo tema: a policy
-- "Users can delete threads of own accounts" (20260403105341:89-95) deixava o
-- dono da conta apagar threads direto pela API, e as mensagens iam junto por
-- CASCADE (email_messages.thread_id -> email_threads).
--
-- Correcao (o conteudo nao some; a conta desativada vira ARQUIVADA):
--   1) colunas archived_at / archived_by / archived_reason em email_threads,
--      email_messages e email_attachments;
--   2) remove a RPC de purga (e o wrapper interno que ela usava);
--   3) remove toda policy de DELETE dessas 3 tabelas e revoga DELETE de
--      authenticated (o mesmo padrao do ZAPP-12: trilha so-insercao);
--   4) trigger bloqueia DELETE nessas 3 tabelas em qualquer caminho.
--
-- Nada de conteudo mudou de lugar: as linhas continuam onde estavam, com uma
-- marca de quando/quem arquivou. A tela perde o botao "Apagar dados de e-mail".
--
-- Fora do escopo (fica para o dono decidir): as FKs gmail_accounts ->
-- email_threads/email_messages/email_labels continuam CASCADE, entao apagar a
-- linha de gmail_accounts ainda leva o corpo junto. O caminho de tela para isso
-- e `disconnect` (is_active=false), que NAO apaga.

-- 1) Marcas de arquivamento ---------------------------------------------------
ALTER TABLE public.email_threads
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid,
  ADD COLUMN IF NOT EXISTS archived_reason text;

ALTER TABLE public.email_messages
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid,
  ADD COLUMN IF NOT EXISTS archived_reason text;

ALTER TABLE public.email_attachments
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid,
  ADD COLUMN IF NOT EXISTS archived_reason text;

COMMENT ON COLUMN public.email_threads.archived_at IS
  'ZAPP-05: quando o conteudo saiu da tela ativa. NULL = ativo. O corpo nunca e apagado.';
COMMENT ON COLUMN public.email_messages.archived_at IS
  'ZAPP-05: quando o conteudo saiu da tela ativa. NULL = ativo. O corpo nunca e apagado.';
COMMENT ON COLUMN public.email_attachments.archived_at IS
  'ZAPP-05: quando o anexo saiu da tela ativa. NULL = ativo. O anexo nunca e apagado.';

-- 2) A RPC de purga deixa de existir ------------------------------------------
DROP FUNCTION IF EXISTS public.purge_gmail_account_data(uuid, text);
-- Wrapper legado: so existia para o retorno jsonb da RPC acima.
DROP FUNCTION IF EXISTS public.purge_gmail_account_data_inner(uuid);

COMMENT ON TABLE public.gmail_accounts IS
  'ZAPP-05: conta desconectada (is_active=false) e ARQUIVADA -- o corpo de e-mail ja baixado permanece, com marcas archived_at.';

-- 3) DELETE deixa de existir nesses caminhos ---------------------------------
DROP POLICY IF EXISTS "Users can delete threads of own accounts" ON public.email_threads;
DROP POLICY IF EXISTS "Admins can delete threads" ON public.email_threads;
DROP POLICY IF EXISTS "Users can delete messages of own accounts" ON public.email_messages;
DROP POLICY IF EXISTS "Admins can delete messages" ON public.email_messages;
DROP POLICY IF EXISTS "Users can delete attachments of own messages" ON public.email_attachments;
DROP POLICY IF EXISTS "Admins can delete attachments" ON public.email_attachments;

DO $$
DECLARE
  v_pol text;
BEGIN
  FOR v_pol IN
    SELECT format('DROP POLICY IF EXISTS %I ON public.%I', p.polname, c.relname)
      FROM pg_policy p
      JOIN pg_class c ON c.oid = p.polrelid
     WHERE c.relnamespace = 'public'::regnamespace
       AND c.relname IN ('email_threads', 'email_messages', 'email_attachments')
       AND p.polcmd = 'd'
  LOOP
    EXECUTE v_pol;
  END LOOP;
END $$;

REVOKE DELETE ON TABLE public.email_threads      FROM authenticated, anon;
REVOKE DELETE ON TABLE public.email_messages     FROM authenticated, anon;
REVOKE DELETE ON TABLE public.email_attachments  FROM authenticated, anon;

-- 4) Nem por caminho privilegiado --------------------------------------------
CREATE OR REPLACE FUNCTION public.email_content_append_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  RAISE EXCEPTION
    'email %: conteudo de e-mail e so-insercao (ZAPP-05) -- use archived_at em vez de DELETE',
    TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

COMMENT ON FUNCTION public.email_content_append_only() IS
  'ZAPP-05: barra DELETE em email_threads/email_messages/email_attachments. O conteudo so pode ser arquivado.';

DROP TRIGGER IF EXISTS email_threads_append_only ON public.email_threads;
CREATE TRIGGER email_threads_append_only
  BEFORE DELETE ON public.email_threads
  FOR EACH ROW EXECUTE FUNCTION public.email_content_append_only();

DROP TRIGGER IF EXISTS email_messages_append_only ON public.email_messages;
CREATE TRIGGER email_messages_append_only
  BEFORE DELETE ON public.email_messages
  FOR EACH ROW EXECUTE FUNCTION public.email_content_append_only();

DROP TRIGGER IF EXISTS email_attachments_append_only ON public.email_attachments;
CREATE TRIGGER email_attachments_append_only
  BEFORE DELETE ON public.email_attachments
  FOR EACH ROW EXECUTE FUNCTION public.email_content_append_only();
