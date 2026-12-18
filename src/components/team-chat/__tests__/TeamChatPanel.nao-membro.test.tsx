import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { TeamChatPanel } from '../TeamChatPanel';
import type { TeamConversation } from '@/hooks/chat/useTeamChat';

/**
 * B7 — na visão bloqueada (não-membro do canal de departamento) o Panel passava
 * `() => {}` para busca, adicionar membros e silenciar, e o cabeçalho mostrava
 * esses botões mesmo assim: o clique não fazia nada. Para não-membro os botões
 * não podem aparecer; para membro continuam ligados às ações reais.
 *
 * C-03 — o bloqueio oferece "Entrar via Código" (EnterDepartmentByCode): só o
 * não-membro vê o campo do código; o resgate chama a RPC pelo hook e recarrega
 * o perfil, para o gate `isChannelMember` abrir sem reload.
 *
 * Pedido de acesso — quem não tem código também precisa de caminho: o bloqueio
 * oferece "Pedir acesso", que chama `request_department_access` com o id do
 * departamento do canal e confirma apenas que o PEDIDO foi registrado (a RPC não
 * diz quantos responsáveis foram avisados).
 */
const h = vi.hoisted(() => {
  const headerProps: { current: Record<string, unknown> | null } = { current: null };
  const panel = {
    profile: { id: 'user-1', department_id: 'dep-vendas' },
    messages: [],
    filteredMessages: [],
    isLoading: false,
    isMuted: false,
    isFetchingOlder: false,
    hasOlderMessages: false,
    fetchOlderMessages: vi.fn(),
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
    sendMutation: { isPending: false },
    muteMutation: { mutate: vi.fn() },
    tts: {
      speak: vi.fn(), stop: vi.fn(), isLoading: false, isPlaying: false,
      currentMessageId: null, voiceId: 'v1', setVoiceId: vi.fn(), speed: 1, setSpeed: vi.fn(),
    },
    reactions: { aggregate: () => [], toggle: vi.fn() },
  };
  const redeem = {
    isPending: false,
    error: null as Error | null,
    mutateAsync: vi.fn(() => Promise.resolve({ departmentId: 'dep-suporte' })),
  };
  const request = {
    isPending: false,
    isSuccess: false,
    error: null as Error | null,
    mutate: vi.fn(),
  };
  const access = { admin: false };
  return { headerProps, panel, redeem, request, access, refreshProfile: vi.fn(() => Promise.resolve()) };
});

vi.mock('../useTeamChatPanel', () => ({ useTeamChatPanel: () => h.panel }));
vi.mock('../TeamChatHeader', async (importOriginal) => {
  const real = await importOriginal<typeof import('../TeamChatHeader')>();
  return {
    TeamChatHeader: (props: Parameters<typeof real.TeamChatHeader>[0]) => {
      h.headerProps.current = props as unknown as Record<string, unknown>;
      return <real.TeamChatHeader {...props} />;
    },
  };
});
vi.mock('../MoveDepartmentDialog', () => ({ MoveDepartmentDialog: () => null }));
vi.mock('../TeamChatInputArea', () => ({ TeamChatInputArea: () => <div data-testid="input-area" /> }));
vi.mock('../AddMembersDialog', () => ({ AddMembersDialog: () => null }));
vi.mock('@/hooks/team-chat/useRedeemDepartmentInvite', () => ({
  useRedeemDepartmentInvite: () => h.redeem,
}));
vi.mock('@/hooks/team-chat/useRequestDepartmentAccess', () => ({
  useRequestDepartmentAccess: () => h.request,
}));
vi.mock('@/hooks/crm/useCRMAdminAccess', () => ({ useCRMAdminAccess: () => h.access.admin }));
vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ refreshProfile: h.refreshProfile }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), storage: { from: vi.fn() } },
}));

function renderPanel(departmentId: string) {
  const conversation = { id: 'conv-a', type: 'group', name: 'Canal', department_id: departmentId } as unknown as TeamConversation;
  return render(
    <TooltipProvider>
      <TeamChatPanel conversation={conversation} onBack={() => {}} />
    </TooltipProvider>,
  );
}

describe('TeamChatPanel — cabeçalho na visão bloqueada (B7)', () => {
  beforeEach(() => {
    h.headerProps.current = null;
    h.access.admin = false;
    h.request.isPending = false;
    h.request.isSuccess = false;
    h.request.error = null;
    vi.clearAllMocks();
  });

  it('não-membro não vê busca nem adicionar membros, e não recebe silenciar', () => {
    renderPanel('dep-suporte');
    expect(screen.getByText('Conteúdo Protegido')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Buscar mensagens' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Adicionar membros' })).toBeNull();
    expect(h.headerProps.current?.onToggleSearch).toBeUndefined();
    expect(h.headerProps.current?.onAddMembers).toBeUndefined();
    expect(h.headerProps.current?.onToggleMute).toBeUndefined();
  });

  it('membro continua com busca, adicionar membros e silenciar ligados', () => {
    renderPanel('dep-vendas');
    expect(screen.queryByText('Conteúdo Protegido')).toBeNull();
    expect(screen.getByRole('button', { name: 'Buscar mensagens' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar membros' })).toBeInTheDocument();
    expect(typeof h.headerProps.current?.onToggleMute).toBe('function');
  });

  it('TC-005: admin/supervisor abre o canal de outro departamento em vez de cair no bloqueio', () => {
    h.access.admin = true;
    renderPanel('dep-suporte');
    expect(screen.queryByText('Conteúdo Protegido')).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Código do convite' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Buscar mensagens' })).toBeInTheDocument();
  });

  it('C-03: não-membro vê o campo do código e o resgate chama a RPC e recarrega o perfil', async () => {
    renderPanel('dep-suporte');
    const input = screen.getByRole('textbox', { name: 'Código do convite' });
    fireEvent.change(input, { target: { value: 'ab12cd34' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(h.refreshProfile).toHaveBeenCalledTimes(1));
    expect(h.redeem.mutateAsync).toHaveBeenCalledWith({ code: 'AB12CD34' });
  });

  it('C-03: membro não vê o campo do código', () => {
    renderPanel('dep-vendas');
    expect(screen.queryByRole('textbox', { name: 'Código do convite' })).toBeNull();
  });

  it('não-membro pede acesso e a RPC recebe o departamento DO CANAL', () => {
    renderPanel('dep-suporte');
    fireEvent.click(screen.getByRole('button', { name: 'Pedir acesso' }));
    // O id tem de ser o do canal bloqueado, não o departamento do próprio perfil.
    expect(h.request.mutate).toHaveBeenCalledWith({ departmentId: 'dep-suporte' });
  });

  it('depois do pedido confirma apenas que foi REGISTRADO e não repete o envio', () => {
    h.request.isSuccess = true;
    renderPanel('dep-suporte');

    expect(screen.getByRole('status')).toHaveTextContent('Pedido de acesso registrado.');
    // A RPC não informa quantos responsáveis existem: a tela não pode afirmar que
    // alguém foi notificado (departamento sem admin/supervisor avisa ninguém).
    expect(screen.queryByText(/notificad/i)).toBeNull();
    expect(screen.queryByText(/avisad/i)).toBeNull();
    // Segundo clique criaria outra rodada de notificações e outra auditoria.
    expect(screen.getByRole('button', { name: 'Pedir acesso' })).toBeDisabled();
  });

  it('membro não vê o botão de pedir acesso', () => {
    renderPanel('dep-vendas');
    expect(screen.queryByRole('button', { name: 'Pedir acesso' })).toBeNull();
  });
});
