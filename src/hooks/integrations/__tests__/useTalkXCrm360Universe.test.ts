import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTalkXCrm360Universe } from '../useTalkXCrm360Universe';

const h = vi.hoisted(() => ({ rpc: vi.fn(), inFn: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (...a: unknown[]) => h.rpc(...a),
    from: () => ({ select: () => ({ in: (...a: unknown[]) => h.inFn(...a) }) }),
  },
}));

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client: qc }, children);
}

const row = (id: string) => ({ id, name: `Nome ${id}`, phone: '5511999990000', company: null });

describe('useTalkXCrm360Universe', () => {
  beforeEach(() => {
    h.rpc.mockReset();
    h.inFn.mockReset();
  });

  it('não consulta enquanto desabilitado', () => {
    renderHook(() => useTalkXCrm360Universe(false), { wrapper });
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('pagina por next_after e preserva a ordem dos ids do RPC', async () => {
    h.rpc
      .mockResolvedValueOnce({ data: { ids: ['b', 'a'], has_more: true, next_after: 'a' }, error: null })
      .mockResolvedValueOnce({ data: { ids: ['c'], has_more: false, next_after: null }, error: null });
    // O PostgREST devolve fora de ordem: a ordem do RPC é que vale.
    h.inFn
      .mockResolvedValueOnce({ data: [row('a'), row('b')], error: null })
      .mockResolvedValueOnce({ data: [row('c')], error: null });

    const { result } = renderHook(() => useTalkXCrm360Universe(true), { wrapper });
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(1));

    expect(h.rpc).toHaveBeenNthCalledWith(1, 'talkx_crm360_contact_ids', { p_limit: 25 });
    expect(result.current.data?.pages[0].contacts.map((c) => c.id)).toEqual(['b', 'a']);
    expect(result.current.hasNextPage).toBe(true);

    await act(async () => { await result.current.fetchNextPage(); });
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));

    expect(h.rpc).toHaveBeenNthCalledWith(2, 'talkx_crm360_contact_ids', { p_limit: 25, p_after: 'a' });
    expect(result.current.data?.pages[1].contacts.map((c) => c.id)).toEqual(['c']);
    expect(result.current.hasNextPage).toBe(false);
  });

  it('página vazia não consulta contacts', async () => {
    h.rpc.mockResolvedValueOnce({ data: { ids: [], has_more: false, next_after: null }, error: null });
    const { result } = renderHook(() => useTalkXCrm360Universe(true), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.pages[0].contacts).toEqual([]);
    expect(h.inFn).not.toHaveBeenCalled();
  });

  it('42501 chega como erro com code preservado e sem retry', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'forbidden', code: '42501' } });
    const { result } = renderHook(() => useTalkXCrm360Universe(true), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect((result.current.error as { code?: string }).code).toBe('42501');
    expect(h.rpc).toHaveBeenCalledTimes(1);
  });
});
