-- =====================================================================
-- Lote 2H do resgate do PR 4718: guardar o que o usuario apaga.
-- Gmail, notas de contato, conexao de WhatsApp, avisos de fila e contatos
-- deixam de perder dado: arquivam, marcam remocao ou viram trilha.
-- Desfazer: supabase/voltas/volta-20261231150000_lote2h_guarda_o_que_o_usuario_apaga.sql
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '180s';

-- 1) Gmail: arquivar em vez de purgar (ZAPP-05) --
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

-- 0) A RPC de purga continua existindo, agora recusando -----------------------
-- Ela sai do caminho junto com o DELETE, mas nao pode sumir do banco: a tela
-- publicada ainda chama `purge_gmail_account_data` e `purge_contacts` enquanto o
-- front novo nao esta no ar. Sem a funcao, o PostgREST devolve 404 "could not
-- find the function" e o cartao da conta quebra em vez de recusar com codigo
-- conhecido. Mesmo padrao da 2j: a funcao fica, a operacao e que nao acontece.
CREATE OR REPLACE FUNCTION public.purge_gmail_account_data(p_account_id uuid, p_confirm text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $purge_gmail$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  -- Barreira de verdade. A tela esconde o botao; isto aqui recusa mesmo se ela
  -- chamar direto.
  IF v_uid IS NULL OR NOT public.is_admin(v_uid) THEN
    RAISE EXCEPTION 'admin_required' USING ERRCODE = '42501';
  END IF;

  RAISE EXCEPTION
    'purge_disabled: o corpo de e-mail nao e mais apagado -- a conta desativada fica ARQUIVADA (archived_at). Use a desativacao de Gmail.'
    USING ERRCODE = '0A000';
END;
$purge_gmail$;

COMMENT ON FUNCTION public.purge_gmail_account_data(uuid, text) IS
  'ZAPP-05: a purga do corpo de e-mail esta DESLIGADA. Chamavel so por admin; recusa sempre com feature_not_supported (0A000). O conteudo fica arquivado via archived_at.';

REVOKE ALL ON FUNCTION public.purge_gmail_account_data(uuid, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.purge_gmail_account_data(uuid, text) TO authenticated;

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

-- 2) O wrapper interno deixa de existir ---------------------------------------
-- `purge_gmail_account_data_inner` so existia para o retorno jsonb da RPC de
-- purga. A RPC virou recusa (passo 0), entao o wrapper perde a razao de ser e
-- nenhum caller o chama.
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

-- 2) nota de contato arquiva em vez de excluir (ZAPP-18) --
-- Audit ZAPP-18 (AUDITORIA-SAIDA-DE-INFORMACAO.md §2.7): a nota de contato era
-- apagada de verdade pelo autor (`DELETE FROM contact_notes`). A nota é
-- histórico de atendimento e deve sobreviver à exclusão: passa a ser ARQUIVADA
-- (`deleted_at` + `deleted_by`), some das listas e o registro fica para
-- auditoria. O banco deixa de aceitar DELETE.

-- 1) Colunas de arquivamento.
ALTER TABLE public.contact_notes
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID;

COMMENT ON COLUMN public.contact_notes.deleted_at IS
  'Quando a nota foi arquivada (exclusao logica). NULL = nota ativa.';
COMMENT ON COLUMN public.contact_notes.deleted_by IS
  'Perfil que arquivou a nota.';

-- 2) Índice das notas ativas de um contato (a leitura sempre filtra deleted_at).
CREATE INDEX IF NOT EXISTS contact_notes_ativas_idx
  ON public.contact_notes (contact_id, created_at DESC)
  WHERE deleted_at IS NULL;

-- 3) Invariantes do arquivamento: quem arquiva é o usuário logado; data e autor
--    são coerentes entre si; o arquivamento é definitivo enquanto a linha existir.
CREATE OR REPLACE FUNCTION public.contact_notes_marca_arquivamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    IF auth.uid() IS NOT NULL THEN
      NEW.deleted_by := public.get_profile_id_for_user(auth.uid());
    END IF;
    IF NEW.deleted_by IS NULL THEN
      RAISE EXCEPTION 'contact note archival requires an author'
        USING ERRCODE = '23502';
    END IF;
  ELSIF NEW.deleted_at IS NULL AND OLD.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'contact note archival is final'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS contact_notes_marca_arquivamento ON public.contact_notes;
