import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const mockFrom = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), debug: vi.fn(), info: vi.fn() },
  getLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));

import { useQueuesComparison } from '@/hooks/business/useQueuesComparison';

const dateRange = {
  from: new Date('2024-01-01'),
  to: new Date('2024-01-31'),
};

/** Consulta de contagem (`head: true`): aceita os filtros e responde só com `count`. */
function contagem(total: (filtros: { soAtribuidos: boolean }) => number, error: unknown = null) {
  const filtros = { soAtribuidos: false };
  const node: Record<string, unknown> = {};
  for (const metodo of ['select', 'eq', 'gte', 'lte']) node[metodo] = () => node;
  node.not = () => { filtros.soAtribuidos = true; return node; };
  node.then = (ok: (r: unknown) => unknown) =>
    Promise.resolve({ data: null, count: error ? null : total(filtros), error }).then(ok);
  return node;
}

describe('useQueuesComparison', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockImplementation((table: string) => {
      if (table === 'queues') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              data: [
                { id: 'q1', name: 'Suporte', color: '#3B82F6' },
                { id: 'q2', name: 'Vendas', color: '#10B981' },
              ],
              error: null,
            }),
          }),
        };
      }
      if (table === 'contacts') return contagem((filtros) => (filtros.soAtribuidos ? 4000 : 4603));
      if (table === 'queue_members') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              data: [
                { queue_id: 'q1', profile_id: 'p1' },
                { queue_id: 'q2', profile_id: 'p2' },
              ],
              error: null,
            }),
          }),
        };
      }
      if (table === 'messages') return contagem(() => 35177);
      return { select: vi.fn().mockResolvedValue({ data: [], error: null }) };
    });
  });

  it('fetches and compares queues', async () => {
    const { result } = renderHook(() => useQueuesComparison(dateRange));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe(false);
    // Acima de 1.000 linhas: o total vem da contagem do banco, sem corte de página.
    expect(result.current.queuesPerformance[0]).toMatchObject({
      totalContacts: 4603, assignedContacts: 4000, waitingContacts: 603,
      totalMessages: 35177, avgMessagesPerContact: 7.6, agentsCount: 1,
    });
  });

  it('handles empty queues', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'queues') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        };
      }
      return { select: vi.fn().mockResolvedValue({ data: [], error: null }) };
    });

    const { result } = renderHook(() => useQueuesComparison(dateRange));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.queuesPerformance).toEqual([]);
  });

  it('handles fetch error gracefully', async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockRejectedValue(new Error('DB error')),
      }),
    });

    const { result } = renderHook(() => useQueuesComparison(dateRange));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe(true);
  });

  it('initializes with loading true', () => {
    const { result } = renderHook(() => useQueuesComparison(dateRange));
    expect(result.current.loading).toBe(true);
  });
});
