/**
 * Tarefas do Zapp = módulo `promo-tarefas` (DD-88, RB-007).
 *
 * O código do módulo é a cópia versionada em `src/vendor/promo-tarefas/`
 * (NÃO EDITE: `.promo-tarefas.lock` + `scripts/check-promo-tarefas.mjs`
 * reprovam qualquer mudança local; mudança só por PR em adm01-debug/promo-tarefas
 * + novo `vendor-sync --pastas=src`).
 *
 * Este arquivo é a única ponte do Zapp com o módulo:
 *   1. registra o adaptador do Zapp — a tabela `conversation_tasks` no Supabase
 *      oficial, o usuário de `useAuth`, a busca de contatos, abrir conversa,
 *      navegação, `PageHeader` e o `log` com redação de dados pessoais. São os
 *      mesmos módulos que o código usava antes de virar cópia (os `vi.mock` dos
 *      testes do Zapp continuam valendo). `openContactChat` vem direto de
 *      `@/lib/openContactChat` (o `useSendProduct` só o reexporta) para esta
 *      ponte, carregada já pelo menu, não puxar o envio de catálogo para o
 *      pacote inicial;
 *   2. reexporta o que as telas do Zapp usam. Telas importam daqui, nunca da
 *      pasta vendor direto (sem este import o adaptador não estaria registrado).
 */
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';
import { useContactsSearch } from '@/hooks/crm/useContactsSearch';
import { ContactService } from '@/services/contact.service';
import { openContactChat } from '@/lib/openContactChat';
import { navigateToView } from '@/hooks/system/useNavigationHistory';
import { log } from '@/lib/logger';
import { PageHeader } from '@/components/layout/PageHeader';
import { registrarAdaptadorTarefas } from '@/vendor/promo-tarefas/adapter';
import {
  criarFonteConversationTasks,
  criarNotificacoesSupabase,
} from '@/vendor/promo-tarefas/adapters/supabaseConversationTasks';
import { criarFonteDeRegras } from '@/vendor/promo-tarefas/adapters/supabaseRegrasTarefa';
import { criarFonteDeRobos } from '@/vendor/promo-tarefas/adapters/supabaseRobosTarefa';
import { criarFonteDeAvisos } from '@/vendor/promo-tarefas/adapters/supabaseModelosAviso';

registrarAdaptadorTarefas({
  fonte: criarFonteConversationTasks(supabase),
  notificacoes: criarNotificacoesSupabase(supabase),
  useUsuarioId: () => {
    const { profile } = useAuth();
    return profile?.id ?? '';
  },
  contatos: {
    useBusca: useContactsSearch,
    buscarPorId: (id) => ContactService.getById(id),
  },
  navegacao: {
    abrirConversaDoContato: (contactId) => openContactChat(contactId),
    irParaTela: (tela) => navigateToView(tela),
  },
  componentes: { PageHeader },
  log: { error: (...args: unknown[]) => log.error(String(args[0]), ...args.slice(1)) },
  // Configuração do módulo (RG-01, RG-02, RG-04): as três são capacidades
  // opcionais do pacote. Registradas, o módulo ganha as abas "Regras" e
  // "Robôs" e, dentro dela, a lista de modelos de aviso; sem registro, segue
  // com Lista/Quadro/Agenda. Toda escrita passa pelas RPCs `security definer`
  // do modelo — as tabelas só têm GRANT de `select` para `authenticated`.
  regras: criarFonteDeRegras(supabase),
  robos: criarFonteDeRobos(supabase),
  avisos: criarFonteDeAvisos(supabase),
});

export { TasksModule } from '@/vendor/promo-tarefas/components/tasks/TasksModule';
export { ModeSwitcher } from '@/vendor/promo-tarefas/components/tasks/shared/ModeSwitcher';
export { QuickAdd } from '@/vendor/promo-tarefas/components/tasks/shared/QuickAdd';
export { WorkItemCard } from '@/vendor/promo-tarefas/components/tasks/shared/WorkItemCard';
export { WorkItemCardSkeleton } from '@/vendor/promo-tarefas/components/tasks/shared/WorkItemCardSkeleton';
export { PrazoField } from '@/vendor/promo-tarefas/components/tasks/shared/new-task/PrazoField';
export { usePointerCoarse } from '@/vendor/promo-tarefas/components/tasks/shared/pointerMedia';
export {
  useMyWorkItems,
  useMyWorkItemsBadgeInfo,
  tomorrowAtNine,
  assertRemindNotInPast,
  TAREFA_CRIADA_TOAST_ID,
} from '@/vendor/promo-tarefas/hooks/tasks/useMyWorkItems';
export { useWorkItemNotifications } from '@/vendor/promo-tarefas/hooks/tasks/useWorkItemNotifications';
export type { WorkItem, WorkItemStatus } from '@/vendor/promo-tarefas/hooks/tasks/workItem.types';
