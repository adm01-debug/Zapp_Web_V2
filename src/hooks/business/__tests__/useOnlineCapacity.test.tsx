import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

/**
 * DASH-CONTROLS-001 — a contagem de atendentes online tem de acompanhar a
 * presença ao vivo.
 *
 * O defeito: a presença (`useAgentPresenceMap`, um `useSyncExternalStore`) era
 * lida DENTRO do `queryFn` do react-query, com `staleTime` de 5 min e sem
 * entrar na `queryKey`. O valor capturado era o da montagem — quando o canal de
 * presença ainda não respondeu e o mapa está vazio. O card "Capacidade" ficava
 * preso em 0/"Em Risco" e não se mexia quando um atendente entrava.
 */
const h = vi.hoisted(() => ({
  presenca: {} as Record<string, string>,
  perfis: [] as { user_id: string | null }[],
  erro: null as { message: string } | null,
  avisar: (() => {}) as () => void,
}));

vi.mock('@/hooks/crm/useAgentPresence', async () => {
  const { useSyncExternalStore } = await import('react');
  const ouvintes = new Set<() => void>();
  h.avisar = () => ouvintes.forEach((f) => f());
  return {
    useAgentPresenceMap: () =>
      useSyncExternalStore(
        (cb: () => void) => {
          ouvintes.add(cb);
          return () => ouvintes.delete(cb);
        },
        () => h.presenca,
        () => h.presenca,
      ),
  };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          in: () => Promise.resolve({ data: h.perfis, error: h.erro }),
        }),
      }),
    }),
  },
}));

import { useOnlineCapacity } from '../useOnlineCapacity';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useOnlineCapacity — presença ao vivo (DASH-CONTROLS-001)', () => {
  beforeEach(() => {
    h.presenca = {};
    h.perfis = [{ user_id: 'a1' }, { user_id: 'a2' }, { user_id: 'a3' }];
    h.erro = null;
  });

  it('mapa de presença vazio devolve null (sem referência), não 0', async () => {
    const { result } = renderHook(() => useOnlineCapacity(), { wrapper });
    await waitFor(() => expect(result.current).toBeNull());
  });

  it('presença que chega DEPOIS da montagem muda a contagem (era o defeito)', async () => {
    const { result } = renderHook(() => useOnlineCapacity(), { wrapper });
    await waitFor(() => expect(result.current).toBeNull());

    // O canal responde: a1 e a3 online, a2 ausente.
    act(() => {
      h.presenca = { a1: 'online', a2: 'away', a3: 'online' };
      h.avisar();
    });
    await waitFor(() => expect(result.current).toBe(2));

    // a2 fica online depois: a contagem sobe sem refetch nenhum.
    act(() => {
      h.presenca = { ...h.presenca, a2: 'online' };
      h.avisar();
    });
    await waitFor(() => expect(result.current).toBe(3));
  });

  it('conta só quem está na lista de operacionais ativos', async () => {
    h.presenca = { a1: 'online', forasteiro: 'online' };
    const { result } = renderHook(() => useOnlineCapacity(), { wrapper });
    await waitFor(() => expect(result.current).toBe(1));
  });

  it('ignora perfil sem user_id', async () => {
    h.perfis = [{ user_id: null }, { user_id: 'a1' }];
    h.presenca = { a1: 'online' };
    const { result } = renderHook(() => useOnlineCapacity(), { wrapper });
    await waitFor(() => expect(result.current).toBe(1));
  });

  it('erro na leitura dos perfis devolve null, não 0', async () => {
    h.erro = { message: 'permission denied' };
    h.presenca = { a1: 'online' };
    const { result } = renderHook(() => useOnlineCapacity(), { wrapper });
    await waitFor(() => expect(result.current).toBeNull());
  });
});
