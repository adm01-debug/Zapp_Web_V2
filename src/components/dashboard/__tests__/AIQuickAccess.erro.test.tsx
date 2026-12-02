import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

// DASH-088: erro ≠ vazio. Os quatro hooks do AIQuickAccess já lançam em caso
// de falha (o React Query marca isError), mas a UI não lia isso: uma falha
// virava "Nenhuma análise recente", "Sem insights ainda", "Nenhum modelo" e
// "0" nos cards de análises e alertas.

const h = vi.hoisted(() => ({
  stats: vi.fn(),
  provider: vi.fn(),
  recent: vi.fn(),
  insights: vi.fn(),
}));

vi.mock('@/hooks/analytics/useAIStats', () => ({ useAIStats: () => h.stats() }));
vi.mock('@/hooks/analytics/useActiveAIProvider', () => ({ useActiveAIProvider: () => h.provider() }));
vi.mock('@/hooks/analytics/useRecentAnalyses', () => ({
  useRecentAnalyses: () => h.recent(),
  useAIInsights: () => h.insights(),
}));
vi.mock('@/hooks/system/useNavigationHistory', () => ({ navigateToView: vi.fn() }));

import { AIQuickAccess } from '../AIQuickAccess';
import { navigateToView } from '@/hooks/system/useNavigationHistory';

const falha = () => ({ data: undefined, isError: true, refetch: vi.fn() });

beforeEach(() => {
  h.stats.mockReturnValue({ data: undefined, isError: false, refetch: vi.fn() });
  h.provider.mockReturnValue({ data: null, isError: false, refetch: vi.fn() });
  h.recent.mockReturnValue({ data: [], isError: false, refetch: vi.fn() });
  h.insights.mockReturnValue({
    data: { total: 0, negativePct: 0, topNegativeDepartment: null, avgSentimentScore: null },
    isError: false,
    refetch: vi.fn(),
  });
  vi.mocked(navigateToView).mockClear();
});

describe('AIQuickAccess — erro não vira vazio (DASH-088)', () => {
  it('sem erro, o vazio continua igual', () => {
    render(<AIQuickAccess />);
    expect(screen.getByText('Nenhuma análise recente')).toBeInTheDocument();
    expect(screen.getByText('Sem insights ainda')).toBeInTheDocument();
    expect(screen.getByText('Nenhum modelo')).toBeInTheDocument();
    expect(screen.queryByText('Tentar de novo')).not.toBeInTheDocument();
  });

  it('análises recentes com erro mostram estado de erro e o retry chama refetch', () => {
    const q = falha();
    h.recent.mockReturnValue(q);
    render(<AIQuickAccess />);
    const card = screen.getByTestId('ai-recent-card');
    expect(within(card).queryByText('Nenhuma análise recente')).not.toBeInTheDocument();
    expect(within(card).getByTestId('ai-recent-erro')).toHaveTextContent('Não foi possível carregar as análises');
    fireEvent.click(within(card).getByTestId('ai-recent-retry'));
    expect(q.refetch).toHaveBeenCalledTimes(1);
  });

  it('insights com erro não mostram "Sem insights ainda"', () => {
    const q = falha();
    h.insights.mockReturnValue(q);
    render(<AIQuickAccess />);
    const card = screen.getByTestId('ai-insights-card');
    expect(within(card).queryByText('Sem insights ainda')).not.toBeInTheDocument();
    expect(within(card).getByTestId('ai-insights-erro')).toBeInTheDocument();
    fireEvent.click(within(card).getByTestId('ai-insights-retry'));
    expect(q.refetch).toHaveBeenCalledTimes(1);
  });

  it('provider com erro não vira "Nenhum modelo" e o retry não navega', () => {
    const q = falha();
    h.provider.mockReturnValue(q);
    render(<AIQuickAccess />);
    const card = screen.getByTestId('ai-model-card');
    expect(within(card).queryByText('Nenhum modelo')).not.toBeInTheDocument();
    expect(within(card).queryByText('Ativo')).not.toBeInTheDocument();
    expect(within(card).getByText('Não foi possível carregar')).toBeInTheDocument();
    fireEvent.click(within(card).getByTestId('ai-model-erro'));
    expect(q.refetch).toHaveBeenCalledTimes(1);
    expect(navigateToView).not.toHaveBeenCalled();
  });

  it('estatísticas com erro mostram "—" em vez de 0 nos cards de análises e alertas', () => {
    const q = falha();
    h.stats.mockReturnValue(q);
    const onNavigateTab = vi.fn();
    render(<AIQuickAccess onNavigateTab={onNavigateTab} />);
    const analises = screen.getByTestId('ai-analyses-card');
    const alertas = screen.getByTestId('ai-alerts-card');
    expect(within(analises).getByText('—')).toBeInTheDocument();
    expect(within(analises).queryByText('0')).not.toBeInTheDocument();
    expect(within(alertas).getByText('—')).toBeInTheDocument();
    expect(within(alertas).queryByText('0')).not.toBeInTheDocument();
    fireEvent.click(within(alertas).getByTestId('ai-alerts-erro'));
    expect(q.refetch).toHaveBeenCalledTimes(1);
    expect(onNavigateTab).not.toHaveBeenCalled();
  });

  it('refetch que falha com dado em cache mantém o dado (não troca pela tela de erro)', () => {
    h.recent.mockReturnValue({
      data: [{ id: 'a1', contactName: 'Maria Silva', sentiment: 'positivo', sentimentScore: 80, createdAt: '2026-10-05T10:00:00' }],
      isError: true,
      refetch: vi.fn(),
    });
    render(<AIQuickAccess />);
    const card = screen.getByTestId('ai-recent-card');
    expect(within(card).getByText('Maria Silva')).toBeInTheDocument();
    expect(within(card).queryByTestId('ai-recent-erro')).not.toBeInTheDocument();
  });
});
