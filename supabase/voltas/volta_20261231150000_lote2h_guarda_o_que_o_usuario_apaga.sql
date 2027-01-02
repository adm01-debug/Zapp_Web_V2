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
-- O comentario volta ao texto EXATO da producao (lido de obj_description em 31/12).
COMMENT ON TABLE public.notifications IS $t$
Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.

[CATALOGUE SEMÂNTICO DO PROJETO]
Objeto: public.notifications (tabela). RLS habilitada: t; RLS forçada: f.
Colunas (ordem, tipo e nulabilidade):
1 id uuid NOT NULL [DEFAULT/EXPRESSION DEFINED]
2 user_id uuid NOT NULL
3 title text NOT NULL
4 message text NOT NULL
5 type text NOT NULL [DEFAULT/EXPRESSION DEFINED]
6 is_read boolean NULLABLE [DEFAULT/EXPRESSION DEFINED]
7 metadata jsonb NULLABLE [DEFAULT/EXPRESSION DEFINED]
8 created_at timestamp with time zone NOT NULL [DEFAULT/EXPRESSION DEFINED]
9 read_at timestamp with time zone NULLABLE
10 dedupe_key text NULLABLE — IA-047: chave idempotente do aviso (ux_notifications_user_dedupe_key: user_id+dedupe_key único, parcial).
Constraints:
notifications_user_id_fkey: FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
notifications_pkey: PRIMARY KEY (id)
Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo):
"Users can delete own notifications" [command=DELETE; roles=authenticated; PERMISSIVE]
"Users can insert own goal notifications" [command=INSERT; roles=authenticated; PERMISSIVE]
"Users can mark own notifications as read" [command=UPDATE; roles=authenticated; PERMISSIVE]
"Users can view own notifications" [command=SELECT; roles=authenticated; PERMISSIVE]
$t$;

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
COMMENT ON TABLE public.whatsapp_connections IS $t$
Instancias da Evolution GO conectadas (instance_id unico), status da sessao e configuracao de webhook.

[CATALOGUE SEMÂNTICO DO PROJETO]
Objeto: public.whatsapp_connections (tabela). RLS habilitada: t; RLS forçada: f.
Colunas (ordem, tipo e nulabilidade):
1 id uuid NOT NULL [DEFAULT/EXPRESSION DEFINED]
2 name text NOT NULL
3 phone_number text NOT NULL
4 instance_id text NULLABLE
5 status text NULLABLE [DEFAULT/EXPRESSION DEFINED]
6 qr_code text NULLABLE
7 is_default boolean NULLABLE [DEFAULT/EXPRESSION DEFINED]
8 created_by uuid NULLABLE
9 created_at timestamp with time zone NOT NULL [DEFAULT/EXPRESSION DEFINED]
10 updated_at timestamp with time zone NOT NULL [DEFAULT/EXPRESSION DEFINED]
11 farewell_message text NULLABLE
12 farewell_enabled boolean NULLABLE [DEFAULT/EXPRESSION DEFINED]
13 battery_level integer NULLABLE
14 is_plugged boolean NULLABLE
15 retry_count integer NULLABLE [DEFAULT/EXPRESSION DEFINED]
16 max_retries integer NULLABLE [DEFAULT/EXPRESSION DEFINED]
17 last_health_check timestamp with time zone NULLABLE
18 health_status text NULLABLE [DEFAULT/EXPRESSION DEFINED]
19 health_response_ms integer NULLABLE
20 instance_token_secret_id uuid NULLABLE
21 capabilities jsonb NOT NULL [DEFAULT/EXPRESSION DEFINED] — F60: o que esta instancia entrega — {"ptt": true, "document": true, "video": false, "max_chars": 4096, "hourly_limit": 200}. Vazio = nao declarado (trata como desconhecido, nao como "tudo pode").
22 auto_reconnect_enabled boolean NOT NULL [DEFAULT/EXPRESSION DEFINED] — Se true, a conexao pode ser reconectada automaticamente apos cair.
23 reconnect_interval_seconds integer NOT NULL [DEFAULT/EXPRESSION DEFINED] — Intervalo minimo entre tentativas de reconexao, em segundos (60..3600).
24 reconnect_max_attempts integer NOT NULL [DEFAULT/EXPRESSION DEFINED] — Numero maximo de tentativas de reconexao por queda antes de desistir (1..20).
25 health_reason text NULLABLE — Motivo curto do estado de saude (texto, ate 200 caracteres). Nulo quando nao ha motivo a informar.
Constraints:
whatsapp_connections_health_reason_check: CHECK (health_reason IS NULL OR char_length(btrim(health_reason)) >= 1 AND char_length(btrim(health_reason)) <= 200)
whatsapp_connections_reconnect_interval_seconds_check: CHECK (reconnect_interval_seconds >= 60 AND reconnect_interval_seconds <= 3600)
whatsapp_connections_reconnect_max_attempts_check: CHECK (reconnect_max_attempts >= 1 AND reconnect_max_attempts <= 20)
whatsapp_connections_status_check: CHECK (status = ANY (ARRAY['connected'::text, 'disconnected'::text, 'connecting'::text, 'qr_pending'::text]))
whatsapp_connections_created_by_fkey: FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL
whatsapp_connections_instance_token_secret_id_fkey: FOREIGN KEY (instance_token_secret_id) REFERENCES vault.secrets(id) ON DELETE SET NULL
whatsapp_connections_pkey: PRIMARY KEY (id)
whatsapp_connections_instance_id_key: UNIQUE (instance_id)
Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo):
"Admin supervisor view connections" [command=SELECT; roles=authenticated; PERMISSIVE]
"Admins can delete connections" [command=DELETE; roles=authenticated; PERMISSIVE]
"Admins can insert connections" [command=INSERT; roles=authenticated; PERMISSIVE]
"Admins can update connections" [command=UPDATE; roles=authenticated; PERMISSIVE]
$t$;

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
    author_id = public.get_profile_id_for_user((SELECT auth.uid()))
    AND public.is_contact_visible_to_user(contact_id, (SELECT auth.uid()))
  );

