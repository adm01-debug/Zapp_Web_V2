/**
 * promo-tarefas — entrada pública do módulo.
 *
 * O caminho profundo (`./components/tasks/...`, `./hooks/tasks/...`) continua
 * valendo para quem já importa assim; este índice reúne o que um sistema novo
 * precisa para montar a tela e plugar o banco.
 */

// Contrato com o hospedeiro (banco, usuário, contatos, navegação)
export {
  registrarAdaptadorTarefas,
  obterAdaptadorTarefas,
  type AdaptadorTarefas,
  type FonteDeTarefas,
  type FiltroListagem,
  type LinhaTarefa,
  type LinhaBadge,
  type NovaTarefa,
  type PatchTarefa,
  type PosicaoTarefa,
  type ContatoHospedeiro,
  type BuscaDeContatos,
  type ContatosDoHospedeiro,
  type NavegacaoDoHospedeiro,
  type NotificacoesDoHospedeiro,
  type CabecalhoProps,
} from './adapter';
export {
  criarFonteConversationTasks,
  criarNotificacoesSupabase,
  type ClienteSupabase,
} from './adapters/supabaseConversationTasks';

// Tela e peças
export { TasksModule } from './components/tasks/TasksModule';
export { TasksBoardMode } from './components/tasks/board/TasksBoardMode';
export { TasksListMode } from './components/tasks/list/TasksListMode';
export { TasksAgendaMode } from './components/tasks/agenda/TasksAgendaMode';
export { NewTaskDialog } from './components/tasks/shared/NewTaskDialog';
export { QuickAdd } from './components/tasks/shared/QuickAdd';
export { WorkItemSheet } from './components/tasks/shared/WorkItemSheet';
export { WorkItemCard } from './components/tasks/shared/WorkItemCard';
export { WorkItemCardSkeleton } from './components/tasks/shared/WorkItemCardSkeleton';
export { ModeSwitcher } from './components/tasks/shared/ModeSwitcher';
export { TasksUiProvider } from './components/tasks/shared/TasksUiContext';
export { useTasksUi, useTasksUiOptional, type TasksDensity } from './components/tasks/shared/tasksUi';

// Dados e regras
export {
  useMyWorkItems,
  useMyWorkItemsBadge,
  useMyWorkItemsBadgeInfo,
  workItemsKey,
  workItemsBadgeKey,
  assertRemindNotInPast,
  tomorrowAtNine,
  generateClientTaskId,
  TAREFA_CRIADA_TOAST_ID,
  DONE_WINDOW_DAYS,
  REMIND_PAST_TOLERANCE_MS,
  type WorkItemInput,
  type MoveOpts,
  type WorkItemsBadgeInfo,
} from './hooks/tasks/useMyWorkItems';
export { useWorkItemNotifications, type SnoozeOption } from './hooks/tasks/useWorkItemNotifications';
export { canTransition, applyTransition, countDoing, precisaMotivoDeEspera } from './hooks/tasks/workItemMachine';
export {
  KANBAN_COLUMNS,
  WIP_LIMITS,
  type WorkItem,
  type WorkItemStatus,
  type Priority,
  type WorkItemContact,
  type TransitionResult,
  type TransitionBlockReason,
} from './hooks/tasks/workItem.types';
export { PRIORITY_LABELS } from './hooks/tasks/workItemLabels';

// Peças do RB-002: colunas por time, prazo em horas úteis, checklist obrigatório,
// raias/lote/filtros salvos, delegar/comentários/anexos e recorrência
export * from './hooks/tasks/colunasPorTime';
export * from './hooks/tasks/horasUteis';
export * from './hooks/tasks/prazoUtil';
export * from './hooks/tasks/checklistObrigatorio';
export * from './hooks/tasks/quadroAvancado';
export * from './hooks/tasks/colaboracao';
export * from './hooks/tasks/recorrencia';
export type { ItemChecklist, WorkItemEquipe } from './hooks/tasks/workItemExtra.types';
export { TarefasExemplo, type TarefasExemploProps } from './components/tasks/exemplo/TarefasExemplo';
