import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAdvancedContactSearch } from '../useAdvancedContactSearch';

const mockCallCRMIntegration = vi.hoisted(() => vi.fn());
vi.mock('@/lib/crmIntegration', () => ({
  callCRMIntegration: (...args: unknown[]) => mockCallCRMIntegration(...args),
}));

vi.mock('@/hooks/system/useCRMIntegrationEnabled', () => ({
  useCRMIntegrationEnabled: () => true,
}));

vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  mockCallCRMIntegration.mockReset();
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
});

describe('useAdvancedContactSearch — falha de leitura', () => {
  it('expoe isError quando a RPC do CRM falha (nao se passa por busca vazia)', async () => {
    mockCallCRMIntegration.mockRejectedValue(new Error('network down'));

    const { result } = renderHook(() => useAdvancedContactSearch(true), { wrapper });

    act(() => result.current.setSearch('acme'));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.results).toEqual([]);
    expect(result.current.total).toBe(0);
    expect(result.current.isLoading).toBe(false);
  });

  it('nao marca erro quando a RPC responde', async () => {
    mockCallCRMIntegration.mockResolvedValue({
      data: {
        results: [{ contact_id: 'c1' }],
        total: 1,
        total_pages: 1,
      },
    });

    const { result } = renderHook(() => useAdvancedContactSearch(true), { wrapper });

    act(() => result.current.setSearch('acme'));

    await waitFor(() => expect(result.current.results).toHaveLength(1));
    expect(result.current.isError).toBe(false);
    expect(result.current.total).toBe(1);
  });
});
