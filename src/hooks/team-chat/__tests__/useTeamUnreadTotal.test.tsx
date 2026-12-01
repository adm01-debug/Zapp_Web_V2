import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * F83 / SL-043 / TC-76 — Badge "Teams" (total de não lidas da sidebar).
 *
 * A lacuna: o total vinha SÓ do cache do inbox, que só existe com o Team Chat
 * aberto. Com o módulo fechado o badge mostrava 0 (nunca aberto) ou congelava no
 * número de quando saiu (cache no gcTime, sem refetch nem canal). Agora:
 *  - módulo aberto (inbox com observer) → soma o cache, sem consulta nova;
 *  - módulo fechado → RPC `get_team_inbox` em chave própria + realtime leve;
 *  - sem sessão/desligado → 0, sem RPC nem canal.
 */
interface RealtimeConfigMock {
  channelName: string;
  table: string;
  enabled?: boolean;
  onInsert?: (p: unknown) => void;
  onUpdate?: (p: unknown) => void;
  onDelete?: (p: unknown) => void;
  onAll?: (p: unknown) => void;
  onReconnect?: () => void;
}

const f = vi.hoisted(() => ({
  rpc: vi.fn(),
  realtime: new Map<string, RealtimeConfigMock>(),
  profile: { id: 'profile-1' } as { id: string } | null,
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: f.profile }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => f.rpc(...args) },
}));

vi.mock('@/hooks/realtime/useSupabaseRealtime', () => ({
  useSupabaseRealtime: (config: RealtimeConfigMock) => {
    if (config.enabled === false) f.realtime.delete(config.table);
    else f.realtime.set(config.table, config);
  },
}));

import { useTeamUnreadTotal, teamUnreadTotalQueryKey } from '@/hooks/team-chat/useTeamUnreadTotal';
import { queryKeys } from '@/hooks/team-chat/queryKeys';

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

function mockInbox(rows: Array<{ unread_count?: number | null }>) {
  f.rpc.mockResolvedValue({ data: rows, error: null });
}

