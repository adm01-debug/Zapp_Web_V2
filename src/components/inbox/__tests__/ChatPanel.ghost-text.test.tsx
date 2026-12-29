/**
 * CV-061/CV-062 — o texto fantasma do RADAR na caixa de digitação do chat.
 *
 * O hook `useGhostText` e a UI (`GhostTextOverlay`/`GhostTextHint`, já dentro do
 * `ChatInputArea`) existiam desde o plano do copiloto, mas NINGUÉM chamava o hook: o painel
 * montava o composer sem `ghostSuffix` nem `onGhostKeyDown`, então o overlay nunca aparecia
 * (`grep -rn "useGhostText" src` só achava o próprio arquivo e o barrel).
 *
 * Aqui o `ChatPanel` e o `ChatInputArea` são os REAIS; o que é dublado é o cálculo do sufixo
 * (o hook tem teste próprio em src/hooks/copilot/__tests__/useGhostText.test.ts) e a
 * preferência do vendedor. O que se prova é a ligação: as opções que o painel passa ao hook,
 * o sufixo chegando à tela e o Tab do textarea indo para o hook.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatPanel } from '../ChatPanel';
import { TooltipProvider } from '@/components/ui/tooltip';
import type { Conversation, Message } from '@/types/chat';

const mocks = vi.hoisted(() => ({
  toast: vi.fn(),
  logStub: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

// E028: o ChatPanel lê a identidade do atendente pelo AuthProvider; estes testes
// montam o painel isolado, então a sessão vem de um dublê fixo.
vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: { id: 'profile-dono' }, session: null }),
}));

vi.mock('@/integrations/supabase/client', () => {
  const vazio = { select: () => ({ limit: async () => ({ data: [], error: null }), eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) };
  return {
    supabase: {
      rpc: () => vazio,
      from: () => ({ update: () => ({ eq: () => ({ error: null }) }), select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
      storage: { from: () => ({ upload: vi.fn(), getPublicUrl: () => ({ data: null }), remove: vi.fn() }) },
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

vi.mock('@/hooks/ui/use-toast', () => ({ toast: mocks.toast }));
vi.mock('@/hooks/crm/useContactCrmAttributes', () => ({
  useContactCrmAttributes: () => ({ data: null, isLoading: false, isError: false, error: null }),
}));

vi.mock('@/hooks/chat/useTypingPresence', () => ({
  useTypingPresence: () => ({ isContactTyping: false, typingUsers: [], handleTypingStart: vi.fn(), handleTypingStop: vi.fn() }),
}));

vi.mock('@/hooks/integrations/useEvolutionApi', () => ({ useEvolutionApi: () => ({ editMessage: vi.fn() }) }));

vi.mock('@/hooks/chat/useQuickReplies', () => ({ useQuickReplies: () => ({ quickReplies: [], incrementUseCount: vi.fn() }) }));

vi.mock('@/hooks/communication/useTextToSpeech', () => ({
  // VoiceSelector (montado pelo painel) lê a constante da voz do dispositivo.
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

// Hooks de dados do composer que exigem contexto de query fora do escopo deste cartão:
// estão mockados no mesmo contrato consumido por useChatPanelHandlers (não são o caminho sob prova).
vi.mock('@/hooks/chat/useConversationActions', () => ({
  useConversationActions: () => ({ isFavorite: () => false, favoriteContact: vi.fn(), unfavoriteContact: vi.fn(), snoozeConversation: vi.fn() }),
}));

vi.mock('@/vendor/promo-tarefas/hooks/tasks/useMyWorkItems', () => ({
  useMyWorkItems: () => ({ createAndGetId: async () => null }),
  tomorrowAtNine: () => new Date(),
}));

vi.mock('@/hooks/ui/useAmbientColor', () => ({ useAmbientColor: () => ({ className: '', bgTint: undefined }) }));

vi.mock('@/lib/calls/events', () => ({ dispatchStartCall: vi.fn() }));

// Componentes pesados que não participam do caminho do atalho.
vi.mock('../CRMAutoSync', () => ({ CRMAutoSync: () => null }));
vi.mock('../chat/ChatToolPanels', () => ({ ChatToolPanels: () => null }));
vi.mock('../chat/ChatPanelHeader', () => ({ ChatPanelHeader: () => null }));
vi.mock('../chat/ChatMessagesArea', () => ({ ChatMessagesArea: () => null }));
vi.mock('../chat/ChatWatermark', () => ({ ChatWatermark: () => null }));
vi.mock('../chat/ChatDragOverlay', () => ({ ChatDragOverlay: () => null }));
vi.mock('../chat/ChatQuickRepliesPopover', () => ({ ChatQuickRepliesPopover: () => null }));
vi.mock('../chat/UnconfirmedMessagesPanel', () => ({ UnconfirmedMessagesPanel: () => null }));
vi.mock('../WhisperMode', () => ({ WhisperMode: () => null }));
vi.mock('../NextBestActionEngine', () => ({ NextBestActionEngine: () => null }));
vi.mock('../TransferDialog', () => ({ default: () => null }));
vi.mock('../AIConversationAssistant', () => ({ default: () => null }));
vi.mock('../CloseConversationDialog', () => ({ default: () => null }));

// Busca global do diálogo do composer: marcador observável em vez do painel real.
vi.mock('../GlobalSearch', () => ({
  GlobalSearch: ({ open }: { open?: boolean }) => (open ? <div data-testid="busca-global-do-composer" /> : null),
}));

// Cálculo do sufixo e preferência do vendedor: dublados; o caminho sob prova é a ligação.
const ghost = vi.hoisted(() => ({
  opcoes: { current: null as null | Record<string, unknown> },
  sufixo: '',
  handleKeyDown: vi.fn((_e: { key: string }) => false),
}));

vi.mock('@/hooks/copilot/useGhostText', () => ({
  useGhostText: (opcoes: Record<string, unknown>) => {
    ghost.opcoes.current = opcoes;
    return {
      ghostSuffix: ghost.sufixo,
      dismiss: vi.fn(),
      accept: vi.fn(),
      handleKeyDown: ghost.handleKeyDown,
      suspended: false,
      loading: false,
    };
  },
}));

const conversation = {
  id: 'conv-1',
  contact: { id: 'contato-1', name: 'Maria Silva', phone: '+5511999999999', avatar: '' },
  assignedTo: { name: 'Agente' },
} as unknown as Conversation;

function renderPainel() {
  return render(
    <TooltipProvider>
      <ChatPanel conversation={conversation} messages={[] as Message[]} onSendMessage={vi.fn()} />
    </TooltipProvider>,
  );
}

function textarea() {
  return screen.getByLabelText('Digite sua mensagem') as HTMLTextAreaElement;
}

beforeEach(() => {
  vi.clearAllMocks();
  ghost.opcoes.current = null;
  ghost.sufixo = '';
  ghost.handleKeyDown.mockReturnValue(false);
});

describe('ChatPanel — ghost text ligado ao composer (CV-061/CV-062)', () => {
  it('passa ao hook o rascunho e o contato da conversa aberta', () => {
    renderPainel();

    fireEvent.change(textarea(), { target: { value: 'Bom dia, pode' } });

    expect(ghost.opcoes.current).toMatchObject({
      inputValue: 'Bom dia, pode',
      contactId: 'contato-1',
      contactName: 'Maria Silva',
      commandMenuOpen: false,
    });
  });

  it('o sufixo do modelo aparece em cinza no composer, com a dica do Tab', () => {
    ghost.sufixo = ' confirmar a quantidade?';
    renderPainel();

    fireEvent.change(textarea(), { target: { value: 'Bom dia, pode' } });

    // O overlay é aria-hidden (camada visual atrás do textarea): a prova é o texto cinza
    // montado no mesmo container do campo.
    expect(textarea().parentElement).toHaveTextContent('confirmar a quantidade?');
    expect(screen.getByLabelText('Tab para aceitar, Esc para descartar')).toBeInTheDocument();
  });

  it('sem sufixo não há overlay nem dica (estado vazio)', () => {
    renderPainel();

    fireEvent.change(textarea(), { target: { value: 'Bom dia' } });

    expect(screen.queryByLabelText('Tab para aceitar, Esc para descartar')).not.toBeInTheDocument();
  });

  it('o Tab do textarea vai primeiro para o ghost text', () => {
    ghost.sufixo = ' confirmar?';
    ghost.handleKeyDown.mockReturnValue(true);
    renderPainel();

    fireEvent.keyDown(textarea(), { key: 'Tab' });

    expect(ghost.handleKeyDown).toHaveBeenCalled();
    expect(ghost.handleKeyDown.mock.calls[0][0].key).toBe('Tab');
  });

  it('aceitar o sufixo preenche o rascunho do composer', () => {
    ghost.sufixo = ' confirmar?';
    renderPainel();

    const onAccept = (ghost.opcoes.current as { onAccept: (t: string) => void }).onAccept;
    fireEvent.change(textarea(), { target: { value: 'Bom dia, pode' } });
    act(() => onAccept('Bom dia, pode confirmar?'));

    expect(textarea().value).toBe('Bom dia, pode confirmar?');
  });
});
