import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

/**
 * Funil do CSAT (L-12): uma contagem exata por status, no período, sem somar linhas no
 * cliente. `sent` = enviados + respondidos; a taxa de resposta é responded / sent.
 */
const mocks = vi.hoisted(() => {
  const contagens: Record<string, number> = {};
  const erros: Record<string, { message: string } | null> = {};
  const filtros: Array<{ status: string; desde: string }> = [];
  const from = vi.fn(() => {
    let status = '';
    const q = {
      select: () => q,
      eq: (_coluna: string, valor: string) => {
        status = valor;
        return q;
      },
      gte: (_coluna: string, desde: string) => {
        filtros.push({ status, desde });
        return Promise.resolve({ count: contagens[status] ?? 0, error: erros[status] ?? null });
      },
    };
    return q;
  });
  return { from, contagens, erros, filtros };
});

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from } }));

import { csatPeriodStart, useCSATDispatchStats } from '../useCSATDispatchStats';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useCSATDispatchStats', () => {
  beforeEach(() => {
    for (const k of Object.keys(mocks.contagens)) delete mocks.contagens[k];
    for (const k of Object.keys(mocks.erros)) delete mocks.erros[k];
    mocks.filtros.length = 0;
  });

  it('monta o funil e a taxa de resposta a partir das contagens por status', async () => {
    Object.assign(mocks.contagens, { scheduled: 3, sent: 30, responded: 10, failed: 2 });
    const { result } = renderHook(() => useCSATDispatchStats('month'), { wrapper });

    await waitFor(() => expect(result.current.funnel).not.toBeNull());
    expect(result.current.funnel).toEqual({
      scheduled: 3,
      sent: 40,
      responded: 10,
      failed: 2,
      responseRate: 25,
    });
    expect(result.current.isError).toBe(false);
  });

  it('consulta os quatro status com o mesmo início de período', async () => {
    const { result } = renderHook(() => useCSATDispatchStats('week'), { wrapper });
    await waitFor(() => expect(result.current.funnel).not.toBeNull());

    expect(mocks.filtros.map((f) => f.status).sort()).toEqual(['failed', 'responded', 'scheduled', 'sent']);
    expect(new Set(mocks.filtros.map((f) => f.desde)).size).toBe(1);
  });

  it('sem nenhum envio a taxa é nula (nunca 0%)', async () => {
    Object.assign(mocks.contagens, { scheduled: 5 });
    const { result } = renderHook(() => useCSATDispatchStats('today'), { wrapper });

    await waitFor(() => expect(result.current.funnel).not.toBeNull());
    expect(result.current.funnel?.sent).toBe(0);
    expect(result.current.funnel?.responseRate).toBeNull();
  });

  it('erro de leitura vira isError e não passa como funil vazio', async () => {
    mocks.erros.sent = { message: 'permission denied' };
    const { result } = renderHook(() => useCSATDispatchStats('month'), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.funnel).toBeNull();
  });
});

describe('csatPeriodStart', () => {
  const agora = new Date(2026, 11, 9, 15, 30, 0);

  it('today começa à meia-noite local', () => {
    expect(new Date(csatPeriodStart('today', agora))).toEqual(new Date(2026, 11, 9, 0, 0, 0));
  });

  it('week volta 7 dias', () => {
    expect(new Date(csatPeriodStart('week', agora))).toEqual(new Date(2026, 11, 2, 15, 30, 0));
  });

  it('month volta 1 mês', () => {
    expect(new Date(csatPeriodStart('month', agora))).toEqual(new Date(2026, 10, 9, 15, 30, 0));
  });
});