/** Simula o TeamChatView montado: um observer na query do inbox (sem fetch). */
function useInboxAberto() {
  return useQuery({
    queryKey: queryKeys.inbox('profile-1'),
    queryFn: async () => [],
    enabled: false,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  f.realtime.clear();
  f.profile = { id: 'profile-1' };
  mockInbox([]);
});

describe('useTeamUnreadTotal (badge Teams)', () => {
  it('módulo fechado (nunca aberto): soma o unread_count da RPC get_team_inbox', async () => {
    mockInbox([{ unread_count: 3 }, { unread_count: 0 }, { unread_count: 5 }]);
    const { queryClient, wrapper } = createWrapper();

    const { result } = renderHook(() => useTeamUnreadTotal(), { wrapper });

    await waitFor(() => expect(result.current).toBe(8));
    expect(f.rpc.mock.calls).toEqual([['get_team_inbox']]);
    // chave própria: o inbox continua sem entrada (sem "No queryFn was passed")
    expect(queryClient.getQueryState(teamUnreadTotalQueryKey('profile-1'))).toBeUndefined();
    expect(queryClient.getQueryData(queryKeys.unreadTotal('profile-1'))).toBe(8);
  });

  it('módulo fechado com cache velho do inbox (sem observer): não congela, consulta a RPC', async () => {
    mockInbox([{ unread_count: 1 }]);
    const { queryClient, wrapper } = createWrapper();
    queryClient.setQueryData(queryKeys.inbox('profile-1'), [{ id: 'c1', unread_count: 9 }]);

    const { result } = renderHook(() => useTeamUnreadTotal(), { wrapper });

    await waitFor(() => expect(result.current).toBe(1));
    expect(f.rpc).toHaveBeenCalledWith('get_team_inbox');
  });

  it('módulo aberto (inbox com observer): soma o cache, sem RPC e sem canal próprio', async () => {
    const { queryClient, wrapper } = createWrapper();
    queryClient.setQueryData(queryKeys.inbox('profile-1'), [
      { id: 'c1', unread_count: 4 },
      { id: 'c2', unread_count: 1 },
    ]);

    // TeamChatView montado (outro componente) antes do badge ler
    renderHook(() => useInboxAberto(), { wrapper });
    const { result } = renderHook(() => useTeamUnreadTotal(), { wrapper });

    await waitFor(() => expect(result.current).toBe(5));
    expect(f.rpc).not.toHaveBeenCalled();
    expect(f.realtime.size).toBe(0);

    // é o que o refetch do inbox faz depois de ler
    act(() => {
      queryClient.setQueryData(queryKeys.inbox('profile-1'), [
        { id: 'c1', unread_count: 0 },
        { id: 'c2', unread_count: 0 },
      ]);
    });
    await waitFor(() => expect(result.current).toBe(0));
    expect(f.rpc).not.toHaveBeenCalled();
  });

  it('fechar o módulo reconta na chave própria mesmo com cache fresco (staleTime 5 min)', async () => {
    // Mesmos defaults de src/lib/queryClient.ts: sem invalidar, a chave própria
    // voltaria ligada mas sem buscar e o badge ficaria congelado.
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 5 * 60 * 1000, refetchOnMount: false } },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    // total de antes de abrir o módulo, ainda "fresco"
    queryClient.setQueryData(queryKeys.unreadTotal('profile-1'), 2);
    queryClient.setQueryData(queryKeys.inbox('profile-1'), [{ id: 'c1', unread_count: 7 }]);

    // o TeamChatView é outro componente: montar/desmontar o observer do inbox
    const teamChat = renderHook(() => useInboxAberto(), { wrapper });
    const { result } = renderHook(() => useTeamUnreadTotal(), { wrapper });

    await waitFor(() => expect(result.current).toBe(7));
    expect(f.rpc).not.toHaveBeenCalled();

    // com o módulo aberto chegam mensagens em conversas não abertas
    act(() => {
      queryClient.setQueryData(queryKeys.inbox('profile-1'), [
        { id: 'c1', unread_count: 7 },
        { id: 'c2', unread_count: 3 },
      ]);
    });
    await waitFor(() => expect(result.current).toBe(10));

    mockInbox([{ unread_count: 7 }, { unread_count: 4 }]);
    teamChat.unmount();

    // não fica no 2 velho: herda a soma do inbox e reconta pela RPC
    await waitFor(() => expect(result.current).toBe(11));
    expect(f.rpc.mock.calls).toEqual([['get_team_inbox']]);
    expect(queryClient.getQueryData(queryKeys.unreadTotal('profile-1'))).toBe(11);
  });

  it('sem profile ou desligado: 0, sem RPC e sem canal', async () => {
    const { wrapper } = createWrapper();
    const desligado = renderHook(() => useTeamUnreadTotal(false), { wrapper });
    expect(desligado.result.current).toBe(0);

    f.profile = null;
    const semPerfil = renderHook(() => useTeamUnreadTotal(), { wrapper: createWrapper().wrapper });
    expect(semPerfil.result.current).toBe(0);

    await new Promise((r) => setTimeout(r, 20));
    expect(f.rpc).not.toHaveBeenCalled();
    expect(f.realtime.size).toBe(0);
  });

  it('realtime com o módulo fechado: rajada vira UMA recontagem após 500 ms', async () => {
    mockInbox([{ unread_count: 1 }]);
    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useTeamUnreadTotal(), { wrapper });
    await waitFor(() => expect(result.current).toBe(1));

    expect([...f.realtime.values()].map((c) => [c.table, c.channelName]).sort()).toEqual([
      ['team_conversation_members', 'team-unread-total-members'],
      ['team_messages', 'team-unread-total-messages'],
    ]);

    mockInbox([{ unread_count: 3 }]);
    act(() => {
      f.realtime.get('team_messages')?.onInsert?.({});
      f.realtime.get('team_messages')?.onInsert?.({});
      // mark-read: UPDATE de last_read_at na membership
      f.realtime.get('team_conversation_members')?.onAll?.({});
    });
    // debounce: nada sai antes da janela de 500 ms
    await new Promise((r) => setTimeout(r, 300));
    expect(f.rpc).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(result.current).toBe(3));
    // três eventos, UMA recontagem
    await new Promise((r) => setTimeout(r, 600));
    expect(f.rpc).toHaveBeenCalledTimes(2);
  });

  it('reconexão do canal reconta na hora, sem debounce', async () => {
    mockInbox([{ unread_count: 1 }]);
    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useTeamUnreadTotal(), { wrapper });
    await waitFor(() => expect(result.current).toBe(1));

    mockInbox([{ unread_count: 4 }]);
    act(() => { f.realtime.get('team_messages')?.onReconnect?.(); });

    await waitFor(() => expect(result.current).toBe(4), { timeout: 300 });
  });

  it('linha sem unread_count não quebra a soma', async () => {
    mockInbox([{ unread_count: 2 }, {}, { unread_count: null }]);
    const { wrapper } = createWrapper();

    const { result } = renderHook(() => useTeamUnreadTotal(), { wrapper });

    await waitFor(() => expect(result.current).toBe(2));
  });
});