CREATE TRIGGER contact_notes_marca_arquivamento
  BEFORE UPDATE ON public.contact_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.contact_notes_marca_arquivamento();

-- 4) Sem DELETE: fora a policy de exclusão e fora o privilégio do role.
DROP POLICY IF EXISTS "contact_notes_delete_policy" ON public.contact_notes;

DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT polname FROM pg_policy
    WHERE polrelid = 'public.contact_notes'::regclass AND polcmd = 'd'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.contact_notes', p.polname);
  END LOOP;
END;
$$;

REVOKE DELETE ON public.contact_notes FROM authenticated, anon;

-- Rollback (manual, decisão do dono):
--   DROP TRIGGER IF EXISTS contact_notes_marca_arquivamento ON public.contact_notes;
--   DROP FUNCTION IF EXISTS public.contact_notes_marca_arquivamento();
--   DROP INDEX IF EXISTS public.contact_notes_ativas_idx;
--   ALTER TABLE public.contact_notes DROP COLUMN IF EXISTS deleted_by, DROP COLUMN IF EXISTS deleted_at;
--   GRANT DELETE ON public.contact_notes TO authenticated;

-- 3) conexao de WhatsApp desativa em vez de excluir (ZAPP-15) --
-- ZAPP-15 (auditoria de saida de informacao, secao 2.7)
-- Excluir conexao de WhatsApp apagava a linha de public.whatsapp_connections e,
-- por ON DELETE CASCADE, levava junto regras de carteira (client_wallet_rules),
-- grupos, horarios, mensagens de ausencia, reputacao do numero e logs de saude.
-- Ordem vigente: nada de historia some -- a conexao e desativada e arquivada.
--
-- Rollback (SQL executavel, na ordem):
--   DROP TRIGGER IF EXISTS whatsapp_connections_marca_remocao ON public.whatsapp_connections;
--   DROP FUNCTION IF EXISTS public.whatsapp_connections_marca_remocao();
--   DROP INDEX IF EXISTS public.whatsapp_connections_ativas_idx;
--   ALTER TABLE public.whatsapp_connections DROP COLUMN IF EXISTS removed_at;
--   ALTER TABLE public.whatsapp_connections DROP COLUMN IF EXISTS removed_by;
--   ALTER TABLE public.whatsapp_connections DROP COLUMN IF EXISTS removed_reason;
--   GRANT DELETE ON public.whatsapp_connections TO authenticated;
--   CREATE POLICY "Admins can delete connections" ON public.whatsapp_connections
--     FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

ALTER TABLE public.whatsapp_connections
  ADD COLUMN IF NOT EXISTS removed_at timestamptz DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS removed_by uuid DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS removed_reason text DEFAULT NULL;

COMMENT ON COLUMN public.whatsapp_connections.removed_at IS
  'ZAPP-15: quando a conexao foi desativada (arquivada). NULL = conexao viva. A linha nunca e apagada.';
COMMENT ON COLUMN public.whatsapp_connections.removed_by IS
  'ZAPP-15: quem desativou a conexao (auth.uid(), preenchido pelo trigger).';
COMMENT ON COLUMN public.whatsapp_connections.removed_reason IS
  'ZAPP-15: motivo livre do arquivamento, quando informado.';

-- Listagem normal le so as conexoes vivas.
CREATE INDEX IF NOT EXISTS whatsapp_connections_ativas_idx
  ON public.whatsapp_connections (created_at DESC)
  WHERE removed_at IS NULL;

