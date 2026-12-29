/**
 * C16 — navegação por teclado nas mensagens ligada de ponta a ponta.
 *
 * `useChatKeyboardNavigation` existia pronto e testado, mas nenhum componente vivo o
 * importava: o recurso nunca chegou ao usuário porque faltava o destaque de "mensagem
 * selecionada" na lista (`docs/pendencias/ca-digo-morto-de-ui-c16.md`). Este teste prova o
 * caminho REAL — ChatPanel → ChatMessagesArea → MessageBubble:
 *   - `j` / `ArrowDown` movem a seleção e o balão selecionado ganha `data-keyboard-selected`;
 *   - Ctrl+K NÃO é sequestrado pela navegação (continua da busca global, e nada é selecionado);
 *   - `r` com mensagem selecionada chama o MESMO handler de responder que a bolha usa.
 *
 * Só os componentes fora do caminho (cabeçalho, painéis, mídia, reações) estão mockados; a
 * área de mensagens, a virtualização e o balão são os de produção.
 */
import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatPanel } from '../ChatPanel';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useGlobalSearchShortcut } from '@/hooks/ui/useGlobalSearchShortcut';
import type { Conversation, Message } from '@/types/chat';

const mocks = vi.hoisted(() => ({
  toast: vi.fn(),
  logStub: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const ALTURA_ITEM = 120;

/** jsdom não mede layout: o virtualizador precisa de alturas para renderizar as linhas. */
class ResizeObserverMock {
  private cb: ResizeObserverCallback;
  constructor(cb: ResizeObserverCallback) {
    this.cb = cb;
  }
  observe(target: Element) {
    setTimeout(() => {
      this.cb(
        [
          {
            target,
            contentRect: {
              height: ALTURA_ITEM, width: 800, top: 0, left: 0,
              bottom: ALTURA_ITEM, right: 800, x: 0, y: 0, toJSON: () => ({}),
            } as DOMRectReadOnly,
            borderBoxSize: [{ blockSize: ALTURA_ITEM, inlineSize: 800 }],
            contentBoxSize: [{ blockSize: ALTURA_ITEM, inlineSize: 800 }],
            devicePixelContentBoxSize: [],
          },
        ],
        this,
      );
    }, 0);
  }
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  (window as unknown as { ResizeObserver: typeof ResizeObserverMock }).ResizeObserver = ResizeObserverMock;
  (Element.prototype as unknown as { scrollTo: unknown }).scrollTo = vi.fn();
  Object.defineProperty(Element.prototype, 'clientHeight', { get: () => 600, configurable: true });
});

vi.mock('@/integrations/supabase/client', () => {
  const select = () => ({
    limit: async () => ({ data: [], error: null }),
    eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
    in: async () => ({ data: [], error: null }),
  });
  return {
    supabase: {
      auth: {
        getSession: async () => ({ data: { session: null }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
      },
      rpc: () => ({ select }),
      from: () => ({ select, update: () => ({ eq: () => ({ error: null }) }), insert: async () => ({ error: null }) }),
      storage: { from: () => ({ upload: vi.fn(), getPublicUrl: () => ({ data: null }), remove: vi.fn() }) },
      functions: { invoke: async () => ({ data: null, error: null }) },
    },
  };
});

vi.mock('@/lib/logger', () => ({
  log: mocks.logStub,
  logger: mocks.logStub,
  getLogger: () => mocks.logStub,
  generateCorrelationId: () => 'corr-test',
  getSessionId: () => 'sessao-test',
  logPerformance: (_l: string, fn: () => void) => fn(),
  logAsyncPerformance: async (_l: string, fn: () => Promise<unknown>) => fn(),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));

vi.mock('@/hooks/ui/use-toast', () => ({ toast: mocks.toast, useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ profile: { name: 'Ana' } }) }));

vi.mock('@/hooks/chat/useTypingPresence', () => ({
  useTypingPresence: () => ({ isContactTyping: false, typingUsers: [], handleTypingStart: vi.fn(), handleTypingStop: vi.fn() }),
}));
vi.mock('@/hooks/integrations/useEvolutionApi', () => ({ useEvolutionApi: () => ({ editMessage: vi.fn() }) }));
vi.mock('@/hooks/chat/useQuickReplies', () => ({ useQuickReplies: () => ({ quickReplies: [], incrementUseCount: vi.fn() }) }));
vi.mock('@/hooks/communication/useTextToSpeech', () => ({
  LOCAL_VOICE_ID: 'local',
  useTextToSpeech: () => ({
    speak: vi.fn(), stop: vi.fn(), isLoading: false, isPlaying: false, currentMessageId: null,
    voiceId: '', setVoiceId: vi.fn(), speed: 1, setSpeed: vi.fn(),
  }),
}));
vi.mock('@/hooks/system/useUserSettings', () => ({ useUserSettings: () => ({ settings: {}, updateSettings: vi.fn(), saveSettings: vi.fn() }) }));
vi.mock('@/hooks/chat/useScheduledMessages', () => ({
  useScheduledMessages: () => ({ messages: [], isLoading: false, scheduleMessage: vi.fn(), cancelMessage: vi.fn(), isScheduling: false }),
}));
vi.mock('@/hooks/chat/useMessageSignature', () => ({
  useMessageSignature: () => ({ signatureEnabled: false, agentName: '', toggleSignature: vi.fn(), applySignature: (t: string) => t }),
}));
vi.mock('../useChatMediaSending', () => ({
  useChatMediaSending: () => ({ instanceName: '', initResolve: vi.fn(), handleSendSticker: vi.fn(), handleSendCustomEmoji: vi.fn(), handleSendAudioMeme: vi.fn() }),
}));
vi.mock('@/hooks/chat/useConversationActions', () => ({
  useConversationActions: () => ({ isFavorite: () => false, favoriteContact: vi.fn(), unfavoriteContact: vi.fn(), snoozeConversation: vi.fn() }),
}));
vi.mock('@/vendor/promo-tarefas/hooks/tasks/useMyWorkItems', () => ({
  useMyWorkItems: () => ({ createAndGetId: async () => null }),
  tomorrowAtNine: () => new Date(),
}));
vi.mock('@/hooks/ui/useAmbientColor', () => ({ useAmbientColor: () => ({ className: '', bgTint: undefined }) }));
vi.mock('@/lib/calls/events', () => ({ dispatchStartCall: vi.fn() }));

vi.mock('@/services/realtime.service', () => ({
  RealtimeService: { subscribeToReactions: vi.fn(() => ({ topic: 'mock' })), removeChannel: vi.fn(async () => {}) },
}));
vi.mock('@/services/chat.service', () => ({ ChatService: { deleteMessage: vi.fn(async () => {}) } }));

// Fora do caminho do atalho (cabeçalho, painéis, mídia e reações do balão).
vi.mock('../CRMAutoSync', () => ({ CRMAutoSync: () => null }));
vi.mock('../chat/ChatToolPanels', () => ({ ChatToolPanels: () => null }));
vi.mock('../chat/ChatPanelHeader', () => ({ ChatPanelHeader: () => null }));
vi.mock('../chat/ChatWatermark', () => ({ ChatWatermark: () => null }));
vi.mock('../chat/ChatDragOverlay', () => ({ ChatDragOverlay: () => null }));
vi.mock('../chat/ChatQuickRepliesPopover', () => ({ ChatQuickRepliesPopover: () => null }));
vi.mock('../chat/UnconfirmedMessagesPanel', () => ({ UnconfirmedMessagesPanel: () => null }));
vi.mock('../WhisperMode', () => ({ WhisperMode: () => null }));
vi.mock('../NextBestActionEngine', () => ({ NextBestActionEngine: () => null }));
vi.mock('../TransferDialog', () => ({ default: () => null }));
vi.mock('../AIConversationAssistant', () => ({ default: () => null }));
vi.mock('../CloseConversationDialog', () => ({ default: () => null }));
vi.mock('../GlobalSearch', () => ({ GlobalSearch: () => null }));
vi.mock('@/components/inbox/MessageReactions', () => ({ MessageReactions: () => null, QuickReactionBar: () => null }));
vi.mock('@/components/inbox/chat/MessageHoverToolbar', () => ({ MessageHoverToolbar: () => null }));
vi.mock('@/components/security/QuarantineBadge', () => ({ QuarantineBadge: () => null }));
vi.mock('@/components/mobile/SwipeableMessage', () => ({
  SwipeableMessage: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const conversation = {
  id: 'conv-1',
  contact: { id: 'contato-1', name: 'Maria Silva', phone: '+5511999999999', avatar: '' },
  assignedTo: { name: 'Agente' },
} as unknown as Conversation;

function makeMessage(id: string, conteudo: string): Message {
  return {
    id,
    content: conteudo,
    sender: 'contact',
    senderName: 'Maria Silva',
    timestamp: new Date('2026-12-14T12:00:00Z'),
    type: 'text',
    status: 'read',
  } as Message;
}

const messages = [
  makeMessage('msg-1', 'primeira mensagem'),
  makeMessage('msg-2', 'segunda mensagem'),
  makeMessage('msg-3', 'terceira mensagem'),
];

/** Mesmo listener global de Ctrl+K que o RealtimeInboxView monta. */
function BuscaGlobalDaInbox() {
  const [aberturas, setAberturas] = useState(0);
  useGlobalSearchShortcut({ onOpen: () => setAberturas((n) => n + 1) });
  return <span data-testid="aberturas-busca-global">{aberturas}</span>;
}

async function renderPainel() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <BuscaGlobalDaInbox />
        <ChatPanel conversation={conversation} messages={messages} onSendMessage={vi.fn()} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  // As alturas do virtualizador chegam pelo ResizeObserver (setTimeout 0).
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  await screen.findByText('primeira mensagem');
  return utils;
}

/** Conteúdo do balão que está com o destaque próprio da navegação por teclado. */
function balaoSelecionado(container: HTMLElement): string | null {
  const el = container.querySelector('[data-keyboard-selected="true"]');
  return el ? (el.textContent ?? '') : null;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ChatPanel — navegação por teclado nas mensagens (C16)', () => {
  it('j seleciona a mensagem e o balão ganha data-keyboard-selected', async () => {
    const { container } = await renderPainel();
    expect(balaoSelecionado(container)).toBeNull();

    act(() => { fireEvent.keyDown(document.body, { key: 'j' }); });

    await waitFor(() => expect(balaoSelecionado(container)).toContain('primeira mensagem'));
    expect(container.querySelector('[data-keyboard-selected="true"]')).toHaveAttribute('aria-current', 'true');
  });

  it('ArrowDown avança a seleção para a mensagem seguinte', async () => {
    const { container } = await renderPainel();

    act(() => { fireEvent.keyDown(document.body, { key: 'ArrowDown' }); });
    await waitFor(() => expect(balaoSelecionado(container)).toContain('primeira mensagem'));

    act(() => { fireEvent.keyDown(document.body, { key: 'ArrowDown' }); });
    await waitFor(() => expect(balaoSelecionado(container)).toContain('segunda mensagem'));
  });

  it('Ctrl+K não é sequestrado pela navegação: segue da busca global e nada é selecionado', async () => {
    const { container } = await renderPainel();

    act(() => { fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true }); });

    await waitFor(() => expect(screen.getByTestId('aberturas-busca-global')).toHaveTextContent('1'));
    expect(balaoSelecionado(container)).toBeNull();
  });

  it('r com mensagem selecionada responde a ela (mesmo handler da bolha)', async () => {
    const { container } = await renderPainel();
    // Sem resposta pendente o textarea é o de digitar.
    expect(screen.getByLabelText('Digite sua mensagem')).toBeInTheDocument();

    act(() => { fireEvent.keyDown(document.body, { key: 'j' }); });
    await waitFor(() => expect(balaoSelecionado(container)).toContain('primeira mensagem'));

    act(() => { fireEvent.keyDown(document.body, { key: 'r' }); });

    // `handleReplyToMessage` põe a mensagem em citação: o composer vira "Responder mensagem".
    expect(await screen.findByLabelText('Responder mensagem')).toBeInTheDocument();
  });
});
