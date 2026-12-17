import type { WorkItem } from './workItem.types';
import type { RecurrenceRule } from './recorrencia';

/** Item do checklist de uma tarefa (`tarefa_checklist` no modelo SQL). */
export interface ItemChecklist {
  id: string;
  item: string;
  /** Item obrigatório pendente impede concluir à mão (trava `checklist_obrigatorio` do banco). */
  obrigatorio: boolean;
  feito: boolean;
}

/**
 * O WorkItem com as peças do RB-002. Tudo opcional: o adaptador de
 * `conversation_tasks` do Zapp não tem estas colunas e continua valendo.
 */
export interface WorkItemEquipe extends WorkItem {
  quadro_id?: string | null;
  /** Coluna configurada do time (`tarefa_colunas.id`). */
  coluna_id?: string | null;
  /** A-05: coluna que a regra pediu e estava cheia; o cartão fica fora das colunas até entrar numa. */
  coluna_retida_id?: string | null;
  time_id?: string | null;
  /** SLA da regra, em horas úteis (`sla_horas_uteis`). */
  sla_horas_uteis?: number | null;
  checklist?: ItemChecklist[];
  /** Formato do Champions: `task_assignments.recurrence_rule`. */
  recurrence_rule?: RecurrenceRule | null;
  /** Id comum a todas as ocorrências da série (`task_assignments.parent_recurrence_id`). */
  parent_recurrence_id?: string | null;
  /** Campos que só a regra altera (`tarefas.campos_travados`). */
  campos_travados?: string[];
  /** A-04: motivo da perda (lista fechada do quadro). */
  motivo_cancelamento?: string | null;
  /** A-06: resultado escrito ao concluir. */
  resultado?: string | null;
}
