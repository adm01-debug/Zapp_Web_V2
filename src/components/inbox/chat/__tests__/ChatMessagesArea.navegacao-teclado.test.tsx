/**
 * C-16: navegação por teclado nas mensagens.
 *
 * O hook `useChatKeyboardNavigation` existia pronto e testado, mas a lista não
 * destacava a mensagem sob o cursor — `r` responderia a uma mensagem invisível.
 * Este teste cobre o consumidor real (ChatMessagesArea):
 *   - a seleção aquece na última mensagem e destaca UMA bolha só;
 *   - `r` responde exatamente a mensagem destacada;
 *   - `Esc` apaga o destaque;
 *   - digitar no campo de mensagem não navega (atalho só fora do input).
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import type { ComponentProps } from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Message } from '@/types/chat';
import { ChatMessagesArea } from '../ChatMessagesArea';

const ALTURA_ITEM = 120;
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

const scrollToSpy = vi.fn();

beforeAll(() => {
  (window as unknown as { ResizeObserver: typeof ResizeObserverMock }).ResizeObserver = ResizeObserverMock;
  (Element.prototype as unknown as { scrollTo: unknown }).scrollTo = scrollToSpy;
  Object.defineProperty(Element.prototype, 'clientHeight', { get: () => 600, configurable: true });
});

vi.mock('../MessageBubble', () => ({
  MessageBubble: ({ message, selectedMessageId }: { message: { id: string }; selectedMessageId?: string | null }) => (
    <div
      data-testid="bubble"
      data-message-id={message.id}
      data-kb={selectedMessageId === message.id ? '1' : '0'}
      style={{ height: ALTURA_ITEM }}
    />
  ),
}));

vi.mock('@/services/realtime.service', () => ({
  RealtimeService: {
    subscribeToReactions: vi.fn(() => ({ topic: 'mock' })),
    removeChannel: vi.fn(async () => {}),
  },
}));

vi.mock('@/services/chat.service', () => ({
  ChatService: { deleteMessage: vi.fn(async () => {}) },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }) },
    from: () => ({
      select: () => ({ in: () => Promise.resolve({ data: [], error: null }) }),
    }),
  },
}));

function makeMessage(id: string, sender: 'contact' | 'agent'): Message {
  return {
    id,
    content: `mensagem ${id}`,
    sender,
    senderName: sender === 'agent' ? 'Agente' : 'Contato',
    timestamp: new Date('2026-12-13T12:00:00Z'),
    status: 'delivered',
    type: 'text',
  } as unknown as Message;
}

type AreaProps = ComponentProps<typeof ChatMessagesArea>;

function makeProps(messages: Message[]): AreaProps {
  return {
    messages,
    isContactTyping: false,
    typingUserName: 'Contato',
    ttsLoading: false,
    ttsPlaying: false,
    ttsMessageId: null,
    onSpeak: vi.fn(),
    onStop: vi.fn(),
    onReply: vi.fn(),
    onForward: vi.fn(),
    onCopy: vi.fn(),
    onScrollToMessage: vi.fn(),
    onInteractiveButtonClick: vi.fn(),
  };
}

function renderArea(props: AreaProps) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ChatMessagesArea {...props} />
    </QueryClientProvider>,
  );
}

function destacada(): HTMLElement[] {
  return screen.getAllByTestId('bubble').filter(b => b.getAttribute('data-kb') === '1');
}

beforeEach(() => {
  scrollToSpy.mockClear();
});

describe('ChatMessagesArea — navegação por teclado', () => {
  it('↑ destaca a última mensagem, ↑ de novo sobe e `r` responde a mensagem destacada', async () => {
    const props = makeProps([
      makeMessage('msg-1', 'contact'),
      makeMessage('msg-2', 'agent'),
      makeMessage('msg-3', 'contact'),
    ]);
    renderArea(props);
    await waitFor(() => expect(screen.getAllByTestId('bubble')).toHaveLength(3));
    expect(destacada()).toHaveLength(0);

    fireEvent.keyDown(window, { key: 'ArrowUp' });
    await waitFor(() => expect(destacada()).toHaveLength(1));
    expect(destacada()[0].getAttribute('data-message-id')).toBe('msg-3');

    fireEvent.keyDown(window, { key: 'ArrowUp' });
    await waitFor(() => expect(destacada()[0].getAttribute('data-message-id')).toBe('msg-2'));

    fireEvent.keyDown(window, { key: 'r' });
    await waitFor(() => expect(props.onReply).toHaveBeenCalledTimes(1));
    expect((props.onReply as ReturnType<typeof vi.fn>).mock.calls[0][0].id).toBe('msg-2');
  });

  it('Esc apaga o destaque', async () => {
    renderArea(makeProps([makeMessage('msg-1', 'contact'), makeMessage('msg-2', 'agent')]));
    await waitFor(() => expect(screen.getAllByTestId('bubble')).toHaveLength(2));

    fireEvent.keyDown(window, { key: 'End' });
    await waitFor(() => expect(destacada()).toHaveLength(1));

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(destacada()).toHaveLength(0));
  });

  it('digitar no campo de mensagem não move a navegação', async () => {
    renderArea(makeProps([makeMessage('msg-1', 'contact'), makeMessage('msg-2', 'agent')]));
    await waitFor(() => expect(screen.getAllByTestId('bubble')).toHaveLength(2));

    const input = document.createElement('textarea');
    document.body.appendChild(input);
    input.focus();
    fireEvent.keyDown(input, { key: 'j' });

    expect(destacada()).toHaveLength(0);
    input.remove();
  });
});