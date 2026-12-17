/**
 * E86 — o skip link existia em `TeamChatA11y.tsx` mas nunca foi montado, e o
 * alvo que ele aponta (`#team-chat-messages`) não existia no DOM: o link
 * ficava no arquivo e, se alguém o montasse, pulava para o nada.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { TeamConversation } from '@/hooks/chat/useTeamChat';

const h = vi.hoisted(() => ({
  panel: {
    profile: { id: 'user-1', role: 'admin' },
    messages: [], filteredMessages: [], isSearching: false, searchError: null,
    isLoading: false, isMuted: false, isFetchingOlder: false, hasOlderMessages: false,
    fetchOlderMessages: vi.fn(), showStats: false, setShowStats: vi.fn(),
    showTransferDialog: false, setShowTransferDialog: vi.fn(),
    showGroupManagement: false, setShowGroupManagement: vi.fn(),
    canTransfer: true, isGroupCreator: true,
    renameConvMutation: { isPending: false }, removeMemberMutation: { isPending: false },
    leaveMutation: { isPending: false }, archiveConvMutation: { isPending: false },
    showScrollDown: false,
    text: '', setText: vi.fn(), replyTo: null, setReplyTo: vi.fn(),
    editingId: null, editText: '', setEditText: vi.fn(),
    showSearch: false, setShowSearch: vi.fn(), searchQuery: '', setSearchQuery: vi.fn(),
    showAddMembers: false, setShowAddMembers: vi.fn(),
    isRecordingAudio: false, setIsRecordingAudio: vi.fn(),
    scrollRef: { current: null }, searchInputRef: { current: null }, isNearBottomRef: { current: true },
    checkNearBottom: vi.fn(), scrollToBottom: vi.fn(),
    handleSend: vi.fn(), handleDelete: vi.fn(), handleStartEdit: vi.fn(),
    handleSaveEdit: vi.fn(), handleCancelEdit: vi.fn(), handleCopyMessage: vi.fn(),
    handleAudioSend: vi.fn(), handleFileSent: vi.fn(), handleSendSticker: vi.fn(),
    handleSendAudioMeme: vi.fn(), handleSendCustomEmoji: vi.fn(),
    handleVoiceChange: vi.fn(), handleSpeedChange: vi.fn(),
    sendMutation: { isPending: false }, muteMutation: { mutate: vi.fn() },
    tts: {
      speak: vi.fn(), stop: vi.fn(), isLoading: false, isPlaying: false,
      currentMessageId: null, voiceId: 'v1', setVoiceId: vi.fn(), speed: 1, setSpeed: vi.fn(),
    },
    reactions: { aggregate: () => [], toggle: vi.fn() },
  },
}));

vi.mock('../useTeamChatPanel', () => ({ useTeamChatPanel: () => h.panel }));
// O painel inteiro não é objeto deste teste: só o skip link e o alvo dele.
vi.mock('../TeamChatHeader', () => ({ TeamChatHeader: () => <div data-testid="header" /> }));
vi.mock('../TeamChatInputArea', () => ({ TeamChatInputArea: () => <div data-testid="input-area" /> }));
vi.mock('../TeamMessageItem', () => ({ TeamMessageItem: () => null }));
vi.mock('../AddMembersDialog', () => ({ AddMembersDialog: () => null }));
vi.mock('@/hooks/storage/useResolvedStorageUrl', () => ({
  useResolvedStorageUrl: () => ({ url: '', isLoading: false, refresh: vi.fn() }),
}));
vi.mock('@/hooks/communication/useMediaElementVolume', () => ({
  useMediaElementVolume: () => ({}),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), storage: { from: vi.fn() } },
}));

import { TeamChatPanel } from '../TeamChatPanel';

const conversation = {
  id: 'c1', type: 'direct', title: 'Fulano', members: [],
} as unknown as TeamConversation;

vi.mock('@/hooks/crm/useCRMAdminAccess', () => ({ useCRMAdminAccess: () => false }));

describe('E86 — skip link do Team Chat', () => {
  it('o skip link é renderizado e aponta para a lista de mensagens', () => {
    render(<TeamChatPanel conversation={conversation} onBack={() => {}} />);
    const link = screen.getByRole('link', { name: /mensagens/i });
    expect(link).toHaveAttribute('href', '#team-chat-messages');
  });

  it('o alvo do skip link existe no DOM (o link não pula para o nada)', () => {
    const { container } = render(<TeamChatPanel conversation={conversation} onBack={() => {}} />);
    const alvo = container.querySelector('#team-chat-messages');
    expect(alvo).not.toBeNull();
    // Elemento não interativo só recebe foco com tabIndex -1.
    expect(alvo).toHaveAttribute('tabindex', '-1');
  });
});
