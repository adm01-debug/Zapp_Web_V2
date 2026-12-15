/**
 * `inbox_wait_summary` existia no banco sem nenhuma tela chamando. Este teste trava o
 * contrato do hook que a tela de Filas usa:
 *  1) chama a RPC pelo nome, sem argumento (a função já filtra por visibilidade);
 *  2) separa o balde "sem fila" (queue_id nulo) das filas;
 *  3) `bigint` que chega como texto vira número; medida ausente fica `null` e NÃO vira 0;
 *  4) recusa do servidor devolve mensagem de acesso e zera os resumos — a tela não pode
 *     mostrar "ninguém em espera" quando não mediu nada.
 */
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  rpcCalls: [] as { name: string; args: unknown }[],
  result: { data: null as unknown, error: null as unknown },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: async (name: string, args?: unknown) => {
      db.rpcCalls.push({ name, args });
      return db.result;
    },
  },
}));

vi.mock('@/lib/logger', () => ({
  log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  getLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })),
}));

import { useInboxWaitSummary, mapWaitSummaryRows } from '../useInboxWaitSummary';
import { ACCESS_DENIED_MESSAGE } from '@/lib/rlsError';

beforeEach(() => {
  vi.clearAllMocks();
  db.rpcCalls = [];
  db.result = { data: null, error: null };
});

describe('useInboxWaitSummary', () => {
  it('chama a RPC inbox_wait_summary sem argumento', async () => {
    const { result } = renderHook(() => useInboxWaitSummary());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(db.rpcCalls).toHaveLength(1);
    expect(db.rpcCalls[0].name).toBe('inbox_wait_summary');
    expect(db.rpcCalls[0].args).toBeUndefined();
  });

  it('indexa por fila e guarda o balde sem fila separado', async () => {
    db.result = {
      data: [
        { queue_id: 'q1', waiting_count: 3, max_wait_seconds: 906487, avg_open_seconds: 1200 },
        { queue_id: null, waiting_count: 1, max_wait_seconds: 60, avg_open_seconds: 60 },
      ],
      error: null,
    };
    const { result } = renderHook(() => useInboxWaitSummary());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.porFila.q1).toEqual({
      queueId: 'q1', waitingCount: 3, maxWaitSeconds: 906487, avgOpenSeconds: 1200,
    });
    expect(result.current.semFila?.waitingCount).toBe(1);
    expect(result.current.erro).toBeNull();
  });

  it('recusa do servidor vira mensagem de acesso e nenhum resumo', async () => {
    db.result = { data: null, error: { code: '42501', message: 'permission denied for function inbox_wait_summary' } };
    const { result } = renderHook(() => useInboxWaitSummary());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.erro).toBe(ACCESS_DENIED_MESSAGE);
    expect(result.current.porFila).toEqual({});
    expect(result.current.semFila).toBeNull();
  });
});

describe('mapWaitSummaryRows', () => {
  it('bigint em texto vira número', () => {
    const { porFila } = mapWaitSummaryRows([
      { queue_id: 'q1', waiting_count: '2', max_wait_seconds: '906487', avg_open_seconds: '42' },
    ]);
    expect(porFila.q1).toEqual({ queueId: 'q1', waitingCount: 2, maxWaitSeconds: 906487, avgOpenSeconds: 42 });
  });

  it('medida ausente fica null (não vira 0) e a contagem ausente conta zero', () => {
    const { porFila } = mapWaitSummaryRows([
      { queue_id: 'q1', waiting_count: null, max_wait_seconds: null, avg_open_seconds: null },
    ]);
    expect(porFila.q1.maxWaitSeconds).toBeNull();
    expect(porFila.q1.avgOpenSeconds).toBeNull();
    expect(porFila.q1.waitingCount).toBe(0);
  });

  it('valor não numérico não contamina a tela', () => {
    const { porFila } = mapWaitSummaryRows([
      { queue_id: 'q1', waiting_count: 'abc', max_wait_seconds: 'xyz', avg_open_seconds: undefined as unknown as null },
    ]);
    expect(porFila.q1).toEqual({ queueId: 'q1', waitingCount: 0, maxWaitSeconds: null, avgOpenSeconds: null });
  });

  it('lista vazia não inventa fila nem balde', () => {
    expect(mapWaitSummaryRows([])).toEqual({ porFila: {}, semFila: null });
    expect(mapWaitSummaryRows(null)).toEqual({ porFila: {}, semFila: null });
  });
});
