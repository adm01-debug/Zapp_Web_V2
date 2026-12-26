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
  // A-06: painel da tarefa
  painelDaFonte,
  type FonteDoPainel,
  type DadosDoPainel,
  type ItemChecklistPainel,
  type ComentarioPainel,
  type AnexoPainel,
  type EventoPainel,
} from './adapter';
export {
  criarFonteConversationTasks,
  criarNotificacoesSupabase,
  type ClienteSupabase,
} from './adapters/supabaseConversationTasks';
// RG-02/RG-04: as fontes das abas Robôs e Modelos de aviso. Quem monta o
// adaptador precisa das duas para que as abas apareçam na tela.
export { criarFonteDeRobos, type FonteDeRobos } from './adapters/supabaseRobosTarefa';
export { criarFonteDeAvisos, type FonteDeAvisos } from './adapters/supabaseModelosAviso';
// Fonte da tabela `tarefas` do modelo SQL (A-01), com quadros e colunas (A-03)
export { criarFonteTarefas, type OpcoesFonteTarefas } from './adapters/supabaseTarefas';
export { useQuadros, quadrosKey, type QuadrosDoUsuario } from './hooks/tasks/useQuadros';
export { QuadroSelector, CHAVE_SEM_QUADRO } from './components/tasks/board/QuadroSelector';
// A-04: perda com motivo; A-06: painel (checklist, comentários, anexos, histórico, resultado, tempo)
export { criarPainelTarefas, BUCKET_ANEXOS } from './adapters/supabaseTarefasPainel';
export { usePedeMotivo, useMotivosCancelamento, usePerdidos, perdidosKey, motivosKey, JANELA_PERDIDOS_DIAS } from './hooks/tasks/usePerda';
export { CancelarTarefaDialog } from './components/tasks/shared/CancelarTarefaDialog';
export { PainelColaboracao, painelKey } from './components/tasks/shared/sheet/PainelColaboracao';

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

// RG-01: configurar as regras que transformam evento em tarefa. Capacidade
// opcional — o hospedeiro registra `regras` no adaptador (com
// `criarFonteDeRegras(supabase)`) e monta a tela; sem isso o módulo segue igual.
export {
  criarFonteDeRegras,
  mensagemDoMotivo,
  MOTIVOS_REGRA,
  OPERADORES_CONDICAO,
  TIPOS_RESPONSAVEL,
  CONCLUSOES,
  PRIORIDADES,
  PROFUNDIDADE_MAXIMA_CONDICAO,
  type FonteDeRegras,
  type LinhaRegra,
  type RascunhoRegra,
  type ResultadoRegra,
  type MotivoRegra,
  type NoCondicao,
  type FolhaCondicao,
  type OperadorCondicao,
  type Responsavel,
  type TipoResponsavel,
  type Conclusao,
  type PrioridadeRegra,
} from './adapters/supabaseRegrasTarefa';
export {
  useRegrasTarefa,
  usePodeConfigurarRegras,
  useTemRegras,
  regrasKey,
  podeConfigurarKey,
  type EstadoRegras,
} from './hooks/tasks/useRegrasTarefa';
export { RegrasTarefaView, resumoDaRegra, type RegrasTarefaViewProps } from './components/tasks/regras/RegrasTarefaView';
export { RegraFormDialog, type RegraFormProps } from './components/tasks/regras/RegraFormDialog';
