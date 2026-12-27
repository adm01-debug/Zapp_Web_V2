/**
 * C16 — a barra de ações rápidas do cabeçalho do chat precisa estar montada.
 *
 * `ChatHeaderToolbar` foi escrito e nunca importado: as mesmas ações existiam
 * só dentro do menu "Mais ações". Aqui prova-se que a barra:
 *  - aparece no desktop e NÃO no celular (lá a entrada continua o menu);
 *  - os botões chamam os mesmos handlers do cabeçalho;
 *  - os botões condicionais (resumo/detalhes) só existem quando o handler existe.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { ReactElement } from 'react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ChatPanelHeader } from '@/components/inbox/chat/ChatPanelHeader';
import type { Conversation } from '@/types/chat';

const h = vi.hoisted(() => ({ isMobile: false }));

vi.mock('@/hooks/ui/use-mobile', () => ({ useIsMobile: () => h.isMobile }));
// ChatPanelHeader renderiza o BusinessHoursBadge; sem mock o hook real
// exigiria QueryClientProvider no wrapper deste arquivo.
vi.mock('@/hooks/business/useBusinessHoursCheck', () => ({ useBusinessHoursCheck: () => ({ data: null, isError: false }) }));
vi.mock('@/hooks/sla/useApplicableSLA', () => ({ useApplicableSLA: () => ({ data: undefined }) }));
vi.mock('@/components/inbox/SLAIndicator', () => ({
  SLAIndicator: () => <div data-testid="sla-indicator" />,
}));
vi.mock('@/hooks/crm/useExternalContact360', () => ({ useExternalContact360: () => ({}) }));
vi.mock('@/hooks/inbox/useConversationHold', () => ({
  useConversationHold: () => ({ holding: false, hold: vi.fn(), release: vi.fn(), loading: false }),
}));
vi.mock('@/lib/popupManager', () => ({ openChatPopup: vi.fn() }));

const conversa = {
  id: 'c-1',
  status: 'open',
  priority: 'normal',
  unreadCount: 0,
  isPinned: false,
  isFavorite: false,
  lastMessage: '',
  lastMessageAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
  contact: { id: 'ct-1', name: 'Cliente Teste', phone: '5511999999999' },
  assignedTo: { id: 'u-1', name: 'Agente' },
} as unknown as Conversation;

function montar(elemento: ReactElement) {
  return render(<TooltipProvider>{elemento}</TooltipProvider>);
}

describe('C16 — barra de ações do cabeçalho', () => {
  it('no desktop monta a barra com as ações do menu', () => {
    h.isMobile = false;
    montar(
      <ChatPanelHeader
        conversation={conversa}
        isContactTyping={false}
        voiceId=""
        speed={1}
        onOpenTransfer={vi.fn()}
        onOpenSchedule={vi.fn()}
        onVoiceChange={vi.fn()}
        onSpeedChange={vi.fn()}
        showAIAssistant={false}
        onToggleAIAssistant={vi.fn()}
        onOpenSearch={vi.fn()}
        onSetActiveTool={vi.fn()}
      />,
    );

    expect(screen.getByTestId('chat-header-toolbar')).toBeTruthy();
    // A barra cabe ou nao pela largura do cabecalho; pela janela (lg:) ela zerava o nome.
    expect(screen.getByTestId('chat-header-toolbar').className).toContain('[@container(min-width:800px)]:flex');
    expect(screen.getByTestId('chat-header-toolbar').className).not.toContain('lg:flex');
    expect(screen.getByRole('button', { name: /Buscar na conversa/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Monitoramento de Objeções' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ajuda dos Universitários' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Visão' })).toBeTruthy();
  });

  it('os botões da barra chamam os handlers do cabeçalho', () => {
    h.isMobile = false;
    const onOpenSearch = vi.fn();
    const onToggleAIAssistant = vi.fn();
    const onSetActiveTool = vi.fn();
    montar(
      <ChatPanelHeader
        conversation={conversa}
        isContactTyping={false}
        voiceId=""
        speed={1}
        onOpenTransfer={vi.fn()}
        onOpenSchedule={vi.fn()}
        onVoiceChange={vi.fn()}
        onSpeedChange={vi.fn()}
        showAIAssistant={false}
        onToggleAIAssistant={onToggleAIAssistant}
        onOpenSearch={onOpenSearch}
        onSetActiveTool={onSetActiveTool}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Buscar na conversa/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Monitoramento de Objeções' }));
    fireEvent.click(screen.getByRole('button', { name: 'Visão' }));

    expect(onOpenSearch).toHaveBeenCalledTimes(1);
    expect(onSetActiveTool).toHaveBeenCalledWith('objections');
    expect(onToggleAIAssistant).toHaveBeenCalledTimes(1);
  });

  it('no celular a barra não é montada (a entrada continua o menu "Mais ações")', () => {
    h.isMobile = true;
    montar(
      <ChatPanelHeader
        conversation={conversa}
        isContactTyping={false}
        voiceId=""
        speed={1}
        onOpenTransfer={vi.fn()}
        onOpenSchedule={vi.fn()}
        onVoiceChange={vi.fn()}
        onSpeedChange={vi.fn()}
        showAIAssistant={false}
        onToggleAIAssistant={vi.fn()}
        onOpenSearch={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('chat-header-toolbar')).toBeNull();
    expect(screen.getByTestId('chat-header-more-actions')).toBeTruthy();
  });

  it('resumo e detalhes só aparecem na barra quando há handler', () => {
    h.isMobile = false;
    const { unmount } = montar(
      <ChatPanelHeader
        conversation={conversa}
        isContactTyping={false}
        voiceId=""
        speed={1}
        onOpenTransfer={vi.fn()}
        onOpenSchedule={vi.fn()}
        onVoiceChange={vi.fn()}
        onSpeedChange={vi.fn()}
        showAIAssistant={false}
        onToggleAIAssistant={vi.fn()}
        onOpenSearch={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Resumo da conversa' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Detalhes do contato' })).toBeNull();
    unmount();

    montar(
      <ChatPanelHeader
        conversation={conversa}
        isContactTyping={false}
        voiceId=""
        speed={1}
        onOpenTransfer={vi.fn()}
        onOpenSchedule={vi.fn()}
        onVoiceChange={vi.fn()}
        onSpeedChange={vi.fn()}
        showAIAssistant={false}
        onToggleAIAssistant={vi.fn()}
        onOpenSearch={vi.fn()}
        onGenerateSummary={vi.fn()}
        onToggleDetails={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Resumo da conversa' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Detalhes do contato' })).toBeTruthy();
  });
});
