/**
 * Recorrência no formato do Champions (RB-002, peça 5).
 *
 * Origem: `Promo_Champions_V2.1` — `task_assignments.recurrence_rule` (texto
 * `daily | weekly | monthly`) e `parent_recurrence_id` (id comum às ocorrências da
 * série), `taskConsoleHelpers.ts` (`RECURRENCE_LABELS`). O Champions só guarda a
 * regra; quem gera a próxima ocorrência é esta função, que também pula fim de
 * semana e feriado (lista do DP) para o prazo cair em dia útil.
 */
import { diaNoFuso, EXPEDIENTE_PADRAO, instanteNoFuso, msDoDiaNoFuso, proximoDiaUtil, type FeriadoEntrada } from './horasUteis';
import type { WorkItemEquipe } from './workItemExtra.types';

export type RecurrenceRule = 'daily' | 'weekly' | 'monthly';

export const RECURRENCE_LABELS: Record<RecurrenceRule, string> = {
  daily: 'Diária',
  weekly: 'Semanal',
  monthly: 'Mensal',
};

export function ehRegraValida(v: unknown): v is RecurrenceRule {
  return v === 'daily' || v === 'weekly' || v === 'monthly';
}

function somarDias(dia: string, n: number): string {
  return new Date(new Date(`${dia}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
}

/** +1 mês de calendário; dia 31 em mês curto vira o último dia do mês. */
function somarMes(dia: string): string {
  const [a, m, d] = dia.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m + 1, 0)).getUTCDate(); // último dia do mês seguinte
  return new Date(Date.UTC(a, m, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

export interface OpcoesRecorrencia {
  feriados?: readonly FeriadoEntrada[];
  fuso?: string;
}

/** Próximo prazo da série, mesma hora do dia; cai no próximo dia útil se preciso. */
export function proximoPrazoRecorrente(prazo: string, regra: RecurrenceRule, opcoes: OpcoesRecorrencia = {}): string {
  const fuso = opcoes.fuso ?? EXPEDIENTE_PADRAO.fuso;
  const dia = diaNoFuso(prazo, fuso);
  const bruto = regra === 'daily' ? somarDias(dia, 1) : regra === 'weekly' ? somarDias(dia, 7) : somarMes(dia);
  const util = proximoDiaUtil(bruto, opcoes.feriados);
  return instanteNoFuso(util, msDoDiaNoFuso(prazo, fuso), fuso).toISOString();
}

/** Chave idempotente da ocorrência (vai em `chave_idempotencia`): refazer não duplica. */
export function chaveDaOcorrencia(serieId: string, prazo: string, fuso: string = EXPEDIENTE_PADRAO.fuso): string {
  return `recorrencia:${serieId}:${diaNoFuso(prazo, fuso)}`;
}

export interface ProximaOcorrencia {
  /** Campos do cartão novo (o hospedeiro grava; id, datas e posição são dele). */
  rascunho: Pick<WorkItemEquipe,
    'title' | 'description' | 'priority' | 'status' | 'assigned_to' | 'contact_id' | 'due_date' |
    'quadro_id' | 'coluna_id' | 'time_id' | 'sla_horas_uteis' | 'checklist' | 'recurrence_rule' | 'parent_recurrence_id'>;
  chave_idempotencia: string;
}

/**
 * Próxima ocorrência de uma tarefa recorrente concluída; `null` quando não há o
 * que gerar (sem regra, regra inválida, ainda aberta ou sem prazo-base).
 * A primeira tarefa da série vira a raiz: seu id é o `parent_recurrence_id`.
 */
export function proximaOcorrencia(tarefa: WorkItemEquipe, opcoes: OpcoesRecorrencia = {}): ProximaOcorrencia | null {
  if (!ehRegraValida(tarefa.recurrence_rule) || tarefa.status !== 'done' || !tarefa.due_date) return null;
  const serie = tarefa.parent_recurrence_id ?? tarefa.id;
  const prazo = proximoPrazoRecorrente(tarefa.due_date, tarefa.recurrence_rule, opcoes);
  return {
    chave_idempotencia: chaveDaOcorrencia(serie, prazo, opcoes.fuso),
    rascunho: {
      title: tarefa.title,
      description: tarefa.description,
      priority: tarefa.priority,
      status: 'todo',
      assigned_to: tarefa.assigned_to,
      contact_id: tarefa.contact_id,
      due_date: prazo,
      quadro_id: tarefa.quadro_id ?? null,
      // a coluna da nova ocorrência é a do status `todo` do quadro (agruparPorColuna resolve)
      coluna_id: null,
      time_id: tarefa.time_id ?? null,
      sla_horas_uteis: tarefa.sla_horas_uteis ?? null,
      checklist: (tarefa.checklist ?? []).map((i) => ({ ...i, feito: false })),
      recurrence_rule: tarefa.recurrence_rule,
      parent_recurrence_id: serie,
    },
  };
}
