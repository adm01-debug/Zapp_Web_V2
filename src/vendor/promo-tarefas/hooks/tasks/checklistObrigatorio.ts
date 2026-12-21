/**
 * Checklist com item obrigatório (RB-002, peça 3).
 *
 * Origem: `Departamento_Pessoal_V3/src/components/admissoes/admissoesComum.ts`
 * (`CHECKLIST_ADMISSAO`: lista ordenada de itens obrigatórios) e `kanbanComum.ts`
 * (contagem feito/total para a barra do cartão), generalizados: o item é dado, não
 * constante da admissão. A trava espelha a do banco (`sql/promo_tarefas_modelo.sql`:
 * concluir com item obrigatório pendente falha com `checklist_obrigatorio`).
 */
import { canTransition } from './workItemMachine';
import type { TransitionResult, WorkItemStatus } from './workItem.types';
import type { ItemChecklist } from './workItemExtra.types';

export interface ProgressoChecklist {
  feitos: number;
  total: number;
  obrigatoriosPendentes: number;
  /** 0–100, inteiro. Lista vazia = 100 (nada a fazer). */
  percentual: number;
}

export function progressoChecklist(itens: readonly ItemChecklist[] | undefined): ProgressoChecklist {
  const lista = itens ?? [];
  const feitos = lista.filter((i) => i.feito).length;
  return {
    feitos,
    total: lista.length,
    obrigatoriosPendentes: lista.filter((i) => i.obrigatorio && !i.feito).length,
    percentual: lista.length === 0 ? 100 : Math.round((feitos / lista.length) * 100),
  };
}

export function obrigatoriosPendentes(itens: readonly ItemChecklist[] | undefined): ItemChecklist[] {
  return (itens ?? []).filter((i) => i.obrigatorio && !i.feito);
}

export type ResultadoConclusao =
  | { ok: true }
  | { ok: false; reason: 'checklist_obrigatorio'; pendentes: ItemChecklist[] };

/** Pode concluir à mão? Só se nenhum item obrigatório estiver pendente. */
export function podeConcluir(itens: readonly ItemChecklist[] | undefined): ResultadoConclusao {
  const pendentes = obrigatoriosPendentes(itens);
  return pendentes.length === 0 ? { ok: true } : { ok: false, reason: 'checklist_obrigatorio', pendentes };
}

/** `canTransition` do módulo + a trava do checklist ao ir para `done`. */
export function transicaoComChecklist(
  from: WorkItemStatus,
  to: WorkItemStatus,
  ctx: { doingCount: number; waitingReason?: string },
  itens: readonly ItemChecklist[] | undefined,
): TransitionResult | Extract<ResultadoConclusao, { ok: false }> {
  const base = canTransition(from, to, ctx);
  if (!base.ok) return base;
  return to === 'done' ? podeConcluir(itens) : base;
}

/** Marca/desmarca um item (imutável). Id desconhecido não muda nada. */
export function alternarItem(itens: readonly ItemChecklist[], id: string, feito: boolean): ItemChecklist[] {
  return itens.map((i) => (i.id === id ? { ...i, feito } : i));
}

/** Checklist novo a partir do modelo da regra (`regras_tarefa.checklist_modelo`). */
export function checklistDoModelo(
  modelo: ReadonlyArray<{ item: string; obrigatorio?: boolean }>,
  novoId: (posicao: number) => string,
): ItemChecklist[] {
  return modelo
    .filter((m) => m.item.trim() !== '')
    .map((m, i) => ({ id: novoId(i), item: m.item.trim(), obrigatorio: m.obrigatorio === true, feito: false }));
}
