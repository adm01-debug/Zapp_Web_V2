/**
 * IA-108 — "Pausar o robô" / "Liberar o robô" no MENU do cabeçalho.
 *
 * `hold_conversation` e `release_conversation_ownership` existem no banco desde
 * 29/11 e o `chatbot-l1` já consulta a posse antes de responder
 * (`supabase/functions/chatbot-l1/index.ts:157-166`), mas nenhuma tela
 * registrava posse: em produção `conversation_ownership` tem 0 linhas. Este
 * teste trava o contrato da UI:
 * 1) com conexão, a conversa ativa oferece "Pausar o robô (30 min)";
 * 2) com a posse de pé, oferece "Liberar o robô";
 * 3) contato sem conexão de WhatsApp não oferece a ação;
 * 4) conversa resolvida/arquivada não oferece a ação;
 * 5) o clique chama a RPC correspondente;
 * 6) recusa por permissão aparece no menu em vez de sumir em silêncio.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ChatPanelHeader } from '../ChatPanelHeader';
import { Conversation } from '@/types/chat';
import { TooltipProvider } from '@/components/ui/tooltip';
import { BrowserRouter } from 'react-router-dom';

const h = vi.hoisted(() => {
  const estado = { isHeld: false, temConexao: true, isSaving: false };
  const pausarRobo = vi.fn(async (_min: number) => '2026-12-06T18:00:00Z' as string | null);
  const liberarRobo = vi.fn(async () => true);
  return { estado, pausarRobo, liberarRobo };
});

vi.mock('@/hooks/inbox/useConversationHold', () => ({
  useConversationHold: () => ({
    isHeld: h.estado.isHeld,
    temConexao: h.estado.temConexao,
    isLoading: false,
    pausarRobo: h.pausarRobo,
    liberarRobo: h.liberarRobo,
    isSaving: h.estado.isSaving,
  }),
}));
// ChatPanelHeader renderiza o BusinessHoursBadge; sem mock o hook real
// exigiria QueryClientProvider no wrapper deste arquivo.
vi.mock('@/hooks/business/useBusinessHoursCheck', () => ({ useBusinessHoursCheck: () => ({ data: null, isError: false }) }));
vi.mock('@/hooks/sla/useApplicableSLA', () => ({ useApplicableSLA: () => ({ data: null }) }));
vi.mock('@/hooks/ui/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('@/hooks/crm/useExternalContact360', () => ({ useExternalContact360: () => ({ data: null }) }));
vi.mock('@/lib/popupManager', () => ({ openChatPopup: vi.fn() }));
vi.mock('@/components/inbox/SLAIndicator', () => ({ SLAIndicator: () => null }));
vi.mock('@/components/inbox/SpeedSelector', () => ({ SpeedSelector: () => null }));
vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuItem: ({ children, onClick, disabled }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean }) => (
    <button type="button" onClick={onClick} disabled={disabled}>{children}</button>
  ),
  DropdownMenuSeparator: () => <hr />,
}));

function makeConversation(status: string | null = 'open'): Conversation {
  return {
    id: 'conv-1',
    contact: { id: 'c-1', name: 'Maria Silva', phone: '+5511999999999', avatar: '', conversation_status: status },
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

function renderHeader(status: string | null = 'open') {
  render(
    <BrowserRouter>
      <TooltipProvider>
        <ChatPanelHeader
          conversation={makeConversation(status)}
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
        />
      </TooltipProvider>
    </BrowserRouter>
  );
}

describe('ChatPanelHeader — pausar e liberar o robô (IA-108)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.estado.isHeld = false;
    h.estado.temConexao = true;
    h.estado.isSaving = false;
    h.pausarRobo.mockResolvedValue('2026-12-06T18:00:00Z');
    h.liberarRobo.mockResolvedValue(true);
  });

  it('conversa ativa com conexão oferece "Pausar o robô (30 min)"', () => {
    renderHeader();
    expect(screen.getByRole('button', { name: 'Pausar o robô (30 min)' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Liberar o robô' })).not.toBeInTheDocument();
  });

  it('com a posse do atendente de pé, oferece "Liberar o robô"', () => {
    h.estado.isHeld = true;
    renderHeader();
    expect(screen.getByRole('button', { name: 'Liberar o robô' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pausar o robô/ })).not.toBeInTheDocument();
  });

  it('contato sem conexão de WhatsApp não oferece a ação', () => {
    h.estado.temConexao = false;
    renderHeader();
    expect(screen.queryByRole('button', { name: /Pausar o robô/ })).not.toBeInTheDocument();
  });

  it('conversa resolvida não oferece a ação', () => {
    renderHeader('resolved');
    expect(screen.queryByRole('button', { name: /Pausar o robô/ })).not.toBeInTheDocument();
  });

  it('o clique grava a posse por 30 minutos', async () => {
    renderHeader();
    fireEvent.click(screen.getByRole('button', { name: 'Pausar o robô (30 min)' }));
    await waitFor(() => expect(h.pausarRobo).toHaveBeenCalledWith(30));
    expect(h.liberarRobo).not.toHaveBeenCalled();
  });

  it('o clique em "Liberar o robô" encerra a posse', async () => {
    h.estado.isHeld = true;
    renderHeader();
    fireEvent.click(screen.getByRole('button', { name: 'Liberar o robô' }));
    await waitFor(() => expect(h.liberarRobo).toHaveBeenCalled());
    expect(h.pausarRobo).not.toHaveBeenCalled();
  });

  it('sem posse registrada, o "Liberar" avisa em vez de dizer que deu certo', async () => {
    h.estado.isHeld = true;
    h.liberarRobo.mockResolvedValue(false);
    renderHeader();
    fireEvent.click(screen.getByRole('button', { name: 'Liberar o robô' }));
    await waitFor(() => expect(screen.getByText(/Não havia pausa registrada/i)).toBeInTheDocument());
  });

  it('recusa por permissão aparece no menu em vez de sumir em silêncio', async () => {
    h.pausarRobo.mockRejectedValue({ code: '42501', message: 'contato fora do escopo do usuário' });
    renderHeader();
    fireEvent.click(screen.getByRole('button', { name: 'Pausar o robô (30 min)' }));
    await waitFor(() => expect(screen.getByText(/permiss/i)).toBeInTheDocument());
  });
});
