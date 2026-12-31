/**
 * F66 — o Panel liga as ações do cabeçalho: fixar/arquivar chamam a mutation da
 * membership com o valor invertido, renomear/sair abrem o GroupManagementDialog e
 * transferir abre o TransferConversationDialog. Sair com sucesso fecha o diálogo
 * e volta para a lista (a conversa deixa de existir para o usuário).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TeamChatPanel } from '../TeamChatPanel';
import type { TeamConversation } from '@/hooks/chat/useTeamChat';

type HeaderProps = Record<string, unknown> & {
  onTogglePin: () => void; onToggleArchive: () => void;
  onRenameGroup: () => void; onLeaveGroup: () => void; onTransfer: () => void;
};

const h = vi.hoisted(() => {
  const ref = <T,>() => ({ current: null as T | null });
  const panel = {
    profile: { id: 'user-1', role: 'agent' },
    messages: [], filteredMessages: [],
    isLoading: false, isMuted: false, isFetchingOlder: false, hasOlderMessages: false,
    fetchOlderMessages: vi.fn(), showScrollDown: false,
    text: '', setText: vi.fn(), replyTo: null, setReplyTo: vi.fn(),
    editingId: null, editText: '', setEditText: vi.fn(),
    showSearch: false, setShowSearch: vi.fn(), searchQuery: '', setSearchQuery: vi.fn(),
    showAddMembers: false, setShowAddMembers: vi.fn(),
    isRecordingAudio: false, setIsRecordingAudio: vi.fn(),
    scrollRef: ref<HTMLDivElement>(), searchInputRef: ref<HTMLInputElement>(), isNearBottomRef: { current: true },
    checkNearBottom: vi.fn(), scrollToBottom: vi.fn(),
    handleSend: vi.fn(), handleDelete: vi.fn(), handleStartEdit: vi.fn(),
    handleSaveEdit: vi.fn(), handleCancelEdit: vi.fn(), handleCopyMessage: vi.fn(),
    handleAudioSend: vi.fn(), handleFileSent: vi.fn(), handleSendSticker: vi.fn(),
    handleSendAudioMeme: vi.fn(), handleSendCustomEmoji: vi.fn(),
    sendMutation: { isPending: false },
    muteMutation: { mutate: vi.fn() },
    flagsMutation: { mutate: vi.fn() },
    renameConvMutation: { mutate: vi.fn(), isPending: false },
    removeMemberMutation: { mutate: vi.fn() },
    setMemberRoleMutation: { mutate: vi.fn(), isPending: false },
    leaveMutation: { mutate: vi.fn(), isPending: false },
    archiveConvMutation: { mutate: vi.fn(), isPending: false },
    unarchiveConvMutation: { mutate: vi.fn(), isPending: false },
    deleteConvMutation: { mutate: vi.fn(), isPending: false },
    isGroupCreator: false, canManageMembers: true, canTransferOwnership: true,
    conversationPinned: true, conversationArchived: false,
    showGroupManagement: false, setShowGroupManagement: vi.fn(),
    showTransferDialog: false, setShowTransferDialog: vi.fn(),
    tts: { speak: vi.fn(), stop: vi.fn(), isLoading: false, isPlaying: false, currentMessageId: null, voiceId: 'v1', setVoiceId: vi.fn(), speed: 1, setSpeed: vi.fn() },
    reactions: { aggregate: () => [], toggle: vi.fn() },
  };
  return { panel, header: { props: null as HeaderProps | null }, groupDialog: { props: null as Record<string, unknown> | null } };
});

vi.mock('../useTeamChatPanel', () => ({ useTeamChatPanel: () => h.panel }));
vi.mock('../TeamChatHeader', () => ({
  TeamChatHeader: (p: HeaderProps) => { h.header.props = p; return <div data-testid="header" />; },
}));
vi.mock('../GroupManagementDialog', () => ({
  GroupManagementDialog: (p: Record<string, unknown>) => { h.groupDialog.props = p; return <div data-testid="group-dialog" />; },
}));
vi.mock('../TransferConversationDialog', () => ({
  TransferConversationDialog: (p: { currentUserId: string }) => <div data-testid="transfer-dialog">{p.currentUserId}</div>,
}));
vi.mock('../TeamChatInputArea', () => ({ TeamChatInputArea: () => null }));
vi.mock('../AddMembersDialog', () => ({ AddMembersDialog: () => null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(), storage: { from: vi.fn() } } }));

const conversation = { id: 'conv-a', type: 'group' } as TeamConversation;

describe('TeamChatPanel — ações do cabeçalho (F66)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.panel.showGroupManagement = false;
    h.panel.showTransferDialog = false;
    h.groupDialog.props = null;
  });

  it('passa permissões e estado de fixada/arquivada ao cabeçalho', () => {
    render(<TeamChatPanel conversation={conversation} onBack={vi.fn()} />);
    expect(h.header.props).toMatchObject({ isGroupCreator: false, canTransfer: true, pinned: true, archived: false });
  });

  it('fixar/arquivar gravam o valor invertido na membership', () => {
    render(<TeamChatPanel conversation={conversation} onBack={vi.fn()} />);
    h.header.props!.onTogglePin();
    h.header.props!.onToggleArchive();
    expect(h.panel.flagsMutation.mutate).toHaveBeenCalledWith({ conversationId: 'conv-a', is_pinned: false });
    expect(h.panel.flagsMutation.mutate).toHaveBeenCalledWith({ conversationId: 'conv-a', is_archived: true });
  });

  it('renomear, sair e transferir abrem os diálogos', () => {
    render(<TeamChatPanel conversation={conversation} onBack={vi.fn()} />);
    expect(screen.queryByTestId('group-dialog')).toBeNull();
    expect(screen.queryByTestId('transfer-dialog')).toBeNull();
    h.header.props!.onRenameGroup();
    h.header.props!.onLeaveGroup();
    h.header.props!.onTransfer();
    expect(h.panel.setShowGroupManagement).toHaveBeenCalledWith(true);
    expect(h.panel.setShowGroupManagement).toHaveBeenCalledTimes(2);
    expect(h.panel.setShowTransferDialog).toHaveBeenCalledWith(true);
  });

  it('com os estados abertos monta os diálogos; sair com sucesso fecha e volta', () => {
    h.panel.showGroupManagement = true;
    h.panel.showTransferDialog = true;
    const onBack = vi.fn();
    render(<TeamChatPanel conversation={conversation} onBack={onBack} />);
    expect(screen.getByTestId('transfer-dialog')).toHaveTextContent('user-1');
    expect(screen.getByTestId('group-dialog')).toBeInTheDocument();
    // F46: dono promovido (não criador) remove membros; renomear segue só do criador.
    expect(h.groupDialog.props).toMatchObject({ isGroupCreator: false, canManageMembers: true });

    (h.groupDialog.props!.onRename as (n: string) => void)('Novo nome');
    expect(h.panel.renameConvMutation.mutate).toHaveBeenCalledWith({ conversationId: 'conv-a', name: 'Novo nome' });
    (h.groupDialog.props!.onRemoveMember as (id: string) => void)('user-2');
    expect(h.panel.removeMemberMutation.mutate).toHaveBeenCalledWith({ conversationId: 'conv-a', profileId: 'user-2' });

    (h.groupDialog.props!.onLeave as () => void)();
    const [vars, opts] = h.panel.leaveMutation.mutate.mock.calls[0] as [unknown, { onSuccess: () => void }];
    expect(vars).toEqual({ conversationId: 'conv-a' });
    opts.onSuccess();
    expect(h.panel.setShowGroupManagement).toHaveBeenCalledWith(false);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('arquivar grupo está ligado: chama a mutação, fecha o diálogo e volta', () => {
    h.panel.showGroupManagement = true;
    const onBack = vi.fn();
    render(<TeamChatPanel conversation={conversation} onBack={onBack} />);
    (h.groupDialog.props!.onDelete as () => void)();
    const [args, opts] = h.panel.deleteConvMutation.mutate.mock.calls[0] as [unknown, { onSuccess: () => void }];
    expect(args).toEqual({ conversationId: 'conv-a' });
    opts.onSuccess();
    expect(h.panel.setShowGroupManagement).toHaveBeenCalledWith(false);
    expect(onBack).toHaveBeenCalled();
  });
});
