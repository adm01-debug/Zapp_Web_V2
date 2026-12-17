import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { AIConversationAssistant } from '../AIConversationAssistant';

const invokeMock = vi.hoisted(() => vi.fn());
const checkAlertMock = vi.hoisted(() => vi.fn());
const refetchMock = vi.hoisted(() => vi.fn());
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const stopTtsMock = vi.hoisted(() => vi.fn());

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: invokeMock } },
}));
vi.mock('sonner', () => ({ toast: toastMock }));
vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() },
  getLogger: () => ({ error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() }),
  generateCorrelationId: () => 'corr-test',
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));

vi.mock('@/hooks/chat/useConversationAnalyses', () => ({
  useConversationAnalyses: () => ({
    analyses: [],
    refetch: refetchMock,
    getSentimentTrend: () => null,
    loading: false,
  }),
}));

vi.mock('@/hooks/inbox/useSentimentAlerts', () => ({
  useSentimentAlerts: () => ({ checkAndTriggerAlert: checkAlertMock }),
}));

vi.mock('@/components/inbox/ai-tools/useAnalysisTts', () => ({
  useAnalysisTts: () => ({
    isTtsPlaying: false,
    isTtsLoading: false,
    autoplayBlocked: false,
    stopTts: stopTtsMock,
    startTtsPlayback: vi.fn(),
    handleRetryAutoplay: vi.fn(),
    handleDismissAutoplayWarning: vi.fn(),
  }),
}));

vi.mock('@/components/inbox/ai-tools/AnalysisTabs', () => ({
  AnalysisTabs: () => <div data-testid="analysis-tabs" />,
}));
vi.mock('@/components/inbox/ai-tools/VisionIcon', () => ({
  VisionIcon: () => <span data-testid="vision-icon" />,
}));
vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  return {
    ...actual,
    motion: {
        div: ({ children, ...props }: Record<string, unknown> & { children?: ReactNode }) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return <div {...(props as any)}>{children}</div>;
        },
      },
      useReducedMotion: vi.fn(() => null),
  };
});

const messages = Array.from({ length: 6 }, (_, i) => ({
  id: `m${i}`,
  sender: (i % 2 === 0 ? 'contact' : 'agent') as 'contact' | 'agent',
  content: `Mensagem ${i}`,
  created_at: new Date().toISOString(),
}));

const envelope = {
  status: 'ok' as const,
  analysisId: 'analysis-A',
  data: {
    summary: 'Resumo da conversa do contato A',
    status: 'ok',
    keyPoints: [],
    nextSteps: [],
    sentiment: 'positivo',
    sentimentScore: 80,
  },
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
}

const renderAssistant = (contactId: string) =>
  render(
    <AIConversationAssistant
      messages={messages}
      contactId={contactId}
      contactName={contactId}
      isOpen
      onClose={vi.fn()}
    />,
  );

