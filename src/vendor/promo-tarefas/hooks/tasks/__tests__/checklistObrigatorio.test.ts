import { describe, it, expect } from 'vitest';
import {
  alternarItem, checklistDoModelo, obrigatoriosPendentes, podeConcluir, progressoChecklist, transicaoComChecklist,
} from '../checklistObrigatorio';
import type { ItemChecklist } from '../workItemExtra.types';

const lista = (): ItemChecklist[] => [
  { id: 'a', item: 'Conferir CNPJ', obrigatorio: true, feito: true },
  { id: 'b', item: 'Anexar contrato', obrigatorio: true, feito: false },
  { id: 'c', item: 'Avisar o time', obrigatorio: false, feito: false },
];

describe('progressoChecklist (contagem feito/total do cartão do DP)', () => {
  it('conta feitos, total, obrigatórios pendentes e percentual', () => {
    expect(progressoChecklist(lista())).toEqual({ feitos: 1, total: 3, obrigatoriosPendentes: 1, percentual: 33 });
  });
  it('sem checklist não há o que fazer', () => {
    expect(progressoChecklist(undefined)).toEqual({ feitos: 0, total: 0, obrigatoriosPendentes: 0, percentual: 100 });
  });
});

describe('podeConcluir', () => {
  it('item obrigatório pendente impede concluir e diz qual', () => {
    const r = podeConcluir(lista());
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe('checklist_obrigatorio');
      expect(r.pendentes.map((i) => i.id)).toEqual(['b']);
    }
  });
  it('item opcional pendente não impede', () => {
    expect(podeConcluir(alternarItem(lista(), 'b', true))).toEqual({ ok: true });
    expect(obrigatoriosPendentes(alternarItem(lista(), 'b', true))).toEqual([]);
  });
  it('sem checklist conclui', () => {
    expect(podeConcluir([])).toEqual({ ok: true });
  });
});

describe('transicaoComChecklist', () => {
  const ctx = { doingCount: 0 };
  it('só olha o checklist ao ir para done', () => {
    expect(transicaoComChecklist('todo', 'doing', ctx, lista())).toEqual({ ok: true });
    expect(transicaoComChecklist('doing', 'done', ctx, lista())).toMatchObject({ ok: false, reason: 'checklist_obrigatorio' });
    expect(transicaoComChecklist('doing', 'done', ctx, alternarItem(lista(), 'b', true))).toEqual({ ok: true });
  });
  it('as travas da máquina do módulo continuam valendo (WIP, motivo de espera)', () => {
    expect(transicaoComChecklist('todo', 'doing', { doingCount: 3 }, [])).toEqual({ ok: false, reason: 'wip_full' });
    expect(transicaoComChecklist('doing', 'waiting', ctx, [])).toEqual({ ok: false, reason: 'waiting_reason_required' });
  });
});

describe('alternarItem e checklistDoModelo', () => {
  it('alternar é imutável e ignora id desconhecido', () => {
    const l = lista();
    const novo = alternarItem(l, 'c', true);
    expect(l[2].feito).toBe(false);
    expect(novo[2].feito).toBe(true);
    expect(alternarItem(l, 'zz', true)).toEqual(l);
  });
  it('monta do modelo da regra: obrigatório só se disser true, vazio sai, tudo pendente', () => {
    const r = checklistDoModelo(
      [{ item: ' Conferir ', obrigatorio: true }, { item: 'Opcional' }, { item: '   ' }],
      (i) => `item-${i}`,
    );
    expect(r).toEqual([
      { id: 'item-0', item: 'Conferir', obrigatorio: true, feito: false },
      { id: 'item-1', item: 'Opcional', obrigatorio: false, feito: false },
    ]);
  });
});
