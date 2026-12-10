import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClientProvider, QueryClient } from '@tanstack/react-query';
import { AiTab } from '../AiTab';
import type { Conversation } from '@/types/chat';

const mockUseLatestAnalysis = vi.fn();
const mockUseNextBestAction = vi.fn();
const mockUseContactLeadScore = vi.fn();
const mockFrom = vi.fn();
const radar = vi.hoisted(() => ({ optedIn: true }));

vi.mock('@/hooks/chat/useLatestAnalysis', () => ({
  useLatestAnalysis: (...args: unknown[]) => mockUseLatestAnalysis(...args),
}));
vi.mock('@/hooks/chat/useNextBestAction', () => ({
  useNextBestAction: (...args: unknown[]) => mockUseNextBestAction(...args),
}));
vi.mock('@/hooks/crm/useContactCrm360', () => ({
  useContactLeadScore: (...args: unknown[]) => mockUseContactLeadScore(...args),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (...args: unknown[]) => mockFrom(...args) },
}));
vi.mock('../../AISuggestions', () => ({
  AISuggestions: ({ onSelectSuggestion }: { onSelectSuggestion: (text: string) => void }) => (
    <button onClick={() => onSelectSuggestion('sugestão de teste')}>mock-ai-suggestions</button>
  ),
}));
vi.mock('@/hooks/copilot/useCopilotSellerSettings', () => ({
  useCopilotSellerSettings: () => ({ optedIn: radar.optedIn, isLoading: false, isError: false, isSaving: false, setOptedIn: vi.fn() }),
}));
vi.mock('../../copilot/SupervisorReviewCard', () => ({
  SupervisorReviewCard: ({ contactId }: { contactId: string }) => <div>mock-supervisor-review {contactId}</div>,
}));
vi.mock('../../copilot/ConversationOutcomeCard', () => ({
  ConversationOutcomeCard: ({ contactId }: { contactId: string }) => <div>mock-outcome {contactId}</div>,
}));
vi.mock('../AssistantAgendaCard', () => ({
  AssistantAgendaCard: () => <div>mock-assistant-agenda</div>,
}));
vi.mock('../../ConversationSummary', () => ({ ConversationSummary: () => <div>mock-summary</div> }));
vi.mock('../../ObjectionDetector', () => ({ ObjectionDetector: () => <div>mock-objections</div> }));
vi.mock('../../UniversityHelp', () => ({ UniversityHelp: () => <div>mock-university-help</div> }));
vi.mock('../../contact-details/AIInsightsWidget', () => ({
  AIInsightsWidget: ({ contactId }: { contactId: string }) => <div>mock-ai-insights {contactId}</div>,
}));
vi.mock('../../KnowledgeBaseSearchPanel', () => ({
  KnowledgeBaseSearchPanel: ({ onInsertText }: { onInsertText: (text: string) => void }) => (
    <button onClick={() => onInsertText('artigo da base')}>mock-kb-usar</button>
  ),
}));

function chain() {
  const q: Record<string, unknown> = {};
  q.select = () => q;
  q.eq = () => q;
  q.order = () => q;
  q.limit = () => q;
  q.maybeSingle = () => Promise.resolve({ data: null, error: null });
  return q;
}

const conversation: Conversation = {
  id: 'conv-1',
  contact: { id: 'contact-1', name: 'Cliente Teste', phone: '5511999999999', tags: [], ai_sentiment: 'positive' },
  unreadCount: 0,
  status: 'open',
} as unknown as Conversation;

function renderTab(overrides: { latestAnalysis?: unknown; actions?: unknown[]; leadScore?: unknown; sentiment?: string | null } = {}) {
  mockUseLatestAnalysis.mockReturnValue({ data: overrides.latestAnalysis ?? null });
  mockUseNextBestAction.mockReturnValue({ actions: overrides.actions ?? [], loading: false });
  mockUseContactLeadScore.mockReturnValue({ data: overrides.leadScore ?? null });
  mockFrom.mockReturnValue(chain());
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onUseSuggestion = vi.fn();
  const conv = overrides.sentiment !== undefined
    ? { ...conversation, contact: { ...conversation.contact, ai_sentiment: overrides.sentiment } }
    : conversation;
  render(
    <QueryClientProvider client={qc}>
      <AiTab conversation={conv as Conversation} messages={[]} onUseSuggestion={onUseSuggestion} />
    </QueryClientProvider>
  );
  return { onUseSuggestion };
}

describe('AiTab', () => {
  beforeEach(() => { vi.clearAllMocks(); radar.optedIn = true; });

  it('mostra "Sem análise ainda" quando não há análise recente', () => {
    renderTab();
    expect(screen.getByText('Sem análise ainda')).toBeInTheDocument();
  });

  it('mostra o horário da última análise quando existe', () => {
    renderTab({ latestAnalysis: { created_at: '2026-09-08T14:30:00.000Z' } });
    expect(screen.getByText(/Análise atualizada às/)).toBeInTheDocument();
  });

  it('"Usar resposta" da sugestão de IA chama onUseSuggestion com o texto', () => {
    const { onUseSuggestion } = renderTab();
    fireEvent.click(screen.getByText('mock-ai-suggestions'));
    expect(onUseSuggestion).toHaveBeenCalledWith('sugestão de teste');
  });

  it('sem ações sugeridas mostra o empty state honesto', () => {
    renderTab({ actions: [] });
    expect(screen.getByText('Sem ações sugeridas')).toBeInTheDocument();
  });

  it('sem sentimento registrado mostra "Sem análise recente"', () => {
    renderTab({ sentiment: null });
    expect(screen.getByText('Sem análise recente')).toBeInTheDocument();
  });

  it('produtos vazios mostra o empty state honesto', async () => {
    renderTab();
    expect(await screen.findByText('Nenhum produto cadastrado')).toBeInTheDocument();
  });

  it('monta a Ajuda dos universitários ao lado do detector de objeções (C16)', () => {
    renderTab();
    expect(screen.getByText('Ajuda dos universitários')).toBeInTheDocument();
    expect(screen.getByText('mock-university-help')).toBeInTheDocument();
    expect(screen.getByText('mock-objections')).toBeInTheDocument();
  });

  it('mostra os cards restaurados "Insights da IA" e "Base de conhecimento"', () => {
    renderTab();
    expect(screen.getByText('Insights da IA')).toBeInTheDocument();
    expect(screen.getByText('mock-ai-insights contact-1')).toBeInTheDocument();
    expect(screen.getByText('Base de conhecimento')).toBeInTheDocument();
  });

  it('"Usar" de um artigo da base vai para a caixa de resposta (onUseSuggestion)', () => {
    const { onUseSuggestion } = renderTab();
    fireEvent.click(screen.getByText('mock-kb-usar'));
    expect(onUseSuggestion).toHaveBeenCalledWith('artigo da base');
  });

  it('monta a avaliação do supervisor e o desfecho da venda para o contato', () => {
    renderTab();
    expect(screen.getByText('mock-supervisor-review contact-1')).toBeInTheDocument();
    expect(screen.getByText('mock-outcome contact-1')).toBeInTheDocument();
  });

  it('opt-out do vendedor esconde o copiloto RADAR e avisa onde religar', () => {
    radar.optedIn = false;
    renderTab();
    expect(screen.getByTestId('radar-desligado')).toBeInTheDocument();
    expect(screen.queryByText('Plays em tempo real')).not.toBeInTheDocument();
    expect(screen.queryByText('Copiloto B·R·I·N·D·E')).not.toBeInTheDocument();
  });
});
