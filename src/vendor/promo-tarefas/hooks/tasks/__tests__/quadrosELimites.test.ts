/**
 * Plano 200, A-03 (vários quadros por time) e A-05 (limite por coluna e limite
 * por pessoa do quadro, separado do limite pessoal de 3) — peças puras.
 */
import { describe, it, expect } from 'vitest';
import {
  agruparPorColuna,
  chaveDoQuadro,
  doingDoResponsavel,
  escolherQuadro,
  quadrosVisiveis,
  validarMovimento,
  type ColunaConfig,
  type QuadroConfig,
} from '../colunasPorTime';
import { resolveDragEnd } from '../../../components/tasks/board/resolveDragEnd';
import type { WorkItemEquipe } from '../workItemExtra.types';
import type { DropResult } from '@hello-pangea/dnd';

const q = (over: Partial<QuadroConfig>): QuadroConfig => ({
  id: 'q', sistema: 'finance', time_id: 'financeiro', nome: 'Q', ativo: true, ...over,
});
const col = (over: Partial<ColunaConfig>): ColunaConfig => ({
  id: 'c', quadro_id: 'q-grav', nome: 'C', status: 'todo', posicao: 0, limite_cartoes: null, ativo: true, ...over,
});
const cartao = (over: Partial<WorkItemEquipe> = {}): WorkItemEquipe => ({
  id: 'x', title: 'x', description: null, status: 'todo', priority: 'medium', due_date: null, remind_at: null,
  notified_at: null, waiting_reason: null, position: 0, started_at: null, status_changed_at: '2026-12-13T00:00:00Z',
  completed_at: null, contact_id: null, created_by: 'ana', assigned_to: 'ana', created_at: '2026-12-13T00:00:00Z',
  updated_at: '2026-12-13T00:00:00Z', contact: null, ...over,
});

describe('A-03 — quadrosVisiveis / escolherQuadro', () => {
  const lista = [
    q({ id: 'q3', nome: 'Faturamento', slug: 'faturamento', posicao: 2 }),
    q({ id: 'q1', nome: 'Contas a Pagar', slug: 'contas-a-pagar', posicao: 0 }),
    q({ id: 'q2', nome: 'Contas a Receber', slug: 'contas-a-receber', posicao: 1 }),
    q({ id: 'q4', nome: 'Antigo', slug: 'antigo', posicao: 0, ativo: false }),
    q({ id: 'q5', nome: 'Compras', sistema: 'supply', posicao: 0 }),
  ];

  it('lista os ativos do sistema na ordem do seletor (posicao, depois nome)', () => {
    expect(quadrosVisiveis(lista, 'finance').map((x) => x.id)).toEqual(['q1', 'q2', 'q3']);
    expect(quadrosVisiveis(lista).map((x) => x.id)).toEqual(['q5', 'q1', 'q2', 'q3']); // Compras < Contas
  });

  it('a chave da URL é o slug; sem slug, o id', () => {
    expect(chaveDoQuadro(lista[0])).toBe('faturamento');
    expect(chaveDoQuadro(lista[4])).toBe('q5');
  });

  it('escolhe pela chave da URL (slug ou id) e cai no 1º quando a chave não existe', () => {
    const vis = quadrosVisiveis(lista, 'finance');
    expect(escolherQuadro(vis, 'contas-a-receber')?.id).toBe('q2');
    expect(escolherQuadro(vis, 'q3')?.id).toBe('q3');
    expect(escolherQuadro(vis, 'nao-existe')?.id).toBe('q1');
    expect(escolherQuadro(vis, null)?.id).toBe('q1');
    expect(escolherQuadro([], 'x')).toBeNull();
  });
});

