import { describe, it, expect } from 'vitest';
import {
  agruparPorColuna, colunasDoQuadro, colunasPadrao, moverParaColuna, quadroDoTime, validarMovimento,
  type ColunaConfig, type QuadroConfig,
} from '../colunasPorTime';
import { cartao } from './fixturesEquipe';

const quadros: QuadroConfig[] = [
  { id: 'q-compras', sistema: 'supply', time_id: 'compras', nome: 'Compras', ativo: true },
  { id: 'q-compras-velho', sistema: 'supply', time_id: 'compras', nome: 'Antigo', ativo: false },
  { id: 'q-design', sistema: 'supply', time_id: 'design', nome: 'Design', ativo: true },
];
const col = (id: string, status: ColunaConfig['status'], posicao: number, over: Partial<ColunaConfig> = {}): ColunaConfig =>
  ({ id, quadro_id: 'q-compras', nome: id, status, posicao, limite_cartoes: null, ativo: true, ...over });
const colunas: ColunaConfig[] = [
  col('c-cotando', 'doing', 2, { limite_cartoes: 2 }),
  col('c-novo', 'todo', 0),
  col('c-aguardando', 'waiting', 3),
  col('c-pronto', 'done', 4),
  col('c-oculta', 'todo', 1, { ativo: false }),
  { ...col('c-design', 'todo', 0), quadro_id: 'q-design' },
];

describe('quadroDoTime / colunasDoQuadro (cada time com as suas colunas)', () => {
  it('acha o quadro ativo do time no sistema', () => {
    expect(quadroDoTime(quadros, 'supply', 'compras')?.id).toBe('q-compras');
    expect(quadroDoTime(quadros, 'supply', 'financeiro')).toBeNull();
    expect(quadroDoTime(quadros, 'finance', 'compras')).toBeNull();
  });
  it('colunas ativas do quadro, na ordem configurada', () => {
    expect(colunasDoQuadro(colunas, 'q-compras').map((c) => c.id)).toEqual(['c-novo', 'c-cotando', 'c-aguardando', 'c-pronto']);
    expect(colunasDoQuadro(colunas, 'q-design').map((c) => c.id)).toEqual(['c-design']);
  });
  it('time sem configuração recebe as 5 colunas padrão do módulo', () => {
    const p = colunasPadrao('q-x');
    expect(p.map((c) => c.status)).toEqual(['backlog', 'todo', 'doing', 'waiting', 'done']);
    expect(p.every((c) => c.quadro_id === 'q-x' && c.ativo)).toBe(true);
  });
});

describe('agruparPorColuna', () => {
  const cols = colunasDoQuadro(colunas, 'q-compras');
  it('coluna_id manda; sem ela vale o status; status sem coluna cai na primeira', () => {
    const itens = [
      cartao({ id: 'a', status: 'doing', coluna_id: 'c-novo' }),   // coluna_id vence o status
      cartao({ id: 'b', status: 'waiting' }),                      // por status
      cartao({ id: 'c', status: 'backlog' }),                      // sem coluna de backlog: primeira
      cartao({ id: 'd', status: 'doing', coluna_id: 'c-que-sumiu' }), // coluna desativada: por status
    ];
    const r = agruparPorColuna(itens, cols);
    expect(r.porColuna['c-novo'].map((i) => i.id)).toEqual(['a', 'c']);
    expect(r.porColuna['c-aguardando'].map((i) => i.id)).toEqual(['b']);
    expect(r.porColuna['c-cotando'].map((i) => i.id)).toEqual(['d']);
    expect(r.semColuna).toEqual([]);
  });
  it('cancelada não vai para coluna nenhuma; quadro sem coluna deixa tudo em semColuna', () => {
    expect(agruparPorColuna([cartao({ status: 'cancelled' })], cols).semColuna).toHaveLength(1);
    expect(agruparPorColuna([cartao()], []).semColuna).toHaveLength(1);
  });
});

describe('validarMovimento / moverParaColuna', () => {
  const cotando = colunas[0];
  it('coluna cheia recusa quem vem de fora, mas não quem já está nela', () => {
    expect(validarMovimento({ item: cartao({ status: 'todo' }), destino: cotando, naColuna: 2, doingCount: 0 }))
      .toEqual({ ok: false, reason: 'coluna_cheia' });
    expect(validarMovimento({ item: cartao({ status: 'doing', coluna_id: 'c-cotando' }), destino: cotando, naColuna: 2, doingCount: 2 }))
      .toEqual({ ok: true });
  });
  it('a máquina de estados do módulo continua valendo (Fazendo tem teto de 3)', () => {
    const grande = col('c-g', 'doing', 9);
    expect(validarMovimento({ item: cartao(), destino: grande, naColuna: 0, doingCount: 3 })).toEqual({ ok: false, reason: 'wip_full' });
    expect(validarMovimento({ item: cartao(), destino: col('c-w', 'waiting', 9), naColuna: 0, doingCount: 0 }))
      .toEqual({ ok: false, reason: 'waiting_reason_required' });
  });
  it('mover grava coluna e estado, sem mexer no original', () => {
    const original = cartao();
    const movido = moverParaColuna(original, cotando, new Date('2026-12-07T13:00:00.000Z'));
    expect(movido).toMatchObject({ coluna_id: 'c-cotando', status: 'doing', started_at: '2026-12-07T13:00:00.000Z' });
    expect(original.status).toBe('todo');
  });
  it('mover para coluna de espera guarda o motivo', () => {
    const m = moverParaColuna(cartao({ status: 'doing' }), colunas[2], new Date(), ' Esperando fornecedor ');
    expect(m).toMatchObject({ status: 'waiting', waiting_reason: 'Esperando fornecedor' });
  });
  it('mover entre colunas do mesmo status só troca a coluna', () => {
    const m = moverParaColuna(cartao({ status: 'todo', coluna_id: 'c-novo' }), col('c-novo2', 'todo', 5));
    expect(m).toMatchObject({ coluna_id: 'c-novo2', status: 'todo' });
  });
});
