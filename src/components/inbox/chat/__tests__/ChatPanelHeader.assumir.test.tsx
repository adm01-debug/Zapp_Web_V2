/**
 * IA-108 — "Assumir conversa" e "Devolver à fila" no MENU do cabeçalho.
 *
 * As RPCs `assume_conversation` e `return_conversation_to_queue` existem no
 * banco desde outubro, mas nenhuma tela as chamava: o único jeito de pegar uma
 * conversa era transferi-la para si, e o bot L1 continuava respondendo porque
 * a assunção não registrava posse. Este teste trava o contrato da UI:
 * 1) conversa de outra pessoa / sem dono oferece "Assumir conversa";
 * 2) conversa MINHA oferece "Devolver à fila";
 * 3) conversa resolvida/arquivada não oferece nenhum dos dois;
 * 4) o clique chama o handler com o contact id;
 * 5) recusa da RPC (fora da fila, concorrência) aparece no menu e não vira
 *    "unhandled rejection".
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ChatPanelHeader } from '../ChatPanelHeader';
import { Conversation } from '@/types/chat';
import { TooltipProvider } from '@/components/ui/tooltip';
import { BrowserRouter } from 'react-router-dom';

// ChatPanelHeader renderiza o BusinessHoursBadge; sem mock o hook real
// exigiria QueryClientProvider no wrapper deste arquivo.
vi.mock('@/hooks/business/useBusinessHoursCheck', () => ({ useBusinessHoursCheck: () => ({ data: null, isError: false }) }));
vi.mock('@/hooks/sla/useApplicableSLA', () => ({
  useApplicableSLA: () => ({ data: { firstResponseMinutes: 5, resolutionMinutes: 60, ruleName: 'Padrão', ruleId: null } }),
}));
vi.mock('@/hooks/inbox/useConversationHold', () => ({
  useConversationHold: () => ({
    isHeld: false, temConexao: false, isLoading: false,
    pausarRobo: vi.fn(), liberarRobo: vi.fn(), isSaving: false,
  }),
}));
vi.mock('@/hooks/ui/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('@/hooks/crm/useExternalContact360', () => ({ useExternalContact360: () => ({ data: null }) }));
vi.mock('@/lib/popupManager', () => ({ openChatPopup: vi.fn() }));
vi.mock('@/components/inbox/SLAIndicator', () => ({ SLAIndicator: () => null }));
vi.mock('@/components/inbox/VoiceSelector', () => ({ VoiceSelector: () => null }));
vi.mock('@/components/inbox/SpeedSelector', () => ({ SpeedSelector: () => null }));
vi.mock('@/components/inbox/RealtimeCollaboration', () => ({ RealtimeCollaboration: () => null }));

vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuItem: ({ children, onClick, disabled }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean }) => (
    <button type="button" onClick={onClick} disabled={disabled}>{children}</button>
  ),
  DropdownMenuSeparator: () => <hr />,
}));

vi.mock('@/components/ui/alert-dialog', () => ({
  AlertDialog: ({ children, open }: { children: React.ReactNode; open?: boolean }) => (open ? <div>{children}</div> : null),
  AlertDialogContent: ({ children }: { children: React.ReactNode }) => <div role="alertdialog">{children}</div>,
  AlertDialogHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  AlertDialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
  AlertDialogDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
  AlertDialogFooter: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  AlertDialogCancel: ({ children }: { children: React.ReactNode }) => <button type="button">{children}</button>,
  AlertDialogAction: ({ children, onClick }: { children: React.ReactNode; onClick?: (e: React.MouseEvent) => void }) => (
    <button type="button" onClick={onClick}>{children}</button>
  ),
}));

const MEU = 'perfil-eu';

function makeConversation(opts: { status?: string | null; donoId?: string | null }): Conversation {
  const { status = 'open', donoId = null } = opts;
  return {
    id: 'conv-1',
    contact: { id: 'c-1', name: 'Maria Silva', phone: '+5511999999999', avatar: '', conversation_status: status },
    assignedTo: donoId ? { id: donoId, name: 'Fulano', avatar: '' } : undefined,
    lastMessage: { content: 'Olá', timestamp: new Date(), sender: 'contact' },
    unreadCount: 0,
    status: 'open',
    priority: 'medium',
    channel: 'whatsapp',
    tags: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  } as unknown as Conversation;
}

function renderHeader(opts: {
  status?: string | null;
  donoId?: string | null;
  onAssume?: () => Promise<void> | void;
  onReturn?: () => Promise<void> | void;
}) {
  render(
    <BrowserRouter>
      <TooltipProvider>
        <ChatPanelHeader
          conversation={makeConversation(opts)}
          isContactTyping={false}
          showAIAssistant={false}
          voiceId="voice-1"
          speed={1}
          onToggleAIAssistant={vi.fn()}
          onOpenSearch={vi.fn()}
          onOpenTransfer={vi.fn()}
          onOpenSchedule={vi.fn()}
          onVoiceChange={vi.fn()}
          onSpeedChange={vi.fn()}
          onAssumeConversation={opts.onAssume}
          onReturnToQueue={opts.onReturn}
          currentProfileId={MEU}
        />
      </TooltipProvider>
    </BrowserRouter>
  );
}

beforeEach(() => vi.clearAllMocks());

describe('ChatPanelHeader — assumir / devolver à fila (IA-108)', () => {
  it('conversa sem dono oferece "Assumir conversa" e não oferece "Devolver à fila"', () => {
    renderHeader({ onAssume: vi.fn(), onReturn: vi.fn() });
    expect(screen.getByRole('button', { name: 'Assumir conversa' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Devolver à fila' })).not.toBeInTheDocument();
  });

  it('conversa de outro atendente oferece "Assumir conversa" (admin/supervisor toma por cima)', () => {
    renderHeader({ donoId: 'perfil-outro', onAssume: vi.fn(), onReturn: vi.fn() });
    expect(screen.getByRole('button', { name: 'Assumir conversa' })).toBeInTheDocument();
  });

  it('conversa MINHA oferece "Devolver à fila" e não oferece "Assumir conversa"', () => {
    renderHeader({ donoId: MEU, onAssume: vi.fn(), onReturn: vi.fn() });
    expect(screen.getByRole('button', { name: 'Devolver à fila' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Assumir conversa' })).not.toBeInTheDocument();
  });

  it('conversa resolvida não oferece nenhuma das duas ações', () => {
    renderHeader({ status: 'resolved', onAssume: vi.fn(), onReturn: vi.fn() });
    expect(screen.queryByRole('button', { name: 'Assumir conversa' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Devolver à fila' })).not.toBeInTheDocument();
  });

  it('o clique em "Assumir conversa" chama a RPC com o contact id', () => {
    const onAssume = vi.fn().mockResolvedValue(undefined);
    renderHeader({ onAssume, onReturn: vi.fn() });
    fireEvent.click(screen.getByRole('button', { name: 'Assumir conversa' }));
    expect(onAssume).toHaveBeenCalledWith('c-1');
  });

  it('o clique em "Devolver à fila" chama a RPC com o contact id', () => {
    const onReturn = vi.fn().mockResolvedValue(undefined);
    renderHeader({ donoId: MEU, onAssume: vi.fn(), onReturn });
    fireEvent.click(screen.getByRole('button', { name: 'Devolver à fila' }));
    expect(onReturn).toHaveBeenCalledWith('c-1');
  });

  it('recusa da RPC (fora da fila) aparece no menu em vez de sumir em silêncio', async () => {
    const onAssume = vi.fn().mockRejectedValue(new Error('not_authorized'));
    renderHeader({ onAssume, onReturn: vi.fn() });
    fireEvent.click(screen.getByRole('button', { name: 'Assumir conversa' }));
    await waitFor(() =>
      expect(screen.getByText(/Não foi possível assumir/i)).toBeInTheDocument()
    );
  });
});
