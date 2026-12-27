import { describe, it, expect, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useTeamChatPanel } from '../useTeamChatPanel';
import type { TeamConversation, TeamMessage } from '@/hooks/chat/useTeamChat';

// R2-AUTH-010: texto digitado e mensagem em resposta não podem atravessar
// conversas — o painel fica montado quando o usuário troca de conversa.
vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: { id: 'user-1', role: 'admin' } }),
}));

vi.mock('@/hooks/communication/useTextToSpeech', () => ({
  useTextToSpeech: () => ({
    speak: vi.fn(),
    stop: vi.fn(),
    isLoading: false,
    isPlaying: false,
    currentMessageId: null,
    voiceId: 'v1',
    setVoiceId: vi.fn(),
    speed: 1,
    setSpeed: vi.fn(),
  }),
  LOCAL_VOICE_ID: 'local',
}));

vi.mock('@/hooks/system/useUserSettings', () => ({
  useUserSettings: () => ({ settings: {}, isLoading: false }),
}));

vi.mock('@/hooks/chat/useTeamChat', () => ({
  useSendTeamMessage: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteTeamMessage: () => ({ mutateAsync: vi.fn() }),
  useEditTeamMessage: () => ({ mutateAsync: vi.fn() }),
  useToggleMuteConversation: () => ({ mutate: vi.fn() }),
}));

vi.mock('@/hooks/team-chat/useTeamChatMutations', () => ({
  useRenameConversation: () => ({ mutateAsync: vi.fn() }),
  useRemoveConversationMember: () => ({ mutateAsync: vi.fn() }),
  useSetTeamMemberRole: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
  useLeaveConversation: () => ({ mutateAsync: vi.fn() }),
  useArchiveConversation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useUnarchiveConversation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useDeleteConversation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useSetTeamMemberFlags: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
}));

vi.mock('@/hooks/team-chat/useTeamMessages', () => ({
  useTeamMessages: () => ({ messages: [], isLoading: false }),
}));

vi.mock('@/hooks/team-chat/useTeamMessageReactions', () => ({
  useTeamMessageReactions: () => ({}),
}));

vi.mock('@/integrations/supabase/client', () => {
  // F85: o painel passou a abrir o canal de "digitando" (useTeamTyping) — o mock
  // precisa do canal, senão o renderHook morre em `supabase.channel is not a function`.
  const canal: Record<string, unknown> = {};
  canal.on = () => canal;
  canal.subscribe = () => canal;
  canal.send = vi.fn(() => Promise.resolve('ok'));
  return {
    supabase: { from: vi.fn(), storage: { from: vi.fn() }, channel: () => canal, removeChannel: () => Promise.resolve('ok') },
  };
});

const convA = { id: 'conv-a' } as TeamConversation;
const convB = { id: 'conv-b' } as TeamConversation;

describe('useTeamChatPanel — estado por conversa (R2-AUTH-010)', () => {
  it('texto digitado e resposta não atravessam para a próxima conversa', () => {
    const { result, rerender } = renderHook(
      ({ conv }: { conv: TeamConversation }) => useTeamChatPanel(conv),
      { initialProps: { conv: convA } },
    );

    act(() => { result.current.setText('texto da conversa A'); });
    act(() => { result.current.setReplyTo({ id: 'msg-1', content: 'mensagem de A' } as TeamMessage); });
    expect(result.current.text).toBe('texto da conversa A');
    expect(result.current.replyTo?.id).toBe('msg-1');

    rerender({ conv: convB });

    expect(result.current.text).toBe('');
    expect(result.current.replyTo).toBeNull();
  });

  it('na mesma conversa, texto e resposta permanecem', () => {
    const { result, rerender } = renderHook(
      ({ conv }: { conv: TeamConversation }) => useTeamChatPanel(conv),
      { initialProps: { conv: convA } },
    );

    act(() => { result.current.setText('continuo aqui'); });
    act(() => { result.current.setReplyTo({ id: 'msg-2', content: 'resposta' } as TeamMessage); });
    rerender({ conv: { ...convA } });

    expect(result.current.text).toBe('continuo aqui');
    expect(result.current.replyTo?.id).toBe('msg-2');
  });
});

describe('useTeamChatPanel — canManageMembers (F46)', () => {
  const grupo = (created_by: string | null, role: 'owner' | 'member') => ({
    id: 'conv-g', type: 'group', created_by,
    members: [{ id: 'm-1', conversation_id: 'conv-g', profile_id: 'user-1', member_role: role }],
  }) as unknown as TeamConversation;

  it('criador gerencia membros', () => {
    const { result } = renderHook(() => useTeamChatPanel(grupo('user-1', 'member')));
    expect(result.current.isGroupCreator).toBe(true);
    expect(result.current.canManageMembers).toBe(true);
  });

  it('dono promovido pelo leave_team_group (não criador) também gerencia membros', () => {
    const { result } = renderHook(() => useTeamChatPanel(grupo('user-saiu', 'owner')));
    expect(result.current.isGroupCreator).toBe(false);
    expect(result.current.canManageMembers).toBe(true);
  });

  it('membro comum não gerencia', () => {
    const { result } = renderHook(() => useTeamChatPanel(grupo('user-saiu', 'member')));
    expect(result.current.canManageMembers).toBe(false);
  });
});
