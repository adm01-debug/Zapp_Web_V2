import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SENTIMENT_CLASSES } from '@/lib/sentiment-classes';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  select: vi.fn(),
  gte: vi.fn(),
  range: vi.fn(),
  linhas: [] as Array<Record<string, unknown>>,
  erroNaPagina: null as null | { pagina: number; message: string },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (...args: unknown[]) => mocks.from(...args) },
}));

import { useAIInsights } from '../useRecentAnalyses';

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.linhas = [];
  mocks.erroNaPagina = null;
  // Builder encadeável: select → gte → order → order → range (resolve a página pedida).
  const construtor = {
    order: () => construtor,
    range: (from: number, to: number) => {
      mocks.range(from, to);
      if (mocks.erroNaPagina && from / 1000 === mocks.erroNaPagina.pagina) {
        return Promise.resolve({ data: null, error: { message: mocks.erroNaPagina.message } });
      }
      return Promise.resolve({ data: mocks.linhas.slice(from, to + 1), error: null });
    },
  };
  mocks.from.mockReturnValue({ select: mocks.select });
  mocks.select.mockReturnValue({ gte: mocks.gte });
  mocks.gte.mockReturnValue(construtor);
});

describe('useAIInsights — classes canônicas de sentimento', () => {
  it('expõe as três classes possíveis e agrega critico como negativo sem contar desconhecido', async () => {
    mocks.linhas = [
      { sentiment: 'critico', sentiment_score: 10, department: 'Suporte' },
      { sentiment: 'fora-do-vocabulario', sentiment_score: 20, department: 'Vendas' },
      { sentiment: 'positivo', sentiment_score: 90, department: 'Vendas' },
    ];

    const { result } = renderHook(() => useAIInsights('24h'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(SENTIMENT_CLASSES).toEqual(['positivo', 'neutro', 'negativo']);
    expect(result.current.data).toMatchObject({
      total: 3,
      negativePct: 33,
      topNegativeDepartment: 'Suporte',
    });
  });
});

describe('useAIInsights — leitura paginada (DASH-033)', () => {
  it('com 1.300 análises no período o total e o percentual usam as 1.300', async () => {
    mocks.linhas = Array.from({ length: 1300 }, (_, i) => ({
      sentiment: i < 260 ? 'negativo' : 'positivo',
      sentiment_score: 50,
      department: 'Suporte',
    }));

    const { result } = renderHook(() => useAIInsights('30d'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.total).toBe(1300);
    expect(result.current.data?.negativePct).toBe(20);
    expect(mocks.range).toHaveBeenCalledTimes(2);
    expect(mocks.range).toHaveBeenNthCalledWith(2, 1000, 1999);
  });

  it('erro numa página vira erro da consulta, não um total parcial', async () => {
    mocks.linhas = Array.from({ length: 1300 }, () => ({ sentiment: 'positivo', sentiment_score: 50, department: null }));
    mocks.erroNaPagina = { pagina: 1, message: 'timeout' };

    const { result } = renderHook(() => useAIInsights('7d'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});
