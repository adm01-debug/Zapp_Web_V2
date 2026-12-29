import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTeamChatPanel } from '../useTeamChatPanel';
import type { TeamConversation } from '@/hooks/chat/useTeamChat';

/**
 * F85/TC-78 — `useTeamTyping` existia e era testado, mas nenhuma tela o usava:
 * o grupo nunca mostrava "fulano está digitando...". Aqui o painel real prova
 * que o aviso é transmitido quando o campo cruza vazio ↔ com texto — e que a
 * montagem não dispara aviso nenhum.
 */
const h = vi.hoisted(() => ({ sendTyping: vi.fn(), typingLabel: null as string | null }));

vi.mock('@/hooks/team-chat/useTeamTyping', () => ({
  useTeamTyping: () => ({ typingLabel: h.typingLabel, sendTyping: h.sendTyping, typingUsers: [] }),
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: { id: 'user-1', role: 'agent', name: 'Ana' } }),
}));

vi.mock('@/hooks/communication/useTextToSpeech', () => ({
  useTextToSpeech: () => ({
    speak: vi.fn(), stop: vi.fn(), isLoading: false, isPlaying: false,
    currentMessageId: null, voiceId: 'v1', setVoiceId: vi.fn(), speed: 1, setSpeed: vi.fn(),
  }),
  LOCAL_VOICE_ID: 'local',
}));

vi.mock('@/hooks/system/useUserSettings', () => ({
  useUserSettings: () => ({ settings: { muted_conversations: [] }, isLoading: false }),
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

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), storage: { from: vi.fn() } },
}));

const conversa: TeamConversation = {
  id: 'conv-a', type: 'group', name: 'Grupo', avatar_url: null,
  created_by: 'user-1', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
  members: [{
    id: 'm1', conversation_id: 'conv-a', profile_id: 'user-1',
    joined_at: '2026-01-01T00:00:00Z', last_read_at: null, is_muted: false,
  }],
};

describe('F85 — o painel transmite o "digitando" do Team Chat', () => {
  beforeEach(() => vi.clearAllMocks());

  it('montar a conversa não anuncia digitação', () => {
    renderHook(() => useTeamChatPanel(conversa));
    expect(h.sendTyping).not.toHaveBeenCalled();
  });

  it('primeira letra anuncia, apagar até o vazio para o aviso e só isso é enviado uma vez', () => {
    const { result } = renderHook(() => useTeamChatPanel(conversa));

    act(() => result.current.setText('o'));
    expect(h.sendTyping).toHaveBeenLastCalledWith(true);
    expect(h.sendTyping).toHaveBeenCalledTimes(1);

    act(() => result.current.setText('oi, tudo bem?'));
    expect(h.sendTyping).toHaveBeenCalledTimes(1);

    act(() => result.current.setText(''));
    expect(h.sendTyping).toHaveBeenLastCalledWith(false);
    expect(h.sendTyping).toHaveBeenCalledTimes(2);

    act(() => result.current.setText('   '));
    expect(h.sendTyping).toHaveBeenCalledTimes(2);
  });

  it('repassa o rótulo de quem está digitando para a tela', () => {
    h.typingLabel = 'Ana está digitando...';
    const { result } = renderHook(() => useTeamChatPanel(conversa));
    expect(result.current.typingLabel).toBe('Ana está digitando...');
  });
});
