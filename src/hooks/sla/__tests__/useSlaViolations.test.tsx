import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const mockFrom = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (...args: unknown[]) => mockFrom(...args) },
}));

import { useSlaViolations, SLA_ESCALATION_LABELS, SLA_VIOLATION_TYPE_LABELS } from '../useSlaViolations';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** Cadeia do PostgREST: cada método devolve o próprio builder até o `then`. */
function builder(resultado: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  for (const m of ['select', 'is', 'order', 'limit', 'in', 'eq']) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => unknown) => Promise.resolve(resultado).then(resolve);
  return chain;
}

const LINHA = {
  id: 'v1',
  contact_id: 'c1',
  queue_id: 'q1',
  assigned_to: 'a1',
  violation_type: 'first_response',
  escalation_pct: 200,
  target_minutes: 10,
  elapsed_minutes: 25,
  detected_at: '2026-11-29T10:00:00.000Z',
  notified_at: '2026-11-29T10:05:00.000Z',
};

describe('useSlaViolations', () => {
  beforeEach(() => mockFrom.mockReset());

  it('monta a lista com nomes de contato, fila e agente', async () => {
    mockFrom.mockImplementation((tabela: string) => {
      if (tabela === 'sla_violations') return builder({ data: [LINHA], error: null });
      if (tabela === 'contacts') return builder({ data: [{ id: 'c1', name: 'Ana', phone: '5511' }], error: null });
      if (tabela === 'queues') return builder({ data: [{ id: 'q1', name: 'Suporte' }], error: null });
      if (tabela === 'profiles') return builder({ data: [{ id: 'a1', name: 'Bruno' }], error: null });
      return builder({ data: [], error: null });
    });

    const { result } = renderHook(() => useSlaViolations(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toHaveLength(1);
    expect(result.current.data?.[0]).toMatchObject({
      contactName: 'Ana',
      queueName: 'Suporte',
      assignedName: 'Bruno',
      violationType: 'first_response',
      escalationPct: 200,
      notifiedAt: '2026-11-29T10:05:00.000Z',
    });
  });

  it('linha ainda sem aviso chega com notifiedAt nulo (não inventa horário)', async () => {
    mockFrom.mockImplementation((tabela: string) => {
      if (tabela === 'sla_violations') return builder({ data: [{ ...LINHA, notified_at: null }], error: null });
      if (tabela === 'contacts') return builder({ data: [{ id: 'c1', name: 'Ana', phone: null }], error: null });
      return builder({ data: [], error: null });
    });

    const { result } = renderHook(() => useSlaViolations(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.[0].notifiedAt).toBeNull();
  });

  it('descarta linha com faixa fora de 150/200/300 (nunca inventa selo)', async () => {
    mockFrom.mockImplementation((tabela: string) => {
      if (tabela === 'sla_violations') {
        return builder({ data: [{ ...LINHA, escalation_pct: 175 }, LINHA], error: null });
      }
      if (tabela === 'contacts') return builder({ data: [{ id: 'c1', name: 'Ana', phone: null }], error: null });
      return builder({ data: [], error: null });
    });

    const { result } = renderHook(() => useSlaViolations(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data?.[0].escalationPct).toBe(200);
  });

  it('erro do banco vira estado de erro (a tela não mostra lista vazia como se estivesse tudo bem)', async () => {
    mockFrom.mockImplementation(() => builder({ data: null, error: { message: 'boom' } }));
    const { result } = renderHook(() => useSlaViolations(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it('rótulos das faixas e tipos existem para todo valor aceito', () => {
    expect(SLA_ESCALATION_LABELS[150]).toBeTruthy();
    expect(SLA_ESCALATION_LABELS[200]).toBeTruthy();
    expect(SLA_ESCALATION_LABELS[300]).toBeTruthy();
    expect(SLA_VIOLATION_TYPE_LABELS.first_response).toBeTruthy();
    expect(SLA_VIOLATION_TYPE_LABELS.resolution).toBeTruthy();
  });
});
