import { describe, it, expect, vi, afterAll } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { appDayKey, appDayKeyLabel, appDayStart, appShiftDayKey } from '@/lib/localDay';

/**
 * DASH-008 — a série diária do `useAIStats` usa o dia de São Paulo, não o do navegador.
 * Processo em UTC de propósito: uma análise às 22:00 de SP (01:00Z do dia seguinte) tem de
 * cair no balde do dia de SP, não no dia UTC.
 */
const TZ_ORIGINAL = process.env.TZ;
process.env.TZ = 'UTC';
afterAll(() => {
  if (TZ_ORIGINAL === undefined) delete process.env.TZ;
  else process.env.TZ = TZ_ORIGINAL;
});

const h = vi.hoisted(() => ({ analyses: [] as Array<Record<string, unknown>>, chamadas: 0 }));

vi.mock('@/integrations/supabase/client', () => {
  const builder = (table: string) => {
    const primeiraLeitura = table === 'conversation_analyses' && h.chamadas++ === 0;
    const b: Record<string, unknown> = {};
    // DASH-033 (main): `fetchAllRows` pagina com `.range`; sem ele a query lanca e o teste
    // nunca chega a conferir os baldes.
    for (const m of ['select', 'eq', 'gte', 'lt', 'not', 'order', 'limit', 'range']) b[m] = () => b;
    b.then = (resolve: (v: unknown) => unknown) =>
      Promise.resolve({ data: primeiraLeitura ? h.analyses : [], count: 0, error: null }).then(resolve);
    return b;
  };
  // DASH-073 (main): useAIStats tambem le os alertas por RPC; sem o duble a query
  // inteira falha e `isSuccess` nunca fica true.
  return {
    supabase: {
      from: (table: string) => builder(table),
      rpc: () => Promise.resolve({ data: [], error: null }),
    },
  };
});

import { useAIStats } from '@/hooks/analytics/useAIStats';

describe('useAIStats — baldes diários no fuso de SP', () => {
  it('análise às 22:00 de SP de ontem cai no balde de ontem, com rótulo do dia de SP', async () => {
    const hojeKey = appDayKey(new Date());
    // 22:00 de ontem em SP = 2h antes do início de hoje em SP (01:00Z de hoje em UTC).
    const created_at = new Date(appDayStart(0).getTime() - 2 * 3_600_000).toISOString();
    h.analyses = [{ sentiment: 'positivo', sentiment_score: 80, created_at }];
    h.chamadas = 0;

    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const Wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useAIStats(7), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const serie = result.current.data?.sentimentTrend ?? [];
    expect(serie).toHaveLength(7);
    expect(serie[6].date).toBe(appDayKeyLabel(hojeKey));
    expect(serie[5].date).toBe(appDayKeyLabel(appShiftDayKey(hojeKey, -1)));
    expect(serie[5].positive).toBe(1);
    expect(serie[6].positive).toBe(0);
  });
});
