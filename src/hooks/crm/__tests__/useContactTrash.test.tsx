/**
 * CT-086 -- lixeira de contatos.
 *
 * O defeito que esta entrega fecha: excluir contato era irreversivel pela UI (o banco so fazia
 * soft delete, e voltar exigia SQL manual). O teste cobra as duas metades do contrato:
 * a leitura pela RPC (`list_deleted_contacts`, porque a policy de SELECT esconde as linhas
 * apagadas) e a invalidacao depois de restaurar -- sem ela o contato volta ao banco e continua
 * fora da tela ate o proximo reload.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockRpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}));

import { useContactTrash } from '@/hooks/crm/useContactTrash';

let queryClient: QueryClient;

function wrapper({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

const LINHA = {
  id: 'c-1',
  name: 'Ana Souza',
  phone: '11999999999',
  email: null,
  contact_type: 'cliente',
  company: 'Promo',
  assigned_to: null,
  queue_id: null,
  avatar_url: null,
  deleted_at: '2026-12-01T10:00:00Z',
  deleted_by: null,
  deleted_by_name: null,
};

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  mockRpc.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('useContactTrash -- leitura da lixeira', () => {
  it('le pela RPC e manda busca vazia como null', async () => {
    mockRpc.mockResolvedValue({ data: [LINHA], error: null });
    const { result } = renderHook(() => useContactTrash(''), { wrapper });

    await waitFor(() => { expect(result.current.contacts).toHaveLength(1); });
    expect(mockRpc).toHaveBeenCalledWith('list_deleted_contacts', {
      p_search: null, p_limit: 200, p_offset: 0,
    });
  });

  it('manda a busca sem espacos nas pontas', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    renderHook(() => useContactTrash('  ana  '), { wrapper });

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('list_deleted_contacts', {
        p_search: 'ana', p_limit: 200, p_offset: 0,
      });
    });
  });
});

describe('useContactTrash -- restauracao', () => {
  it('um contato usa restore_contact e invalida contatos e lixeira', async () => {
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'list_deleted_contacts') return Promise.resolve({ data: [], error: null });
      return Promise.resolve({ data: 'c-1', error: null });
    });
    const invalidar = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useContactTrash(''), { wrapper });

    await act(async () => { await result.current.restore.mutateAsync(['c-1']); });

    expect(mockRpc).toHaveBeenCalledWith('restore_contact', { p_id: 'c-1' });
    const chaves = invalidar.mock.calls.map(([arg]) => JSON.stringify(arg?.queryKey));
    expect(chaves).toContain(JSON.stringify(['contacts-trash']));
    expect(chaves).toContain(JSON.stringify(['contacts']));
  });

  it('lote usa restore_contacts e devolve quantos voltaram', async () => {
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'list_deleted_contacts') return Promise.resolve({ data: [], error: null });
      return Promise.resolve({ data: 2, error: null });
    });
    const { result } = renderHook(() => useContactTrash(''), { wrapper });

    let devolvido = 0;
    await act(async () => { devolvido = await result.current.restore.mutateAsync(['c-1', 'c-2']); });

    expect(mockRpc).toHaveBeenCalledWith('restore_contacts', { p_ids: ['c-1', 'c-2'] });
    expect(devolvido).toBe(2);
  });

  it('erro do banco nao engole a falha', async () => {
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'list_deleted_contacts') return Promise.resolve({ data: [], error: null });
      return Promise.resolve({ data: null, error: { message: 'insufficient_privilege' } });
    });
    const { result } = renderHook(() => useContactTrash(''), { wrapper });

    await expect(act(async () => { await result.current.restore.mutateAsync(['c-1']); }))
      .rejects.toBeTruthy();
  });
});
