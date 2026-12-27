import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTeamChatPanel } from '../useTeamChatPanel';
import type { TeamConversation } from '@/hooks/chat/useTeamChat';

/**
 * O botão "voltar ao final" diz quantas mensagens chegaram fora da tela. Carregar
 * mensagens antigas aumenta a lista pelo começo e não pode contar como novidade.
 */
type Msg = { id: string; sender_id: string; created_at: string };
const h = vi.hoisted(() => ({ messages: [] as Msg[] }));
const msg = (id: string, sender_id = 'user-2'): Msg => ({ id, sender_id, created_at: `2026-01-01T00:00:0${id.length}Z` });

vi.mock('@/hooks/team-chat/useTeamTyping', () => ({
  useTeamTyping: () => ({ typingLabel: null, sendTyping: vi.fn(), typingUsers: [] }),
}));

// E035: o painel passou a montar `useTeamPresence` (presenca Realtime privada).
vi.mock('@/hooks/team-chat/useTeamPresence', () => ({
  useTeamPresence: () => ({ onlineUsers: [], onlineCount: 0 }),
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
  useDeleteConversation: () => ({ mutateAsync: vi.fn() }),
  useSetTeamMemberFlags: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
}));

vi.mock('@/hooks/team-chat/useTeamMessages', () => ({
  useTeamMessages: () => ({ messages: h.messages, isLoading: false }),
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

describe('mensagens novas fora da tela no chat da equipe', () => {
  beforeEach(() => { h.messages = [msg('a'), msg('b')]; });

  function lendoHistorico() {
    const r = renderHook((c: TeamConversation) => useTeamChatPanel(c), { initialProps: conversa });
    r.result.current.isNearBottomRef.current = false;
    return r;
  }

  it('conta o que chega no fim enquanto a pessoa lê o histórico', () => {
    const { result, rerender } = lendoHistorico();
    expect(result.current.unreadBelow).toBe(0);
    h.messages = [...h.messages, msg('c'), msg('d')];
    rerender(conversa);
    expect(result.current.unreadBelow).toBe(2);
  });

  it('carregar mensagens antigas não conta como mensagem nova', () => {
    const { result, rerender } = lendoHistorico();
    h.messages = [msg('x'), msg('y'), msg('z'), ...h.messages];
    rerender(conversa);
    expect(result.current.unreadBelow).toBe(0);
  });

  it('a mensagem da própria pessoa não conta', () => {
    const { result, rerender } = lendoHistorico();
    h.messages = [...h.messages, msg('c', 'user-1')];
    rerender(conversa);
    expect(result.current.unreadBelow).toBe(0);
  });

  it('no fim da conversa não há contagem, e trocar de conversa zera', () => {
    const { result, rerender } = lendoHistorico();
    h.messages = [...h.messages, msg('c')];
    rerender(conversa);
    expect(result.current.unreadBelow).toBe(1);
    h.messages = [msg('k')];
    rerender({ ...conversa, id: 'conv-b' });
    expect(result.current.unreadBelow).toBe(0);
    result.current.isNearBottomRef.current = true;
    h.messages = [...h.messages, msg('l')];
    rerender({ ...conversa, id: 'conv-b' });
    expect(result.current.unreadBelow).toBe(0);
  });
});
