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
