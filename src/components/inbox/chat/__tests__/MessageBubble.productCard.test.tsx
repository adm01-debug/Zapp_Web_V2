/**
 * FID-45 / SL-200 — cartão do produto dentro do balão da mensagem.
 *
 * O envio de produto pelo catálogo criava só texto/imagem: reler a conversa
 * nunca mostrava o produto como cartão. O cartão vem de
 * `messages.media_meta.product_card` e, ao ser clicado, abre o detalhe do
 * catálogo carregando o produto sob demanda — nunca no render do balão.
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MessageBubble } from '../MessageBubble';
import { Message } from '@/types/chat';

const mockUseExternalProduct = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/integrations/useExternalCatalog', () => ({
  useExternalProduct: (...args: unknown[]) => mockUseExternalProduct(...args),
}));

vi.mock('@/components/catalog/ProductDetailDialog', () => ({
  ProductDetailDialog: ({ open, product }: { open: boolean; product: { name: string } }) =>
    open ? <div data-testid="detail-dialog">{product.name}</div> : null,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }), insert: async () => ({ error: null }) }),
    storage: { from: () => ({ upload: async () => ({ error: null }), getPublicUrl: () => ({ data: { publicUrl: '' } }), remove: async () => ({ error: null }) }) },
    functions: { invoke: async () => ({ data: null, error: null }) },
  },
}));

vi.mock('@/hooks/ui/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ profile: { name: 'Ana' } }) }));
vi.mock('@/lib/logger', () => ({
  getLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));
vi.mock('@/components/mobile/SwipeableMessage', () => ({
  SwipeableMessage: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/ui/motion', () => ({
  motion: {
    div: ({ children, whileHover: _w, transition: _t, ...rest }: React.HTMLAttributes<HTMLDivElement> & Record<string, unknown>) => <div {...rest}>{children}</div>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/inbox/DeletedMessagePlaceholder', () => ({ DeletedMessagePlaceholder: () => null }));
vi.mock('@/components/inbox/TypingIndicator', () => ({ TypingIndicator: () => null }));
vi.mock('@/components/inbox/ImagePreview', () => ({ MessageImage: () => <div data-testid="message-image" /> }));
vi.mock('@/components/inbox/MediaPreview', () => ({ DocumentPreview: () => null, VideoPreview: () => null }));
vi.mock('@/components/inbox/AudioMessagePlayer', () => ({ AudioMessagePlayer: () => null }));
vi.mock('@/components/inbox/InteractiveMessage', () => ({ InteractiveMessageDisplay: () => null, ButtonResponseBadge: () => null }));
vi.mock('@/components/inbox/ReplyQuote', () => ({ QuotedMessage: () => null }));
vi.mock('@/components/inbox/TextToSpeechButton', () => ({ TextToSpeechButton: () => null }));
vi.mock('@/components/inbox/MessageReactions', () => ({ MessageReactions: () => null, QuickReactionBar: () => null }));
vi.mock('@/components/inbox/chat/HighlightedText', () => ({ HighlightedText: ({ text }: { text: string }) => <>{text}</> }));
vi.mock('@/components/inbox/chat/MessageHoverToolbar', () => ({ MessageHoverToolbar: () => null }));
vi.mock('@/components/security/QuarantineBadge', () => ({ QuarantineBadge: () => null }));
vi.mock('@/components/inbox/chat/LinkPreviewCard', () => ({ LinkPreviewCard: () => null }));
vi.mock('@/components/ui/avatar', () => ({ Avatar: () => null, AvatarFallback: () => null, AvatarImage: () => null }));

const CARD = {
  productId: 'prod-1',
  name: 'Caneta Bambu',
  sku: 'CB-001',
  variantLabel: 'Azul',
  salePrice: 12.5,
  imageUrl: 'https://cdn.exemplo/caneta.png',
  catalog: 'promogifts',
};

function linha(overrides: Partial<Message>): Message {
  return {
    id: 'm-fid45',
    content: 'Olha esse produto',
    sender: 'agent',
    timestamp: new Date(2026, 11, 22, 12, 0, 0),
    type: 'text',
    status: 'sent',
    ...overrides,
  } as Message;
}

function renderBubble(overrides: Partial<Message>) {
  return render(
    <MessageBubble
      message={linha(overrides)}
      isFirstInGroup
      isLastInGroup
      ttsLoading={false}
      ttsPlaying={false}
      ttsMessageId={null}
      onSpeak={vi.fn()}
      onStop={vi.fn()}
      onReply={vi.fn()}
      onForward={vi.fn()}
      onCopy={vi.fn()}
      onScrollToMessage={vi.fn()}
      onInteractiveButtonClick={vi.fn()}
      onMessageDeleted={vi.fn()}
      registerRef={vi.fn()}
    />,
  );
}

beforeEach(() => {
  mockUseExternalProduct.mockReset();
  mockUseExternalProduct.mockReturnValue({
    data: { id: 'prod-1', name: 'Caneta Bambu', sku: 'CB-001', sale_price: 12.5, primary_image_url: null },
  });
});

describe('FID-45 — cartão de produto no balão', () => {
  it('mensagem com product_card no media_meta mostra nome, variante/SKU e preço no balão', () => {
    renderBubble({ media_meta: { product_card: CARD } });

    expect(screen.getByText('Caneta Bambu')).toBeInTheDocument();
    expect(screen.getByText('Azul · CB-001')).toBeInTheDocument();
    expect(screen.getByText(/12,50/)).toBeInTheDocument();
    // O texto original da mensagem continua no balão, abaixo do cartão.
    expect(screen.getByText('Olha esse produto')).toBeInTheDocument();
  });

  it('foto com legenda (envio real do catálogo) também recebe o cartão', () => {
    renderBubble({ type: 'image', mediaUrl: 'https://cdn.exemplo/caneta.png', media_meta: { product_card: CARD } });

    expect(screen.getByTestId('message-image')).toBeInTheDocument();
    expect(screen.getByText('Caneta Bambu')).toBeInTheDocument();
  });

  it('mensagem sem product_card (ou com cartão inválido) renderiza como antes, sem cartão', () => {
    const { container: semMeta } = renderBubble({});
    expect(semMeta.textContent).toContain('Olha esse produto');
    expect(semMeta.textContent).not.toContain('Caneta Bambu');

    const { container: semId } = renderBubble({ media_meta: { product_card: { name: 'Caneta Bambu' } } });
    expect(semId.textContent).not.toContain('Caneta Bambu');
  });

  it('o balão NÃO busca o produto no catálogo só por estar na tela', () => {
    renderBubble({ media_meta: { product_card: CARD } });

    expect(mockUseExternalProduct).toHaveBeenCalledWith('prod-1', { enabled: false });
    expect(screen.queryByTestId('detail-dialog')).not.toBeInTheDocument();
  });

  it('clicar no cartão busca o produto sob demanda e abre o detalhe do catálogo', () => {
    renderBubble({ media_meta: { product_card: CARD } });

    fireEvent.click(screen.getByRole('button', { name: /Caneta Bambu/ }));
    expect(screen.getByTitle('Abrir Caneta Bambu no catálogo')).toBeInTheDocument();

    expect(mockUseExternalProduct).toHaveBeenLastCalledWith('prod-1', { enabled: true });
    expect(screen.getByTestId('detail-dialog')).toHaveTextContent('Caneta Bambu');
  });

  it('preço ausente não vira R$ 0,00: mostra o rótulo de preço a confirmar', () => {
    renderBubble({ media_meta: { product_card: { ...CARD, salePrice: null } } });

    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
    expect(screen.getByText('Preço a confirmar')).toBeInTheDocument();
  });
});