describe('A-05 — validarMovimento com o limite do quadro', () => {
  const fila = col({ id: 'fila', status: 'todo' });
  const laser = col({ id: 'laser', status: 'doing' });

  it('quadro pessoal (sem limitePorPessoa): o limite de 3 em Fazendo continua', () => {
    expect(validarMovimento({ item: cartao(), destino: laser, naColuna: 0, doingCount: 3 }))
      .toEqual({ ok: false, reason: 'wip_full' });
  });

  it('quadro de time sem limite por pessoa: o gravador com 3 em andamento recebe o 4º', () => {
    expect(validarMovimento({ item: cartao(), destino: laser, naColuna: 0, doingCount: 3, limitePorPessoa: null }))
      .toEqual({ ok: true });
  });

  it('quadro de time com limite 3 por pessoa: o 4º é recusado com limite_por_pessoa', () => {
    expect(validarMovimento({ item: cartao(), destino: laser, naColuna: 0, doingCount: 3, limitePorPessoa: 3 }))
      .toEqual({ ok: false, reason: 'limite_por_pessoa' });
    expect(validarMovimento({ item: cartao(), destino: laser, naColuna: 0, doingCount: 2, limitePorPessoa: 3 }))
      .toEqual({ ok: true });
  });

  it('entre duas colunas doing o limite por pessoa não conta (o cartão já está em andamento)', () => {
    const silk = col({ id: 'silk', status: 'doing' });
    expect(validarMovimento({ item: cartao({ status: 'doing', coluna_id: 'laser' }), destino: silk, naColuna: 0, doingCount: 9, limitePorPessoa: 3 }))
      .toEqual({ ok: true });
  });

  it('coluna com limite 5 recusa o 6º cartão (coluna_cheia), mesmo no quadro de time', () => {
    const conferir = col({ id: 'conferir', status: 'todo', limite_cartoes: 5 });
    expect(validarMovimento({ item: cartao({ coluna_id: 'fila' }), destino: conferir, naColuna: 5, doingCount: 0, limitePorPessoa: null }))
      .toEqual({ ok: false, reason: 'coluna_cheia' });
    expect(validarMovimento({ item: cartao({ coluna_id: 'fila' }), destino: fila, naColuna: 50, doingCount: 0, limitePorPessoa: null }))
      .toEqual({ ok: true });
  });

  it('doingDoResponsavel conta os doing do responsável do cartão, sem o próprio', () => {
    const itens = [
      cartao({ id: 'a', status: 'doing', assigned_to: 'ana' }),
      cartao({ id: 'b', status: 'doing', assigned_to: 'ana' }),
      cartao({ id: 'c', status: 'doing', assigned_to: 'bia' }),
      cartao({ id: 'd', status: 'todo', assigned_to: 'ana' }),
    ];
    expect(doingDoResponsavel(itens, itens[3])).toBe(2);
    expect(doingDoResponsavel(itens, itens[0])).toBe(1);
  });
});

describe('A-05 — cartão retido pela regra (coluna pedida cheia)', () => {
  it('fica fora das colunas (semColuna) e não conta na coluna pedida', () => {
    const conferir = col({ id: 'conferir', status: 'todo', limite_cartoes: 1 });
    const r = agruparPorColuna(
      [cartao({ id: 'dentro', coluna_id: 'conferir' }), cartao({ id: 'retido', coluna_id: null, coluna_retida_id: 'conferir' })],
      [conferir],
    );
    expect(r.porColuna.conferir.map((i) => i.id)).toEqual(['dentro']);
    expect(r.semColuna.map((i) => i.id)).toEqual(['retido']);
  });
});

describe('A-05 — resolveDragEnd no quadro de time', () => {
  const colunas = [
    col({ id: 'fila', status: 'todo', posicao: 0 }),
    col({ id: 'laser', status: 'doing', posicao: 1 }),
    col({ id: 'silk', status: 'doing', posicao: 2 }),
  ];
  const drop = (draggableId: string, de: string, para: string) => ({
    draggableId, type: 'DEFAULT', source: { droppableId: de, index: 0 }, destination: { droppableId: para, index: 0 },
    reason: 'DROP', mode: 'FLUID', combine: null,
  }) as unknown as DropResult;
  const porColuna = {
    fila: [cartao({ id: 'novo', coluna_id: 'fila', assigned_to: 'ana' })],
    laser: [cartao({ id: 'l1', status: 'doing', coluna_id: 'laser', assigned_to: 'ana' }),
            cartao({ id: 'l2', status: 'doing', coluna_id: 'laser', assigned_to: 'ana' })],
    silk: [cartao({ id: 's1', status: 'doing', coluna_id: 'silk', assigned_to: 'ana' })],
  };

  it('sem limite por pessoa: o 4º em andamento passa e o veredito leva a coluna e o limite ao hook', () => {
    const r = resolveDragEnd(drop('novo', 'fila', 'laser'), colunas, porColuna, 3, undefined, null);
    expect(r).toMatchObject({ action: 'move', to: 'doing', opts: { coluna_id: 'laser', limitePorPessoa: null } });
  });

  it('com limite 3 por pessoa: o 4º da mesma pessoa é bloqueado', () => {
    expect(resolveDragEnd(drop('novo', 'fila', 'laser'), colunas, porColuna, 0, undefined, 3))
      .toEqual({ action: 'blocked', reason: 'limite_por_pessoa' });
  });

  it('quadro pessoal (sem o 6º argumento) segue com o limite de 3', () => {
    expect(resolveDragEnd(drop('novo', 'fila', 'laser'), colunas, porColuna, 3))
      .toEqual({ action: 'blocked', reason: 'wip_full' });
  });
});
