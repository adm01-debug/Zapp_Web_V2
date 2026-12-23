import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TeamChatPanel } from '../TeamChatPanel';
import type { TeamConversation } from '@/hooks/chat/useTeamChat';

/**
 * F85/TC-78 — o indicador "fulano está digitando..." aparece acima do campo de
 * mensagem, com `role=status`/`aria-live=polite` (leitor de tela anuncia sem
 * roubar o foco) e não ocupa espaço quando ninguém está digitando.
 */
const h = vi.hoisted(() => ({
  panel: { typingLabel: null as string | null } as Record<string, unknown>,
}));

vi.mock('../useTeamChatPanel', () => ({ useTeamChatPanel: () => h.panel }));
vi.mock('../TeamChatHeader', () => ({ TeamChatHeader: () => <div data-testid="header" /> }));
vi.mock('../TeamChatInputArea', () => ({ TeamChatInputArea: () => <div data-testid="input" /> }));
vi.mock('../AddMembersDialog', () => ({ AddMembersDialog: () => null }));
vi.mock('../GroupManagementDialog', () => ({ GroupManagementDialog: () => null }));
vi.mock('../TransferConversationDialog', () => ({ TransferConversationDialog: () => null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { channel: vi.fn(), removeChannel: vi.fn() } }));

function montarPainel(typingLabel: string | null) {
  h.panel = {
    profile: { id: 'user-1', role: 'agent' },
    messages: [], filteredMessages: [], isLoading: false, isMuted: false,
    isFetchingOlder: false, hasOlderMessages: false, fetchOlderMessages: vi.fn(), showScrollDown: false,
    text: '', setText: vi.fn(), replyTo: null, setReplyTo: vi.fn(),
    editingId: null, editText: '', setEditText: vi.fn(),
    showSearch: false, setShowSearch: vi.fn(), searchQuery: '', setSearchQuery: vi.fn(),
    showAddMembers: false, setShowAddMembers: vi.fn(),
    isRecordingAudio: false, setIsRecordingAudio: vi.fn(),
    scrollRef: { current: null }, searchInputRef: { current: null }, isNearBottomRef: { current: true },
    checkNearBottom: vi.fn(), scrollToBottom: vi.fn(),
    handleSend: vi.fn(), handleDelete: vi.fn(), handleStartEdit: vi.fn(), handleSaveEdit: vi.fn(),
    handleCancelEdit: vi.fn(), handleCopyMessage: vi.fn(), handleAudioSend: vi.fn(), handleFileSent: vi.fn(),
    handleSendSticker: vi.fn(), handleSendAudioMeme: vi.fn(), handleSendCustomEmoji: vi.fn(),
    sendMutation: { isPending: false }, muteMutation: { mutate: vi.fn() }, flagsMutation: { mutate: vi.fn() },
    renameConvMutation: { mutate: vi.fn(), isPending: false }, removeMemberMutation: { mutate: vi.fn() },
    setMemberRoleMutation: { mutate: vi.fn(), isPending: false }, leaveMutation: { mutate: vi.fn(), isPending: false },
    isGroupCreator: false, canManageMembers: true, canTransferOwnership: true,
    conversationPinned: false, conversationArchived: false,
    showGroupManagement: false, setShowGroupManagement: vi.fn(),
    showTransferDialog: false, setShowTransferDialog: vi.fn(),
    tts: { speak: vi.fn(), stop: vi.fn(), isLoading: false, isPlaying: false, currentMessageId: null, voiceId: 'v1', setVoiceId: vi.fn(), speed: 1, setSpeed: vi.fn() },
    reactions: { aggregate: () => [], toggle: vi.fn() },
    typingLabel,
  };
  return render(<TeamChatPanel conversation={{ id: 'conv-a', type: 'group' } as TeamConversation} onBack={vi.fn()} />);
}

vi.mock('@/hooks/crm/useCRMAdminAccess', () => ({ useCRMAdminAccess: () => false }));

describe('F85 — indicador de digitação no Team Chat', () => {
  it('anuncia quem está digitando em região viva', () => {
    montarPainel('Ana está digitando...');
    const indicador = screen.getByTestId('team-typing-indicator');
    expect(indicador).toHaveAttribute('role', 'status');
    expect(indicador).toHaveAttribute('aria-live', 'polite');
    expect(indicador).toHaveTextContent('Ana está digitando...');
  });

  it('sem ninguém digitando o indicador fica vazio', () => {
    montarPainel(null);
    expect(screen.getByTestId('team-typing-indicator')).toBeEmptyDOMElement();
  });
});