-- 0) gatilhos append-only saem antes da funcao (o gatilho depende dela)
DROP TRIGGER IF EXISTS email_threads_append_only     ON public.email_threads;
DROP TRIGGER IF EXISTS email_messages_append_only    ON public.email_messages;
DROP TRIGGER IF EXISTS email_attachments_append_only ON public.email_attachments;

-- 1) Gmail: DELETE e purga voltam
-- A 2h derrubou a regra de DELETE de email_threads; volta com o texto medido em
-- producao (pg_policies, 31/12): so o dono da conta Gmail apaga a conversa dele.
DROP POLICY IF EXISTS "Users can delete threads of own accounts" ON public.email_threads;
CREATE POLICY "Users can delete threads of own accounts"
  ON public.email_threads FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.gmail_accounts ga
      WHERE ga.id = email_threads.gmail_account_id
        AND ga.user_id = (SELECT auth.uid())
    )
  );

-- Comentario da tabela volta ao texto medido em producao (obj_description), nao NULL.
-- Medido em producao (information_schema.role_table_grants): authenticated tem
-- DELETE em email_threads, email_messages, email_attachments, notifications e
-- whatsapp_connections; anon NAO tem DELETE em nenhuma delas.
GRANT DELETE ON TABLE public.email_threads          TO authenticated;
GRANT DELETE ON TABLE public.email_messages         TO authenticated;
GRANT DELETE ON TABLE public.email_attachments      TO authenticated;
GRANT DELETE ON TABLE public.notifications          TO authenticated;
GRANT DELETE ON TABLE public.whatsapp_connections   TO authenticated;
COMMENT ON TABLE public.gmail_accounts IS $t$
Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.

[CATALOGUE SEMÂNTICO DO PROJETO]
Objeto: public.gmail_accounts (tabela). RLS habilitada: t; RLS forçada: f.
Colunas (ordem, tipo e nulabilidade):
1 id uuid NOT NULL [DEFAULT/EXPRESSION DEFINED]
2 user_id uuid NOT NULL
3 email_address text NOT NULL
4 is_active boolean NOT NULL [DEFAULT/EXPRESSION DEFINED]
5 sync_status text NOT NULL [DEFAULT/EXPRESSION DEFINED]
6 last_sync_at timestamp with time zone NULLABLE
7 last_error text NULLABLE
10 token_expires_at timestamp with time zone NULLABLE
11 created_at timestamp with time zone NOT NULL [DEFAULT/EXPRESSION DEFINED]
12 updated_at timestamp with time zone NOT NULL [DEFAULT/EXPRESSION DEFINED]
13 access_token_encrypted bytea NULLABLE
14 refresh_token_encrypted bytea NULLABLE
15 history_id text NULLABLE
16 watch_expiration timestamp with time zone NULLABLE
17 error_count integer NOT NULL [DEFAULT/EXPRESSION DEFINED] — Falhas seguidas de sincronizacao (espera crescente no gmail-cron-sync)
18 next_attempt_at timestamp with time zone NULLABLE — Quando a conta pode ser tentada de novo pelo cron (NULL = ja pode)
Constraints:
gmail_accounts_user_id_fkey: FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT
gmail_accounts_pkey: PRIMARY KEY (id)
gmail_accounts_email_address_key: UNIQUE (email_address)
Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo):
"Block authenticated gmail deletes" [command=DELETE; roles=authenticated; RESTRICTIVE]
"Block authenticated gmail inserts" [command=INSERT; roles=authenticated; RESTRICTIVE]
"Block authenticated gmail updates" [command=UPDATE; roles=authenticated; RESTRICTIVE]
"Users can view their own gmail accounts" [command=SELECT; roles=authenticated; PERMISSIVE]
$t$;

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