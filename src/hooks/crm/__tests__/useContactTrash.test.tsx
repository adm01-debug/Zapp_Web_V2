/**
 * CT-086/CT-087 — lixeira de contatos.
 *
 * O que este teste cobra: (a) a linha da RPC vira item de lixeira com os dias
 * restantes numéricos (o `total_count` não vaza para o item), e (b) restaurar
 * invalida a própria lixeira E os agregados da tela — sem isso o contato volta
 * ao banco mas continua fora da lista/KPIs até um reload.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockRpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}));

import {
  CHAVES_AFETADAS_POR_LIXEIRA,
  useContactTrash,
  useExpireContactTrash,
  useRestoreContacts,
} from '@/hooks/crm/useContactTrash';

let queryClient: QueryClient;

function wrapper({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

const LINHAS = [
  { id: 'a', name: 'Ana', phone: '1199', email: null, company: 'ACME', deleted_at: '2026-12-01T10:00:00Z', days_left: 18, total_count: 2 },
  { id: 'b', name: 'Bia', phone: null, email: 'b@x.com', company: null, deleted_at: '2026-11-20T10:00:00Z', days_left: 0, total_count: 2 },
];

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  mockRpc.mockReset();
});

describe('useContactTrash — leitura da lixeira', () => {
  it('mapeia a linha da RPC e separa o total do filtro', async () => {
    mockRpc.mockResolvedValue({ data: LINHAS, error: null });
    const { result } = renderHook(() => useContactTrash(''), { wrapper });

    await waitFor(() => expect(result.current.rows).toHaveLength(2));

    expect(mockRpc).toHaveBeenCalledWith('list_deleted_contacts', {
      p_search: undefined,
      p_limit: 30,
      p_offset: 0,
    });
    expect(result.current.total).toBe(2);
    expect(result.current.rows[0]).toEqual({
      id: 'a', name: 'Ana', phone: '1199', email: null, company: 'ACME',
      deleted_at: '2026-12-01T10:00:00Z', days_left: 18,
    });
    expect(result.current.rows[0]).not.toHaveProperty('total_count');
  });

  it('passa o termo de busca aparado para a RPC', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useContactTrash('  ana  '), { wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith('list_deleted_contacts', {
      p_search: 'ana',
      p_limit: 30,
      p_offset: 0,
    });
    expect(result.current.total).toBe(0);
  });
});

describe('useRestoreContacts — invalidação', () => {
  it('invalida a lixeira e os agregados de contatos', async () => {
    mockRpc.mockResolvedValue({ data: 1, error: null });
    const invalidar = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined as never);

    const { result } = renderHook(() => useRestoreContacts(), { wrapper });
    await result.current.mutateAsync(['a']);

    expect(mockRpc).toHaveBeenCalledWith('restore_contacts', { p_ids: ['a'] });
    const chaves = invalidar.mock.calls.map((c) => c[0]?.queryKey);
    for (const esperada of CHAVES_AFETADAS_POR_LIXEIRA) {
      expect(chaves).toContainEqual([...esperada]);
    }
  });

  it('propaga o erro do banco em vez de engolir', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'prazo vencido' } });
    const { result } = renderHook(() => useRestoreContacts(), { wrapper });
    await expect(result.current.mutateAsync(['b'])).rejects.toEqual({ message: 'prazo vencido' });
  });
});

describe('useExpireContactTrash', () => {
  it('chama o expurgo com o limite e devolve a contagem', async () => {
    mockRpc.mockResolvedValue({ data: 7, error: null });
    const { result } = renderHook(() => useExpireContactTrash(), { wrapper });
    await expect(result.current.mutateAsync()).resolves.toBe(7);
    expect(mockRpc).toHaveBeenCalledWith('expire_deleted_contacts', { p_limit: 500 });
  });
});
