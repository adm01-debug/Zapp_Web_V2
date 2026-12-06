import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

/**
 * `contacts_stats_series` existia no banco sem nenhum chamador. Este teste trava:
 *  1) a RPC é chamada pelo nome, com `p_include_legacy` como a tela pediu;
 *  2) a resposta `jsonb` vira o formato da tela;
 *  3) `jsonb_agg` nulo (nenhuma linha) vira série vazia, não `[0]`;
 *  4) falha de leitura não vira base vazia.
 */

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

import { useContactsStatsSeries, mapContactsStatsSeries } from '../useContactsStatsSeries';
import { ACCESS_DENIED_MESSAGE } from '@/lib/rlsError';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** Resposta real de produção em 06/12/2026, somente leitura, sem legados. */
const PRODUCAO = {
  empresas_distinct: 1,
  series_novos_daily_30: [0, 0, 186, 490, 187, 94, 175],
  series_total_cumulative_12w: [2125, 2504, 2509, 2511, 2515, 2515, 2703, 2728, 2728, 3404, 3684, 3860],
  series_empresas_cumulative_12w: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  series_fornecedores_weekly_12: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

beforeEach(() => {
  db.rpcCalls = [];
  db.result = { data: null, error: null };
});

describe('useContactsStatsSeries', () => {
  it('chama a RPC com o recorte pedido pela tela', async () => {
    db.result = { data: PRODUCAO, error: null };
    const { result } = renderHook(() => useContactsStatsSeries(false), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(db.rpcCalls).toHaveLength(1);
    expect(db.rpcCalls[0].name).toBe('contacts_stats_series');
    expect(db.rpcCalls[0].args).toEqual({ p_include_legacy: false });
  });

  it('incluir legados muda o argumento da RPC', async () => {
    db.result = { data: PRODUCAO, error: null };
    const { result } = renderHook(() => useContactsStatsSeries(true), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(db.rpcCalls[0].args).toEqual({ p_include_legacy: true });
  });

  it('entrega as séries de produção no formato da tela', async () => {
    db.result = { data: PRODUCAO, error: null };
    const { result } = renderHook(() => useContactsStatsSeries(false), { wrapper });
    await waitFor(() => expect(result.current.series).not.toBeNull());

    expect(result.current.series).toEqual({
      empresasDistintas: 1,
      novosPorBloco30d: [0, 0, 186, 490, 187, 94, 175],
      totalAcumulado12s: [2125, 2504, 2509, 2511, 2515, 2515, 2703, 2728, 2728, 3404, 3684, 3860],
      empresasAcumulado12s: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      fornecedoresPorSemana12: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    });
    expect(result.current.isError).toBe(false);
  });

  it('falha de leitura não entrega base vazia', async () => {
    db.result = { data: null, error: { code: '42501', message: 'insufficient_privilege' } };
    const { result } = renderHook(() => useContactsStatsSeries(false), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.erro).toBe(ACCESS_DENIED_MESSAGE);
    expect(result.current.series).toBeNull();
  });
});

describe('mapContactsStatsSeries', () => {
  it('jsonb_agg nulo vira série vazia, nunca [0]', () => {
    expect(
      mapContactsStatsSeries({ empresas_distinct: 0, series_novos_daily_30: null }),
    ).toEqual({
      empresasDistintas: 0,
      novosPorBloco30d: [],
      totalAcumulado12s: [],
      empresasAcumulado12s: [],
      fornecedoresPorSemana12: [],
    });
  });

  it('número em texto vira número e valor sujo não vira NaN', () => {
    expect(
      mapContactsStatsSeries({ empresas_distinct: '37', series_total_cumulative_12w: ['10', 'abc', 12] }),
    ).toMatchObject({ empresasDistintas: 37, totalAcumulado12s: [10, 0, 12] });
    expect(mapContactsStatsSeries(null).empresasDistintas).toBe(0);
  });
});
