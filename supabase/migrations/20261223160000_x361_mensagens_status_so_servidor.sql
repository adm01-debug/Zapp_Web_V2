-- E028 — integridade das mensagens: quem escreve o STATUS e o servidor, nao o cliente.
--
-- DEFEITO (medido no banco oficial em 20/12/2026): `authenticated` tinha GRANT INSERT e
-- GRANT UPDATE de TABELA inteira em public.messages (schema-manifest.json:
-- r:public.messages|authenticated|INSERT/UPDATE). O envio de verdade passa pela RPC
-- public.enqueue_outbound_message (20260909220000:162, reemitida em
-- 20261010211000:20) e escreve status='sending' + agent_id calculado no servidor; com o
-- GRANT de tabela, qualquer atendente logado podia abrir o PostgREST e INSERT uma linha
-- com sender='contact'/'agent' e status='read'/'delivered', ou UPDATE o status de uma
-- mensagem qualquer que ele enxerga para 'delivered'. Nada na cadeia de policies/gatilhos
-- barrava isso (as policies de 20261009061939 sao por CONTATO, nao por coluna, e o
-- gatilho trg_guard_message_delivery_internal_fields so protege os campos de lease).
--
-- CORRECAO:
--   1. REVOKE INSERT em public.messages de authenticated — o envio e so pela RPC.
--   2. REVOKE UPDATE de tabela e GRANT UPDATE apenas nas colunas que o front realmente
--      escreve (levantadas no codigo desta versao):
--        is_read      -> src/services/realtime.service.ts:216,
--                        src/hooks/inbox/useInboxBulkActions.ts:100,
--                        src/services/message-unread.service.ts:40
--        is_deleted   -> src/services/chat.service.ts:57,
--                        src/components/inbox/chat/MessageHoverToolbar.tsx:81,
--                        src/hooks/chat/useFilesActions.ts:50
--                        (content fica FORA do grant: o tombstone '[Mensagem apagada]' e
--                        aplicado pelo gatilho trg_guard_message_e028_soft_delete, entao o
--                        cliente nao precisa — nem consegue — reescrever texto de mensagem)
--      O front nao faz INSERT nem escreve status/sender/agent_id/external_id em lugar
--      nenhum (varredura de `from('messages')` em src/): todas as escritas de status sao
--      da Edge com service_role (evolution-webhook-*), que nao passa por este REVOKE.
--   3. Gatilho trg_guard_message_e028_soft_delete: fecha as duas brechas que o grant por
--      coluna deixaria abertas sem custo nenhum para o cliente —
--        (a) desfazer soft delete (is_deleted false -> true -> false) e
--        (b) trocar content junto com is_deleted no mesmo UPDATE (o grant de coluna
--            autoriza is_deleted, e um UPDATE de tabela com content na lista falharia por
--            falta de privilegio, mas o tombstone precisa continuar exatamente igual).
--      service_role e postgres passam direto.
--   4. CREATE POLICY "Admins can delete monitoring test messages" FOR DELETE: o painel de
--      monitoramento (src/components/monitoring/hooks/useMonitoringActions.ts:51) apaga a
--      mensagem de teste que ele mesmo injetou. Hoje `authenticated` tem GRANT DELETE mas
--      NENHUMA policy de DELETE (3 policies, nenhuma de DELETE), entao o DELETE e barrado
--      pelo RLS e o PostgREST devolve sucesso vazio — a mensagem de teste fica na inbox
--      para sempre (o proprio codigo ja avisa isso ao usuario). A policy nova so deixa
--      apagar mensagem do numero ficticio de teste (external_id/jid terminando em
--      5500000000000@s.whatsapp.net) por quem ja pode administrar (admin/supervisor).
--
-- Rollback (SQL executavel): ver bloco ROLLBACK no fim do arquivo.

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

REVOKE INSERT ON TABLE public.messages FROM authenticated;
REVOKE UPDATE ON TABLE public.messages FROM authenticated;
GRANT UPDATE (is_read, is_deleted) ON TABLE public.messages TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_message_e028_client_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  -- service_role (Edge) e postgres (migrations/cron) mantem a escrita completa.
  IF current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.is_deleted AND NOT NEW.is_deleted THEN
    RAISE EXCEPTION 'message_undelete_forbidden' USING ERRCODE = '42501';
  END IF;

  -- O cliente nao tem privilegio em content, entao nao manda o texto do tombstone: o
  -- servidor aplica. Content que veio diferente do tombstone na mesma ordem de apagar e
  -- recusado (nao se apaga e reescreve ao mesmo tempo).
  IF TG_OP = 'UPDATE' AND NEW.is_deleted AND NOT OLD.is_deleted THEN
    IF NEW.content IS DISTINCT FROM OLD.content
       AND NEW.content IS DISTINCT FROM '[Mensagem apagada]' THEN
      RAISE EXCEPTION 'message_soft_delete_tombstone_required' USING ERRCODE = '42501';
    END IF;
    NEW.content := '[Mensagem apagada]';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_message_e028_client_write()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_message_e028_soft_delete ON public.messages;
CREATE TRIGGER trg_guard_message_e028_soft_delete
BEFORE UPDATE OF is_deleted, content ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.guard_message_e028_client_write();

DROP POLICY IF EXISTS "Admins can delete monitoring test messages" ON public.messages;
CREATE POLICY "Admins can delete monitoring test messages" ON public.messages
  FOR DELETE TO authenticated
  USING (
    public.is_admin_or_supervisor(auth.uid())
    AND (
      external_id LIKE '%5500000000000@s.whatsapp.net%'
      OR content LIKE '[TESTE MONITOR]%'
    )
  );

COMMIT;

-- ROLLBACK (SQL executavel, restaura exatamente o estado anterior):
-- BEGIN;
--   DROP POLICY IF EXISTS "Admins can delete monitoring test messages" ON public.messages;
--   DROP TRIGGER IF EXISTS trg_guard_message_e028_soft_delete ON public.messages;
--   DROP FUNCTION IF EXISTS public.guard_message_e028_client_write();
--   REVOKE UPDATE (is_read, is_deleted) ON TABLE public.messages FROM authenticated;
--   GRANT INSERT, UPDATE ON TABLE public.messages TO authenticated;
-- COMMIT;