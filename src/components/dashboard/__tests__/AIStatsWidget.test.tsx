import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// IA-023: sentimento médio ausente é "sem dado" (—), nunca 0% nem 50%;
// 0 continua sendo exibido como 0%.
const h = vi.hoisted(() => ({ stats: vi.fn() }));

vi.mock('@/hooks/analytics/useAIStats', () => ({
  useAIStats: (...args: unknown[]) => h.stats(...args),
}));

import { AIStatsWidget } from '../AIStatsWidget';

const baseStats = {
  totalAnalyses: 5,
  avgSentimentScore: null as number | null,
  positiveSentiment: 3,
  negativeSentiment: 1,
  neutralSentiment: 1,
  transcriptionsCount: 2,
  activeAlerts: [],
  activeAlertsCount: 0,
  sentimentTrend: [],
  trends: {
    analyses: { direction: 'up' as const, change: 5, percentage: 5 },
    sentiment: { direction: 'up' as const, change: 5, percentage: 5 },
    negative: { direction: 'up' as const, change: 5, percentage: 5 },
    transcriptions: { direction: 'up' as const, change: 5, percentage: 5 },
  },
};

describe('AIStatsWidget — zero e ausência (IA-023)', () => {
  beforeEach(() => h.stats.mockReset());

  it('média ausente renderiza "—", nunca "0%"', () => {
    h.stats.mockReturnValue({ data: { ...baseStats, avgSentimentScore: null }, isLoading: false });
    render(<AIStatsWidget />);
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByText('0%')).toBeNull();
  });

  it('média 0 continua sendo exibida como 0%', () => {
    h.stats.mockReturnValue({ data: { ...baseStats, avgSentimentScore: 0 }, isLoading: false });
    render(<AIStatsWidget />);
    expect(screen.getByText('0%')).toBeInTheDocument();
  });

  it('média fracionária vira percentual', () => {
    h.stats.mockReturnValue({ data: { ...baseStats, avgSentimentScore: 0.42 }, isLoading: false });
    render(<AIStatsWidget />);
    expect(screen.getByText('42%')).toBeInTheDocument();
  });
});

describe('AIStatsWidget — tendência sem base (DASH-074)', () => {
  beforeEach(() => h.stats.mockReset());

  it('sem amostra no período anterior mostra a diferença absoluta, nunca "100%"', () => {
    h.stats.mockReturnValue({
      data: {
        ...baseStats,
        trends: {
          ...baseStats.trends,
          analyses: { direction: 'up' as const, change: 3, percentage: 0, semBase: true },
        },
      },
      isLoading: false,
    });
    render(<AIStatsWidget />);
    expect(screen.queryByText('100%')).toBeNull();
    expect(screen.getAllByText('+3').length).toBeGreaterThan(0);
  });
});

// DASH-068: o total de alertas vem da contagem exata (activeAlertsCount),
// não do tamanho da lista truncada em 5.
const makeAlerts = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `a${i}`,
    contactId: `c${i}`,
    createdAt: '2026-12-01T00:00:00Z',
    contact_name: `Cliente ${i}`,
    sentiment_score: 10,
  }));

describe('AIStatsWidget — total de alertas (DASH-068)', () => {
  beforeEach(() => h.stats.mockReset());

  it('usa activeAlertsCount quando a lista vem truncada', () => {
    h.stats.mockReturnValue({ data: { ...baseStats, activeAlerts: makeAlerts(5), activeAlertsCount: 42 }, isLoading: false });
    render(<AIStatsWidget />);
    expect(screen.getByText('42 Alertas Ativos')).toBeInTheDocument();
    expect(screen.getByText('+39 mais alertas')).toBeInTheDocument();
  });

  it('contagem 0 (falhou) com lista não vazia cai no tamanho da lista', () => {
    h.stats.mockReturnValue({ data: { ...baseStats, activeAlerts: makeAlerts(2), activeAlertsCount: 0 }, isLoading: false });
    render(<AIStatsWidget />);
    expect(screen.getByText('2 Alertas Ativos')).toBeInTheDocument();
    expect(screen.queryByText(/mais alerta/)).toBeNull();
  });

  it('sem alertas, a caixa de alertas não aparece', () => {
    h.stats.mockReturnValue({ data: baseStats, isLoading: false });
    render(<AIStatsWidget />);
    expect(screen.queryByText(/Alertas? Ativos?/)).toBeNull();
  });
});

// DASH-073/DASH-088/DASH-033: erro de useAIStats (RPC dashboard_sentiment_alerts ou
// leitura incompleta de conversation_analyses) sem dado em cache vira erro, não zeros.
describe('AIStatsWidget — erro ≠ vazio (DASH-088)', () => {
  beforeEach(() => h.stats.mockReset());

  it('falha sem dado mostra erro e "Tentar de novo" chama refetch', () => {
    const refetch = vi.fn();
    h.stats.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch });
    render(<AIStatsWidget />);
    expect(screen.getByTestId('ai-stats-erro')).toHaveAttribute('role', 'alert');
    expect(screen.queryByText('Análises de IA')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('refetch que falha com dado em cache mantém os números', () => {
    h.stats.mockReturnValue({ data: baseStats, isLoading: false, isError: true, refetch: vi.fn() });
    render(<AIStatsWidget />);
    expect(screen.queryByTestId('ai-stats-erro')).toBeNull();
    expect(screen.getByText('Análises de IA')).toBeInTheDocument();
  });
});
