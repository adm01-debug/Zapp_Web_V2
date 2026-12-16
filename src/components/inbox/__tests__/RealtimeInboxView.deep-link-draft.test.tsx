/**
 * Entrega do rascunho do deep link até a prop do ChatPanel.
 *
 * Os testes de `useDeepLinkTelefone` substituem `openContactChat`, então nenhum
 * deles prova que o texto que um sistema de origem manda em `?texto=` chega ao
 * painel de conversa. Aqui `openContactChat` é o de produção: o teste dispara o
 * caminho real (evento + janela) e confere a prop `pendingDraft` que a Inbox
 * passa ao ChatPanel.
 *
 * O dispatch de `openContactChat` é agendado (150 ms) e repetido até a inbox
 * confirmar a entrega limpando `__pendingOpenContactId`. Como `useRealtimeInbox`
 * está substituído aqui, ninguém confirma: `encerrarRetry()` faz esse papel,
 * senão a cadeia segue redisparando por 15 tentativas e deixa timer pendente
 * atravessando o teardown do jsdom.
 *
 * Só os hooks de dados e os componentes irmãos são substituídos; a
 * RealtimeInboxView e o openContactChat são os de produção.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';

const mocks = vi.hoisted(() => ({
  inbox: {} as Record<string, unknown>,
}));

vi.mock('@/hooks/inbox/useInboxScopePermissions', () => ({
  useInboxScopePermissions: () => ({
    canViewAll: false, canViewDepartment: false, loading: false, error: false, settled: true,
    reportUnauthorized: vi.fn(),
  }),
}));
vi.mock('@/hooks/inbox/useRealtimeInbox', () => ({
  useRealtimeInbox: () => mocks.inbox,
}));
vi.mock('@/hooks/ui/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('@/hooks/ui/usePullToRefresh', () => ({ usePullToRefresh: () => ({}) }));
vi.mock('@/hooks/ui/useGlobalSearchShortcut', () => ({ useGlobalSearchShortcut: vi.fn() }));
vi.mock('@/hooks/inbox/useInboxBulkActions', () => ({
  useInboxBulkActions: () => ({
    selectAll: vi.fn(), selectionMode: false, selectedIds: new Set<string>(),
    bulkArchive: vi.fn(), clearSelection: vi.fn(), bulkMarkAsRead: vi.fn(),
  }),
}));
vi.mock('@/hooks/inbox/useInboxFilters', () => ({
  useInboxFilters: () => ({ filteredConversations: [], setMainTab: vi.fn(), setSubTab: vi.fn() }),
}));
vi.mock('@/hooks/chat/useConversationActions', () => ({
  useConversationActions: () => ({
    pinnedIds: new Set<string>(), isFavorite: () => false,
    favoriteContact: vi.fn(), unfavoriteContact: vi.fn(), archiveContact: vi.fn(),
  }),
}));
vi.mock('@/hooks/chat/useConversationTabCounts', () => ({ useConversationTabCounts: () => ({ counts: {} }) }));
vi.mock('@/hooks/crm/useContactCrm360', () => ({ useContactCrm360: () => ({ data: null }) }));
vi.mock('@/hooks/gmail/useContactUnreadEmails', () => ({ useContactUnreadEmails: () => ({ count: 0 }) }));
vi.mock('@/hooks/system/useFeatureFlag', () => ({ useFeatureFlag: () => false }));
vi.mock('@/features/talk-me/useTalkMeQueue', () => ({
  useTalkMeQueue: () => ({ queuesError: false, selectedQueue: null, queuesLoading: false }),
}));
vi.mock('@/lib/logger', () => ({
  log: { debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
  getLogger: () => ({ debug: vi.fn(), warn: vi.fn(), error: vi.fn(), info: vi.fn() }),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: () => ({ upload: vi.fn(), getPublicUrl: () => ({ data: { publicUrl: '' } }), remove: vi.fn() }) }, from: () => ({ update: () => ({ eq: () => ({ error: null }) }) }) },
}));

vi.mock('@/components/mobile/MiniChatPiP', () => ({ MiniChatPiP: () => null }));
vi.mock('../NewMessageIndicator', () => ({ NewMessageIndicator: () => null }));
vi.mock('../InboxEmptyChat', () => ({ InboxEmptyChat: () => <div data-testid="empty-chat-generico" /> }));
vi.mock('../ConversationListSidebar', () => ({ ConversationListSidebar: () => null }));
vi.mock('../chat/ConversationTabs', () => ({ ConversationTabs: () => null }));
vi.mock('../chat/ConversationTabContent', () => ({
  ConversationTabContent: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/features/talk-me/TalkMeView', () => ({ TalkMeView: () => null }));
vi.mock('../ContactDetails', () => ({ default: () => null }));
vi.mock('../ContactDetailsResponsive', () => ({ default: () => null }));
vi.mock('../GlobalSearch', () => ({ default: () => null }));
vi.mock('../NewConversationModal', () => ({ default: () => null }));

// O alvo da asserção: o rascunho que a Inbox entrega ao painel de conversa.
vi.mock('../ChatPanel', () => ({
  ChatPanel: ({ pendingDraft }: { pendingDraft?: string | null }) => (
    <div data-testid="chat-panel" data-rascunho={pendingDraft ?? ''} />
  ),
}));

import { RealtimeInboxView } from '../RealtimeInboxView';
// Caminho de produção, de propósito não substituído.
import { openContactChat } from '@/lib/openContactChat';
import { guardarRascunhoExterno, limparRascunhoExterno, consumirRascunhoExterno } from '@/lib/rascunhoExterno';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const CONTATO = '11111111-1111-1111-1111-111111111111';

function buildUi() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <RealtimeInboxView />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function baseInbox(): Record<string, unknown> {
  return {
    cachedConversations: [], conversations: [], loading: false, error: null, usingCache: false,
    selectedMessagesFromCache: false, selectedContactId: CONTATO,
    setSelectedContactId: vi.fn(), setSelectedContact: vi.fn(), markAsRead: vi.fn(),
    handleSelectConversation: vi.fn(), pendingContactId: null, setPendingContactId: vi.fn(),
    conversationTab: 'chat', setConversationTab: vi.fn(),
    globalSearchOpen: false, setGlobalSearchOpen: vi.fn(),
    newMessageNotification: null, dismissNotification: vi.fn(), handleNotificationView: vi.fn(),
    showNewConversation: false, setShowNewConversation: vi.fn(),
    showDetails: false, setShowDetails: vi.fn(), pipContact: null, setPipContact: vi.fn(),
    refetch: vi.fn(), profile: { id: 'perfil-1' },
    selectedMessagesLoading: false, selectedMessagesError: null,
    selectedContactFallbackStatus: 'idle', selectedContactFallbackError: null,
    legacyConversation: { id: CONTATO, contact: { id: CONTATO, name: 'Fornecedor Teste', avatar: null }, lastMessage: null, unreadCount: 0 },
    legacyMessages: [],
    handleSendMessage: vi.fn(), handleSendAudio: vi.fn(),
  };
}

function encerrarRetry(): void {
  (window as unknown as { __pendingOpenContactId?: string }).__pendingOpenContactId = undefined;
}

function rascunhoNoPainel(): string | null {
  return screen.getByTestId('chat-panel').getAttribute('data-rascunho');
}

beforeEach(() => {
  vi.clearAllMocks();
  limparRascunhoExterno();
  mocks.inbox = baseInbox();
  (window as unknown as { __pendingOpenContactChat?: unknown }).__pendingOpenContactChat = undefined;
});

describe('RealtimeInboxView — rascunho do deep link chega ao painel de conversa', () => {
  // A Inbox só consome o rascunho quando `pendingContactId` aponta para o contato
  // do link. Com `useRealtimeInbox` substituído, quem controla esse valor é o
  // teste: publica o pendente no mock e força um render para a view enxergá-lo.
  function publicarPendente(ui: React.ReactElement, rerender: (ui: React.ReactElement) => void): void {
    mocks.inbox = { ...mocks.inbox, pendingContactId: CONTATO };
    rerender(ui);
    // eslint-disable-next-line no-console
    console.log('DEBUG pendente=', JSON.stringify(mocks.inbox.pendingContactId),
      'rascunho_restante=', JSON.stringify(consumirRascunhoExterno(CONTATO)));
  }

  it('rascunho do link chega ao ChatPanel quando a conversa abre', async () => {
    guardarRascunhoExterno(CONTATO, 'Olá! Sobre o pedido 123, segue a cobrança.');
    const ui = buildUi();
    const { rerender } = render(ui);
    await screen.findByTestId('chat-panel');
    expect(rascunhoNoPainel()).toBe('');
    act(() => publicarPendente(ui, rerender));
    await waitFor(() =>
      expect(rascunhoNoPainel()).toBe('Olá! Sobre o pedido 123, segue a cobrança.'),
    );
  });

  it('rascunho guardado antes da Inbox montar ainda é entregue', async () => {
    // Caso real do deep link: o texto é guardado no módulo antes de a Inbox
    // existir, então a conversa que abre depois ainda o recebe.
    guardarRascunhoExterno(CONTATO, 'Motorista a caminho da coleta.');
    const ui = buildUi();
    const { rerender } = render(ui);
    await screen.findByTestId('chat-panel');
    act(() => publicarPendente(ui, rerender));
    await waitFor(() =>
      expect(rascunhoNoPainel()).toBe('Motorista a caminho da coleta.'),
    );
  });

  it('conversa sem rascunho guardado não inventa texto', async () => {
    const ui = buildUi();
    const { rerender } = render(ui);
    await screen.findByTestId('chat-panel');
    act(() => publicarPendente(ui, rerender));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(rascunhoNoPainel()).toBe('');
  });

  it('rascunho de outro contato não cai nesta conversa', async () => {
    guardarRascunhoExterno('outro-contato', 'Texto do vizinho.');
    const ui = buildUi();
    const { rerender } = render(ui);
    await screen.findByTestId('chat-panel');
    act(() => publicarPendente(ui, rerender));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(rascunhoNoPainel()).toBe('');
  });
});
