import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const { rpc, from, toast } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), toast: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc, from } }));
vi.mock('@/hooks/ui/use-toast', () => ({ toast, useToast: () => ({ toast }) }));

import { useDeleteConversation } from '../useTeamChatMutations';

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      {children}
    </QueryClientProvider>
  );
}

describe('useDeleteConversation arquiva o grupo', () => {
  beforeEach(() => { rpc.mockReset(); from.mockReset(); toast.mockReset(); });

  it('chama a função de arquivar e nunca apaga a conversa', async () => {
    rpc.mockResolvedValue({ data: { ok: true }, error: null });
    const { result } = renderHook(() => useDeleteConversation(), { wrapper });
    await act(async () => { await result.current.mutateAsync({ conversationId: 'conv-1' }); });
    expect(rpc).toHaveBeenCalledWith('archive_team_conversation', { p_conversation_id: 'conv-1' });
    expect(from).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Grupo arquivado' }));
  });

  it('explica quem pode arquivar quando o banco recusa', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'not_authorized' } });
    const { result } = renderHook(() => useDeleteConversation(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ conversationId: 'conv-1' })).rejects.toBeTruthy();
    });
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: expect.stringContaining('Só quem criou o grupo') }));
  });
});