-- Desativar = remover das listas e nunca mais usar para envio. O trigger garante
-- as invariantes mesmo se o cliente mandar so `removed_at`.
CREATE OR REPLACE FUNCTION public.whatsapp_connections_marca_remocao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.removed_at IS NOT NULL AND OLD.removed_at IS NULL THEN
    NEW.removed_by := COALESCE(NEW.removed_by, auth.uid());
    NEW.status := 'disconnected';
    NEW.qr_code := NULL;
    NEW.is_default := false;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS whatsapp_connections_marca_remocao ON public.whatsapp_connections;
CREATE TRIGGER whatsapp_connections_marca_remocao
  BEFORE UPDATE ON public.whatsapp_connections
  FOR EACH ROW EXECUTE FUNCTION public.whatsapp_connections_marca_remocao();

-- Sem DELETE: as policies criadas em 20260319134839 e endurecidas em
-- 20261126011000 continuam DROPADAS e o privilegio tambem sai (RLS nao e a
-- unica porta). As policies sao recriadas APENAS para dizer `false`: enquanto
-- uma policy puder permitir DELETE, um GRANT futuro (ou um reset que reaplique
-- 20260319134839) reabre a exclusao fisica. Com `USING (false)` e sem o
-- privilegio, nada apaga a linha — e o DELETE sem policy nenhuma nao fica como
-- "porta aberta" caso o RLS de outro ambiente esteja desligado.
DROP POLICY IF EXISTS "Admins can delete connections" ON public.whatsapp_connections;
DROP POLICY IF EXISTS "Supervisors can delete connections" ON public.whatsapp_connections;
REVOKE DELETE ON public.whatsapp_connections FROM authenticated;
REVOKE DELETE ON public.whatsapp_connections FROM anon;
CREATE POLICY "Admins can delete connections"
  ON public.whatsapp_connections FOR DELETE TO authenticated
  USING (false);
CREATE POLICY "Supervisors can delete connections"
  ON public.whatsapp_connections FOR DELETE TO authenticated
  USING (false);

-- 4) aviso de fila aponta para profiles --
-- FILA-PER: corrige o vinculo de `profile_id` em queue_alert_dismissals.
--
-- A tabela nasceu (migration 20261212070000) com `profile_id uuid default auth.uid() references
-- profiles(id)` e policies comparando `profile_id = auth.uid()`. Em `profiles` o id NAO e o id do
-- `auth.users` — o vinculo e `profiles.user_id`. Resultado: nenhuma dispensa entrava (FK violada)
-- e a tela continuava mostrando o alerta mesmo depois de dispensado.
--
-- Esta migration:
--  1) garante a tabela em ambiente novo (idempotente quando a 20261212070000 ja aplicou);
--  2) troca o default e as policies para `current_profile_id()`, o mesmo criterio das outras
--     tabelas que guardam `profile_id` (ex.: queue_members);
--  3) normaliza no servidor quem ainda manda `auth.uid()` no insert, para que a tela em uso nao
--     perca a dispensa enquanto o cliente nao é atualizado.

