import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const insert = vi.fn();
const update = vi.fn();
const del = vi.fn();
const from = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (...a: unknown[]) => from(...(a as [string])) },
}));

import {
  useCreateDeal, useCloseDeal, useUpdateDeal, useDeleteDeal, useRescheduleDeal,
} from '../useDealMutations';

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
}

function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

/** Encadeamento mínimo do supabase-js para o teste. */
function mockChain() {
  const chain = {
    insert,
    update,
    delete: del,
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    single: vi.fn(async () => ({ data: { id: 'deal-1', title: 'X', value: 10, status: 'open', stage_id: null, expected_close_date: null, updated_at: null }, error: null })),
  };
  insert.mockImplementation(() => ({ select: () => ({ single: async () => ({ data: { id: 'deal-1', title: 'X', value: 10, status: 'open', stage_id: null, expected_close_date: null, updated_at: null }, error: null }) }) }));
  update.mockImplementation(() => ({ eq: async () => ({ error: null }) }));
  del.mockImplementation(() => ({ eq: async () => ({ error: null }) }));
  return chain;
}

beforeEach(() => {
  insert.mockReset();
  update.mockReset();
  del.mockReset();
  from.mockReset();
  from.mockImplementation(() => mockChain());
});

describe('useDealMutations — CRM interno substitui o Bitrix', () => {
  it('cria negócio com status open e registra atividade deal_created', async () => {
    const client = makeClient();
    const { result } = renderHook(() => useCreateDeal('contact-1'), { wrapper: wrapper(client) });

    await result.current.mutateAsync({ title: '500 canecas', value: 1500, stageId: 'stage-1' });

    expect(from).toHaveBeenCalledWith('sales_deals');
    const payload = insert.mock.calls[0][0];
    expect(payload).toMatchObject({
      title: '500 canecas',
      value: 1500,
      contact_id: 'contact-1',
      stage_id: 'stage-1',
      status: 'open',
    });
    const activityPayload = insert.mock.calls[1][0];
    expect(activityPayload).toMatchObject({ deal_id: 'deal-1', activity_type: 'deal_created' });
  });

  it('rejeita negócio sem título (não grava nada)', async () => {
    const client = makeClient();
    const { result } = renderHook(() => useCreateDeal('contact-1'), { wrapper: wrapper(client) });

    await expect(result.current.mutateAsync({ title: '   ' })).rejects.toThrow(/obrigat/i);
    expect(insert).not.toHaveBeenCalled();
  });

  it('rejeita valor negativo', async () => {
    const client = makeClient();
    const { result } = renderHook(() => useCreateDeal('contact-1'), { wrapper: wrapper(client) });

    await expect(result.current.mutateAsync({ title: 'Ok', value: -1 })).rejects.toThrow(/negativo/i);
    expect(insert).not.toHaveBeenCalled();
  });

  it('fecha como ganho gravando won_at e atividade deal_won', async () => {
    const client = makeClient();
    const { result } = renderHook(() => useCloseDeal('contact-1'), { wrapper: wrapper(client) });

    await result.current.mutateAsync({ dealId: 'deal-1', outcome: 'won', value: 2000 });

    const patch = update.mock.calls[0][0] as Record<string, unknown>;
    expect(patch).toMatchObject({ status: 'won', value: 2000, lost_reason: null });
    expect(typeof patch.won_at).toBe('string');
    const activity = insert.mock.calls[0][0] as Record<string, unknown>;
    expect(activity.activity_type).toBe('deal_won');
  });

  it('fecha como perdido exigindo motivo', async () => {
    const client = makeClient();
    const { result } = renderHook(() => useCloseDeal('contact-1'), { wrapper: wrapper(client) });

    await expect(result.current.mutateAsync({ dealId: 'deal-1', outcome: 'lost' })).rejects.toThrow(/motivo/i);
    expect(update).not.toHaveBeenCalled();

    await result.current.mutateAsync({ dealId: 'deal-1', outcome: 'lost', lostReason: 'Preço alto' });
    expect(update.mock.calls[0][0]).toMatchObject({ status: 'lost', lost_reason: 'Preço alto' });
  });

  it('atualiza os campos informados', async () => {
    const client = makeClient();
    const { result } = renderHook(() => useUpdateDeal('contact-1'), { wrapper: wrapper(client) });

    await result.current.mutateAsync({ dealId: 'deal-1', title: 'Novo título', value: 99 });
    expect(update).toHaveBeenCalledWith({ title: 'Novo título', value: 99 });
  });

  it('reagenda e exclui o negócio', async () => {
    const client = makeClient();
    const { result } = renderHook(() => useRescheduleDeal('contact-1'), { wrapper: wrapper(client) });
    await result.current.mutateAsync({ dealId: 'deal-1', expectedCloseDate: '2026-12-31' });
    expect(update).toHaveBeenCalledWith({ expected_close_date: '2026-12-31' });

    const delHook = renderHook(() => useDeleteDeal('contact-1'), { wrapper: wrapper(client) });
    await delHook.result.current.mutateAsync('deal-1');
    expect(del).toHaveBeenCalled();
    await waitFor(() => expect(delHook.result.current.isSuccess).toBe(true));
  });
});