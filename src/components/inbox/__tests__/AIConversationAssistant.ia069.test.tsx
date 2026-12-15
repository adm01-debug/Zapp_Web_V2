import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AIConversationAssistant } from '../AIConversationAssistant';
import { TooltipProvider } from '@/components/ui/tooltip';

const invokeMock = vi.hoisted(() => vi.fn());

/* Referencias ESTAVEIS: em producao `stopTts` vem de useCallback. Devolver
   funcoes novas a cada render fazia o efeito de troca de periodo
   (AIConversationAssistant.tsx:92) rodar a cada render e zerar a analise
   aberta pelo historico. */
const ttsApi = vi.hoisted(() => ({
  isTtsPlaying: false,
  isTtsLoading: false,
  autoplayBlocked: false,
  stopTts: vi.fn(),
  startTtsPlayback: vi.fn(),
  handleRetryAutoplay: vi.fn(),
  handleDismissAutoplayWarning: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: invokeMock } },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() },
  getLogger: () => ({ error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() }),
  generateCorrelationId: () => 'corr-test',
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));

/**
 * IA-069 — histórico salvo da conversa. O ponto do card é que ele precisa abrir
 * SEM passar pelo botão "Analisar" (que gera e cobra uma análise nova).
 */
const analiseSalva = {
  id: 'analise-antiga-1',
  summary: 'Resumo antigo da conversa',
  status: 'resolvido',
  key_points: ['ponto antigo'],
  next_steps: [],
  sentiment: 'positivo',
  sentiment_score: 80,
  topics: ['prazo'],
  urgency: null,
  customer_satisfaction: 8,
  message_count: 6,
  created_at: '2026-10-01T12:00:00Z',
};

vi.mock('@/hooks/chat/useConversationAnalyses', () => ({
  useConversationAnalyses: () => ({
    analyses: [analiseSalva],
    refetch: vi.fn().mockResolvedValue(undefined),
    getSentimentTrend: () => null,
    loading: false,
  }),
}));

vi.mock('@/hooks/inbox/useSentimentAlerts', () => ({
  useSentimentAlerts: () => ({ checkAndTriggerAlert: vi.fn() }),
}));

vi.mock('@/components/inbox/ai-tools/useAnalysisTts', () => ({
  useAnalysisTts: () => ttsApi,
}));

vi.mock('@/components/inbox/ai-tools/VisionIcon', () => ({
  VisionIcon: () => <span data-testid="vision-icon" />,
}));

/* framer-motion real: o histórico usa motion.div e o SentimentEmoji usa
   TooltipTrigger asChild com motion.div — mock incompleto deixaria o Slot sem filho. */
vi.mock('framer-motion-placeholder-unused', async (importOriginal) => {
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

// Em produ??o o TooltipProvider ? global (src/providers/AppProviders.tsx:128);
// aqui o teste precisa envolvê-lo, senão as abas da análise quebram.
const renderAssistant = () =>
  render(
    <TooltipProvider>
      <AIConversationAssistant
        messages={messages}
        contactId="contact-A"
        contactName="contact-A"
        isOpen
        onClose={vi.fn()}
      />
    </TooltipProvider>,
  );

describe('AIConversationAssistant — histórico sem nova geração (IA-069)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('mostra as análises anteriores antes de qualquer geração', () => {
    renderAssistant();

    expect(screen.getByText('Análises anteriores')).toBeInTheDocument();
    expect(screen.getByText('Resumo antigo da conversa')).toBeInTheDocument();
    // Nada de IA paga para o usuário só enxergar o histórico.
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it('abre a análise antiga ao clicar, sem gerar nada', async () => {
    renderAssistant();

    fireEvent.click(screen.getByText('Resumo antigo da conversa'));

    await waitFor(() => expect(screen.getByText('Reanalisar conversa')).toBeInTheDocument());
    expect(invokeMock).not.toHaveBeenCalled();
    // O histórico some quando a análise carregada ocupa o painel.
    expect(screen.queryByText('Análises anteriores')).not.toBeInTheDocument();
  });

  it('conversa curta ainda abre o histórico (o mínimo de 5 mensagens só barra a geração)', () => {
    render(
      <TooltipProvider>
        <AIConversationAssistant
          messages={messages.slice(0, 2)}
          contactId=""
          contactName="sem-contato"
          isOpen
          onClose={vi.fn()}
        />
      </TooltipProvider>,
    );

    expect(screen.getByText('Resumo antigo da conversa')).toBeInTheDocument();
    expect(screen.getByText(/Mínimo de 5 mensagens/)).toBeInTheDocument();
  });
});
