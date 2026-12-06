import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * Histórico de metas (`goals_configuration_history`). O alvo aqui é o contrato da
 * leitura: tabela certa, embed do autor pela FK (`changed_by` é `profiles.id`, não
 * `auth.uid()`), filtro pelo perfil, versão mais nova primeiro e teto de linhas.
 *
 * O stub registra o que o hook pediu — select, filtros, ordem e limite — então
 * trocar a coluna de ordenação ou perder o `.eq('profile_id', …)` fica vermelho.
 */
const h = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  error: null as { message: string } | null,
  calls: [] as Array<{
    table: string;
    select?: string;
    filters: Array<{ op: string; col: string; val: unknown }>;
    order?: { col: string; opts?: unknown };
    limit?: number;
  }>,
}));

vi.mock('@/integrations/supabase/client', () => {
  const builder = (table: string) => {
    const call = { table, filters: [] as Array<{ op: string; col: string; val: unknown }> } as
      (typeof h.calls)[number];
    h.calls.push(call);
    const api: Record<string, unknown> = {
      select: (cols: string) => { call.select = cols; return api; },
      eq: (col: string, val: unknown) => { call.filters.push({ op: 'eq', col, val }); return api; },
      order: (col: string, opts?: unknown) => { call.order = { col, opts }; return api; },
      limit: (n: number) => {
        call.limit = n;
        return Promise.resolve({ data: h.error ? null : h.rows, error: h.error });
      },
    };
    return api;
  };
  return { supabase: { from: (table: string) => builder(table) } };
});

import { useGoalsHistory, GOALS_HISTORY_LIMIT } from '@/hooks/analytics/useGoalsHistory';

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const LINHA = {
  id: 'h-1',
  goal_type: 'messages_sent',
  daily_target: 60,
  weekly_target: 300,
  monthly_target: 1200,
  is_active: true,
  valid_from: '2026-12-01T10:00:00.000Z',
  valid_to: null,
};

describe('useGoalsHistory', () => {
  beforeEach(() => {
    h.rows = [];
    h.error = null;
    h.calls = [];
  });

  it('lê o histórico do perfil, com o autor pela FK, mais novo primeiro e com teto', async () => {
    h.rows = [{ ...LINHA, profiles: { name: 'Ana' } }];

    const { result } = renderHook(() => useGoalsHistory('p-1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const call = h.calls.find(c => c.table === 'goals_configuration_history');
    expect(call).toBeDefined();
    expect(call!.select).toContain('profiles!goals_configuration_history_changed_by_fkey(name)');
    expect(call!.filters).toEqual([{ op: 'eq', col: 'profile_id', val: 'p-1' }]);
    expect(call!.order).toEqual({ col: 'valid_from', opts: { ascending: false } });
    expect(call!.limit).toBe(GOALS_HISTORY_LIMIT);

    expect(result.current.data).toEqual([
      {
        id: 'h-1',
        goal_type: 'messages_sent',
        daily_target: 60,
        weekly_target: 300,
        monthly_target: 1200,
        is_active: true,
        valid_from: '2026-12-01T10:00:00.000Z',
        valid_to: null,
        author_name: 'Ana',
      },
    ]);
  });

  it('aceita o autor vindo como array (forma do embed nos tipos gerados)', async () => {
    h.rows = [{ ...LINHA, profiles: [{ name: 'Bruno' }] }];

    const { result } = renderHook(() => useGoalsHistory('p-1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.[0].author_name).toBe('Bruno');
  });

  it('autor escondido pela RLS vira nulo, nunca um nome inventado', async () => {
    h.rows = [{ ...LINHA, profiles: null }];

    const { result } = renderHook(() => useGoalsHistory('p-1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.[0].author_name).toBeNull();
  });

  it('erro da leitura sobe em vez de devolver lista vazia', async () => {
    h.error = { message: 'permission denied for table goals_configuration_history' };

    const { result } = renderHook(() => useGoalsHistory('p-1'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.data).toBeUndefined();
  });

  it('sem perfil não consulta o banco', async () => {
    const { result } = renderHook(() => useGoalsHistory(undefined), { wrapper });

    await waitFor(() => expect(result.current.fetchStatus).toBe('idle'));
    expect(h.calls).toHaveLength(0);
  });
});