describe('AIConversationAssistant — descarte e efeito no servidor (IA-048)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    refetchMock.mockResolvedValue(undefined);
  });

  it('aplica a análise e dispara o alerta quando o contexto é o do clique', async () => {
    const pending = deferred<{ data: unknown; error: unknown }>();
    invokeMock.mockReturnValue(pending.promise);

    renderAssistant('contact-A');
    fireEvent.click(screen.getByText(/Analisar \(/));

    await act(async () => { pending.resolve({ data: envelope, error: null }); });

    expect(await screen.findByText('Reanalisar conversa')).toBeInTheDocument();
    expect(checkAlertMock).toHaveBeenCalledTimes(1);
    expect(checkAlertMock.mock.calls[0][0]).toMatchObject({ contactId: 'contact-A' });
  });

  it('DESCARTA a análise em voo ao trocar de contato e NÃO dispara checkAndTriggerAlert', async () => {
    const pending = deferred<{ data: unknown; error: unknown }>();
    invokeMock.mockReturnValue(pending.promise);

    const { rerender } = renderAssistant('contact-A');
    fireEvent.click(screen.getByText(/Analisar \(/));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1));

    rerender(
      <AIConversationAssistant
        messages={messages}
        contactId="contact-B"
        contactName="contact-B"
        isOpen
        onClose={vi.fn()}
      />,
    );

    await act(async () => { pending.resolve({ data: envelope, error: null }); });

    // Nada de análise do contato A na tela do contato B...
    expect(screen.queryByText('Reanalisar conversa')).not.toBeInTheDocument();
    expect(screen.queryByTestId('analysis-tabs')).not.toBeInTheDocument();
    // ...nem efeito no servidor para o contato errado.
    expect(checkAlertMock).not.toHaveBeenCalled();
    expect(refetchMock).not.toHaveBeenCalled();
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it('NÃO descarta por mensagem viva: mais mensagens no mesmo contato mantêm a análise', async () => {
    const pending = deferred<{ data: unknown; error: unknown }>();
    invokeMock.mockReturnValue(pending.promise);

    const { rerender } = renderAssistant('contact-A');
    fireEvent.click(screen.getByText(/Analisar \(/));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1));

    rerender(
      <AIConversationAssistant
        messages={[...messages, { id: 'm9', sender: 'contact', content: 'chegou agora', created_at: new Date().toISOString() }]}
        contactId="contact-A"
        contactName="contact-A"
        isOpen
        onClose={vi.fn()}
      />,
    );

    await act(async () => { pending.resolve({ data: envelope, error: null }); });

    expect(await screen.findByText('Reanalisar conversa')).toBeInTheDocument();
    expect(checkAlertMock).toHaveBeenCalledTimes(1);
  });
});

describe('AIConversationAssistant — histórico do período no servidor (IA-062)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    refetchMock.mockResolvedValue(undefined);
    invokeMock.mockResolvedValue({ data: envelope, error: null });
  });

  it('período em dias com contato: não manda o array da tela, manda o corte e libera com menos de 5 na tela', async () => {
    render(
      <AIConversationAssistant
        messages={messages.slice(0, 2)}
        contactId="contact-A"
        contactName="contact-A"
        isOpen
        onClose={vi.fn()}
      />,
    );

    const botao = screen.getByRole('button', { name: /Analisar \(histórico do período\)/ });
    expect(botao).not.toBeDisabled();
    expect(screen.queryByText(/Mínimo de 5 mensagens/)).not.toBeInTheDocument();

    fireEvent.click(botao);
    await waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1));

    const body = invokeMock.mock.calls[0][1].body;
    expect(body).not.toHaveProperty('messages');
    expect(body.periodDays).toBe(7);
    expect(body.contactId).toBe('contact-A');
    const corte = new Date(body.periodStart);
    expect(corte.getHours()).toBe(0);
    expect(Date.now() - corte.getTime()).toBeGreaterThanOrEqual(7 * 24 * 60 * 60 * 1000);
  });

  it('"qualquer data" também é resolvido no servidor (fechamento IA-062)', async () => {
    renderAssistant('contact-A');
    fireEvent.click(screen.getByRole('button', { name: 'Remover filtro de data' }));

    fireEvent.click(screen.getByRole('button', { name: /Analisar \(histórico do período\)/ }));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1));

    const body = invokeMock.mock.calls[0][1].body;
    expect(body).not.toHaveProperty('messages');
    expect(body).not.toHaveProperty('periodStart');
    expect(body.periodMode).toBe('all');
    expect(body.periodDays).toBeNull();
  });

  it('"última interação" manda o modo e não o array da tela', async () => {
    renderAssistant('contact-A');
    fireEvent.click(screen.getByRole('button', { name: /Qualquer data/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Última interação' }));

    fireEvent.click(screen.getByRole('button', { name: /Analisar \(histórico do período\)/ }));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1));

    const body = invokeMock.mock.calls[0][1].body;
    expect(body).not.toHaveProperty('messages');
    expect(body.periodMode).toBe('last_interaction');
  });

  it('período personalizado manda modo e fim do recorte', async () => {
    renderAssistant('contact-A');
    fireEvent.click(screen.getByRole('button', { name: /Qualquer data/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Personalizado' }));

    fireEvent.click(screen.getByRole('button', { name: /Analisar \(histórico do período\)/ }));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1));

    expect(invokeMock.mock.calls[0][1].body.periodMode).toBe('custom');
  });
});

