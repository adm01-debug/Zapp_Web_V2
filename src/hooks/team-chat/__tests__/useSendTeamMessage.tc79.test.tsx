import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * TC-79/F-86: a mencao do Team Chat tem que sair do texto e virar notificacao. O insert grava
 * metadata.mentioned_profile_ids e a RPC notify_team_mentions (SECURITY DEFINER) avisa quem foi
 * mencionado — o front nao pode inserir em notifications (policy so libera type='goal').
 */
const f = vi.hoisted(() => {
  const insertBuilder = { insert: vi.fn(), select: vi.fn(), single: vi.fn() };
  insertBuilder.insert.mockReturnValue(insertBuilder);
  insertBuilder.select.mockReturnValue(insertBuilder);
  // Depois do insert o hook carimba updated_at da conversa.
  const updateBuilder = { update: vi.fn(), eq: vi.fn() };
  updateBuilder.update.mockReturnValue(updateBuilder);
  const from = vi.fn();
  return {
    insertBuilder,
    updateBuilder,
    from,
    rpc: vi.fn(),
    logError: vi.fn(),
    captured: undefined as
      | undefined
      | {
          mutationFn: (vars: {
            conversationId: string;
            content: string;
            mentionedProfileIds?: string[];
          }) => Promise<unknown>;
        },
  };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: f.from, rpc: f.rpc },
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: { id: 'profile-self' } }),
}));

vi.mock('@/hooks/ui/use-toast', () => ({ toast: vi.fn() }));

vi.mock('@/lib/logger', () => ({
  log: { error: f.logError, warn: vi.fn(), info: vi.fn() },
  getLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }),
  createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }),
}));

vi.mock('@tanstack/react-query', () => ({
  useMutation: (config: { mutationFn: unknown }) => {
    f.captured = config as NonNullable<typeof f.captured>;
    return { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false };
  },
  useQueryClient: () => ({ invalidateQueries: vi.fn(), setQueryData: vi.fn() }),
}));

import { useSendTeamMessage } from '@/hooks/team-chat/useTeamChatMutations';

describe('useSendTeamMessage — TC-79/F-86 mencoes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    f.captured = undefined;
    f.from.mockImplementation((tabela: string) =>
      tabela === 'team_conversations' ? f.updateBuilder : f.insertBuilder,
    );
    f.insertBuilder.single.mockResolvedValue({ data: { id: 'msg-1' }, error: null });
    f.updateBuilder.eq.mockResolvedValue({ data: null, error: null });
    f.rpc.mockResolvedValue({ data: { notified: 1 }, error: null });
  });

  it('grava os ids mencionados e chama notify_team_mentions', async () => {
    renderHook(() => useSendTeamMessage());

    await f.captured!.mutationFn({
      conversationId: 'conv-1',
      content: 'oi @Ana Souza',
      mentionedProfileIds: ['p-ana', 'p-ana'],
    });

    expect(f.from).toHaveBeenCalledWith('team_messages');
    expect(f.insertBuilder.single).toHaveBeenCalled();
    expect(f.insertBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        conversation_id: 'conv-1',
        metadata: { mentioned_profile_ids: ['p-ana'] },
      }),
    );
    expect(f.rpc).toHaveBeenCalledWith('notify_team_mentions', { p_message_id: 'msg-1' });
  });

  it('sem mencoes nao grava metadata nem chama a RPC', async () => {
    renderHook(() => useSendTeamMessage());

    await f.captured!.mutationFn({ conversationId: 'conv-1', content: 'oi pessoal' });

    expect(f.insertBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: null }),
    );
    expect(f.rpc).not.toHaveBeenCalled();
  });

  it('falha do aviso nao derruba o envio ja gravado', async () => {
    f.rpc.mockResolvedValue({ data: null, error: { message: 'rpc off' } });
    renderHook(() => useSendTeamMessage());

    await expect(
      f.captured!.mutationFn({
        conversationId: 'conv-1',
        content: 'oi @Ana Souza',
        mentionedProfileIds: ['p-ana'],
      }),
    ).resolves.toBeDefined();
    expect(f.logError).toHaveBeenCalled();
  });
});