create table if not exists public.queue_alert_dismissals (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid not null references public.queues(id) on delete cascade,
  alert_type text not null check (alert_type in ('waiting_contacts', 'wait_time', 'messages_pending', 'assignment_rate')),
  kind text not null default 'dismiss' check (kind in ('dismiss', 'restore')),
  severity text not null default 'warning' check (severity in ('warning', 'critical')),
  metric_value numeric,
  threshold_value numeric,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.queue_alert_dismissals is
  'FILA-PER: historico de dispensa/reexibicao de alerta de fila por usuario. Append-only.';

-- O default errado (`auth.uid()`) nao existe em `profiles.id`.
alter table public.queue_alert_dismissals
  alter column profile_id set default public.current_profile_id();

create index if not exists queue_alert_dismissals_latest_idx
  on public.queue_alert_dismissals (queue_id, alert_type, profile_id, created_at desc);

-- Quem ainda envia `auth.uid()` (cliente anterior a esta correcao) tem o valor trocado pelo
-- profile real do usuario logado ANTES do WITH CHECK da policy. Valor de outro usuario nao e
-- tocado: a policy recusa, como deve.
create or replace function public.queue_alert_dismissals_normaliza_profile()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
  if new.profile_id is null or new.profile_id = auth.uid() then
    new.profile_id := public.current_profile_id();
  end if;
  return new;
end;
$function$;

drop trigger if exists queue_alert_dismissals_normaliza_profile on public.queue_alert_dismissals;
create trigger queue_alert_dismissals_normaliza_profile
  before insert on public.queue_alert_dismissals
  for each row execute function public.queue_alert_dismissals_normaliza_profile();

alter table public.queue_alert_dismissals enable row level security;

-- Leitura: so o proprio historico.
drop policy if exists queue_alert_dismissals_own_read on public.queue_alert_dismissals;
create policy queue_alert_dismissals_own_read on public.queue_alert_dismissals
  for select to authenticated
  using (profile_id = public.current_profile_id());

-- Escrita: em nome proprio e so em fila de que o usuario e membro ativo (admin/supervisor
-- dispensam em nome proprio sem pertencer a fila). Sem policy de UPDATE/DELETE: append-only.
drop policy if exists queue_alert_dismissals_own_insert on public.queue_alert_dismissals;
create policy queue_alert_dismissals_own_insert on public.queue_alert_dismissals
  for insert to authenticated
  with check (
    profile_id = public.current_profile_id()
    and (
      public.is_admin_or_supervisor(auth.uid())
      or exists (
        select 1
        from public.queue_members m
        where m.queue_id = queue_alert_dismissals.queue_id
          and m.profile_id = public.current_profile_id()
          and m.is_active
      )
    )
  );

grant select, insert on public.queue_alert_dismissals to authenticated;

-- 5) notificacao sem exclusao generica (ZAPP-20/22) --
-- 20261219190000_aud_zapp20_22_sem_exclusao_generica.sql
-- Auditoria SAIDA DE INFORMACAO, achados ZAPP-20 e ZAPP-22 (BAIXA).
--
-- ZAPP-20: o hook generico `useCRUD` expunha `bulkDelete` e `deleteMutation`
--   fazendo DELETE real em QUALQUER tabela recebida por configuracao. Hoje
--   ninguem o usa para apagar, mas ficava armado para a proxima tela.
--   Correcao no front (`src/hooks/system/useCRUD.ts`): o hook so ARQUIVA
--   (carimba `softDeleteColumn`); `bulkDelete` continua existindo como alias de
--   `bulkArchive`, entao nenhum consumidor quebra.
--
-- ZAPP-22: notificacoes do proprio usuario eram apagadas de verdade por
--   "Limpar tudo" e por item (policy "Users can delete own notifications",
--   20260317222352:63-64). Correcao no front
--   (`src/hooks/system/useNotifications.ts`): "limpar" vira DISPENSAR (marca
--   `is_read`/`read_at`; some da tela, fica no banco). Esta migration fecha o
--   caminho direto: tira a policy de DELETE e revoga DELETE de authenticated.
--
-- Nada de coluna nova: `is_read` e `read_at` ja existem em public.notifications.

DROP POLICY IF EXISTS "Users can delete own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can delete their own notifications" ON public.notifications;

REVOKE DELETE ON TABLE public.notifications FROM authenticated, anon;

COMMENT ON TABLE public.notifications IS
  'ZAPP-22: notificacao e dispensada (is_read/read_at), nunca apagada pelo usuario. DELETE revogado.';

-- Funcoes de GATILHO: o Postgres da EXECUTE a PUBLIC por padrao em toda funcao
-- criada, e gatilho nao precisa de EXECUTE do cliente — quem dispara e o trigger,
-- na sessao do dono da tabela. Sem este REVOKE o anonimo podia chamar direto uma
-- funcao SECURITY DEFINER de escrita (o EXECUTE vinha herdado de PUBLIC).
REVOKE ALL ON FUNCTION public.contact_notes_marca_arquivamento() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.email_content_append_only() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.queue_alert_dismissals_normaliza_profile() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.whatsapp_connections_marca_remocao() FROM PUBLIC, anon, authenticated;

COMMIT;
