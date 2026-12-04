// DASH-043 — o ponto do histórico carrega a contagem DO MINUTO que ele fecha.
//
// O bug: o contador era lido DENTRO do updater do setState e zerado logo em seguida.
// O updater roda depois, quando o minuto seguinte já pode ter recebido mensagens —
// então o ponto saía com o valor do minuto errado (ou zerado).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';

type RealtimePayload = { new: Record<string, unknown>; old?: Record<string, unknown> };

const handlersRealtime: Array<{
  table: string;
  event: string;
  handler: (payload: RealtimePayload) => void;
}> = [];

const mockChannel = vi.fn((_topic: string) => {
  const instance = {
    on: vi.fn(
      (_tipo: string, filtro: { event: string; table: string }, handler: (p: RealtimePayload) => void) => {
        handlersRealtime.push({ table: filtro.table, event: filtro.event, handler });
        return instance;
      }
    ),
    subscribe: vi.fn((callback?: (status: string) => void) => {
      callback?.('SUBSCRIBED');
      return instance;
    }),
  };
  return instance;
});

function emitirInsertMensagem(id: string) {
  for (const h of handlersRealtime.filter(h => h.table === 'messages' && h.event === 'INSERT')) {
    h.handler({ new: { id, agent_id: null, sender: 'agent', is_read: true } });
  }
}

function makeBuilder() {
  const builder: Record<string, unknown> = {};
  for (const metodo of ['select', 'gte', 'lt', 'eq', 'not', 'limit', 'order', 'in', 'neq', 'is']) {
    builder[metodo] = () => builder;
  }
  builder.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
    Promise.resolve({ count: 0, data: [], error: null }).then(resolve, reject);
  return builder;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => makeBuilder(),
    channel: (topic: string) => mockChannel(topic),
    removeChannel: vi.fn(),
  },
}));

vi.mock('@/lib/logger', () => ({
  getLogger: () => ({ error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() }),
  log: { error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() },
  logger: { error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() },
  createLogger: () => ({ error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() }),
}));

import { useRealtimeDashboard } from '@/hooks/analytics/useRealtimeDashboard';

describe('useRealtimeDashboard — delta do minuto (DASH-043)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    handlersRealtime.length = 0;
  });
  afterEach(() => vi.useRealTimers());

  it('o histórico guarda a contagem do minuto que acabou, não a do minuto seguinte', async () => {
    const { result } = renderHook(() => useRealtimeDashboard());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    // Duas chegadas no minuto corrente.
    act(() => {
      emitirInsertMensagem('m1');
      emitirInsertMensagem('m2');
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    // Fecha o minuto.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000);
    });

    const pontos = result.current.metricsHistory;
    expect(pontos.length).toBeGreaterThan(0);
    expect(pontos[pontos.length - 1].messagesPerMinute).toBe(2);

    // Minuto seguinte sem mensagem: o novo ponto é 0 — a contagem anterior não vaza.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000);
    });
    const depois = result.current.metricsHistory;
    expect(depois[depois.length - 1].messagesPerMinute).toBe(0);
    expect(result.current.messagesPerMinute).toBe(0);
  });
});