describe('AIConversationAssistant — cancelamento e disparo repetido (IA-185)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    refetchMock.mockResolvedValue(undefined);
  });

  // Cancelamento durante a geração: fechar o painel ANTES de a IA
  // responder descarta a resposta (guarda isMountedRef). O desmonte durante o
  // `await refetch()` não é fixado aqui: é regra de negócio em aberto.
  it('desmontar com a análise em voo não aplica, não revalida, nem dispara toast/alerta', async () => {
    const pending = deferred<{ data: unknown; error: unknown }>();
    invokeMock.mockReturnValue(pending.promise);

    const { unmount } = renderAssistant('contact-A');
    fireEvent.click(screen.getByText(/Analisar \(/));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1));

    unmount();

    await act(async () => { pending.resolve({ data: envelope, error: null }); });

    expect(refetchMock).not.toHaveBeenCalled();
    expect(checkAlertMock).not.toHaveBeenCalled();
    expect(toastMock.success).not.toHaveBeenCalled();
    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it('duplo clique com a análise em voo faz UMA só chamada à IA', async () => {
    const pending = deferred<{ data: unknown; error: unknown }>();
    invokeMock.mockReturnValue(pending.promise);

    renderAssistant('contact-A');
    const botao = screen.getByRole('button', { name: /Analisar \(/ });
    fireEvent.click(botao);
    await waitFor(() => expect(botao).toBeDisabled());
    expect(botao).toHaveTextContent('Analisando...');
    fireEvent.click(botao);

    await act(async () => { pending.resolve({ data: envelope, error: null }); });

    expect(await screen.findByText('Reanalisar conversa')).toBeInTheDocument();
    expect(invokeMock).toHaveBeenCalledTimes(1);
    expect(checkAlertMock).toHaveBeenCalledTimes(1);
  });
});


describe('AIConversationAssistant — anexos no contexto da análise (IA-139)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    refetchMock.mockResolvedValue(undefined);
  });

  it('envia a transcrição do áudio mascarada no content, no lugar de "[Áudio]"', async () => {
    invokeMock.mockResolvedValue({ data: envelope, error: null });
    const comAudio = [
      ...messages,
      {
        id: 'audio-1',
        sender: 'contact' as const,
        content: '[Áudio]',
        type: 'audio',
        transcription: 'meu cpf é 123.456.789-09, pode mandar a proposta',
        created_at: new Date().toISOString(),
      },
    ];
    render(
      <AIConversationAssistant messages={comAudio} contactId="c1" contactName="c1" analysisContextOnly isOpen onClose={vi.fn()} />,
    );
    // IA-062: com período em dias quem lê o histórico é o servidor; o
    // enriquecimento do front vale quando a tela manda as mensagens.
    fireEvent.click(screen.getByRole('button', { name: 'Remover filtro de data' }));
    fireEvent.click(screen.getByRole('button', { name: /Analisar \(7 msgs\)/ }));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1));

    const body = invokeMock.mock.calls[0][1].body as { messages: Array<{ id: string; content: string; type: string }> };
    const audio = body.messages.find((m) => m.id === 'audio-1');
    expect(audio?.type).toBe('audio');
    expect(audio?.content.startsWith('Áudio transcrito: ')).toBe(true);
    expect(audio?.content).toContain('pode mandar a proposta');
    expect(audio?.content).not.toContain('123.456.789');
    // texto puro continua igual
    expect(body.messages.find((m) => m.id === 'm0')?.content).toBe('Mensagem 0');
  });
});
