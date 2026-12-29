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
