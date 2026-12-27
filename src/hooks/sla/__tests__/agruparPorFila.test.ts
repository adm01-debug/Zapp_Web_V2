import { describe, expect, it } from 'vitest';
import { agruparPorFila, SEM_FILA, FILA_REMOVIDA, FILA_SEM_NOME } from '../useSLAByQueue';

const filas = [
  { id: 'fila-comercial', name: 'Comercial', color: '#22c55e' },
  { id: 'fila-suporte', name: 'Suporte', color: '#3b82f6' },
];

describe('agruparPorFila (DASH-022 eixo fila)', () => {
  it('soma as linhas dos vários agentes da mesma fila e calcula a taxa sobre as avaliadas', () => {
    const [comercial] = agruparPorFila(
      [
        { agent_id: 'a1', queue_id: 'fila-comercial', evaluated: 10, on_time: 8, breached: 2, pending: 1 },
        { agent_id: 'a2', queue_id: 'fila-comercial', evaluated: 10, on_time: 6, breached: 4, pending: 3 },
      ],
      filas,
    );

    expect(comercial).toMatchObject({
      queueId: 'fila-comercial',
      queueName: 'Comercial',
      queueColor: '#22c55e',
      evaluated: 20,
      onTime: 14,
      breached: 6,
      pending: 4,
      hasSample: true,
    });
    // 14/20 = 70% ? a pendente não entra no denominador.
    expect(comercial.rate).toBe(70);
  });

  it('separa a conversa sem fila e a fila que não existe mais', () => {
    const rows = agruparPorFila(
      [
        { queue_id: null, evaluated: 3, on_time: 2, breached: 1, pending: 0 },
        { queue_id: 'fila-apagada', evaluated: 2, on_time: 1, breached: 1, pending: 0 },
      ],
      filas,
    );

    expect(rows.map((r) => r.queueName).sort()).toEqual([FILA_REMOVIDA, SEM_FILA].sort());
    expect(rows.find((r) => r.queueName === SEM_FILA)?.queueId).toBeNull();
  });

  it('fila sem desfecho fica sem amostra e com taxa zero (não inventa 100%)', () => {
    const [suporte] = agruparPorFila(
      [{ queue_id: 'fila-suporte', evaluated: 0, on_time: 0, breached: 0, pending: 5 }],
      filas,
    );

    expect(suporte.hasSample).toBe(false);
    expect(suporte.rate).toBe(0);
    expect(suporte.pending).toBe(5);
  });

  it('descarta combinações sem nenhuma conversa e ordena por taxa', () => {
    const rows = agruparPorFila(
      [
        { queue_id: 'fila-suporte', evaluated: 4, on_time: 1, breached: 3, pending: 0 },
        { queue_id: 'fila-comercial', evaluated: 4, on_time: 4, breached: 0, pending: 0 },
        { queue_id: 'fila-comercial', evaluated: 0, on_time: 0, breached: 0, pending: 0 },
      ],
      filas,
    );

    expect(rows.map((r) => r.queueName)).toEqual(['Comercial', 'Suporte']);
    expect(rows[0].rate).toBe(100);
    expect(rows[1].rate).toBe(25);
  });

  it('sem linhas devolve lista vazia', () => {
    expect(agruparPorFila(null, null)).toEqual([]);
  });

  it('sem conseguir ler os nomes, não afirma que a fila foi removida', () => {
    const [linha] = agruparPorFila([{ agent_id: 'a1', queue_id: 'f9', evaluated: 1, on_time: 1, breached: 0, pending: 0 }], null);
    expect(linha.queueName).toBe(FILA_SEM_NOME);
  });
});
