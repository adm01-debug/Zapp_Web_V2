import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { SatisfactionMetrics } from '../SatisfactionMetrics';


// R3-QA + DASH-034 — o KPI de NPS do card de Satisfação passa a vir de
// `useNPSMetrics` (agregado no banco sobre o período). Antes ele era calculado no
// cliente sobre no máximo 500 respostas; o aviso de amostra truncada existia
// porque essa amostra podia ser só parte do período. Agora o card informa em qual
// base o número se apoia — a contagem real de respostas do período.
const mockBreakdown = vi.fn();
vi.mock('@/hooks/business/useCSAT', () => ({
  useSatisfactionBreakdown: (...args: unknown[]) => mockBreakdown(...args),
}));

const mockUseNPSSurveys = vi.fn();
const mockUseNPSMetrics = vi.fn();
vi.mock('@/hooks/business/useNPSSurveys', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/business/useNPSSurveys')>();
  return { ...actual, useNPSSurveys: () => mockUseNPSSurveys(), useNPSMetrics: (...a: unknown[]) => mockUseNPSMetrics(...a) };
});

const emptyBreakdown = {
  totalResponses: 0,
  csatPercent: null,
  previousCsatPercent: null,
  trend: null,
  trendValue: 0,
  distribution: [],
  byAgent: [],
  byQueue: [],
  timeline: [],
};

describe('SatisfactionMetrics — KPI de NPS avisa quando a leitura foi truncada (R3-QA)', () => {
  beforeEach(() => {
    mockBreakdown.mockReset();
    mockUseNPSSurveys.mockReset();
    mockUseNPSMetrics.mockReset();
    mockBreakdown.mockReturnValue({
      data: emptyBreakdown,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
  });

  it('o card de NPS informa em que base o número se apoia (respostas do período)', () => {
    mockUseNPSSurveys.mockReturnValue({
      surveys: [{ id: 's1', contact_id: 'c1', agent_id: null, score: 10, feedback: null, survey_type: 'manual', created_at: new Date().toISOString() }],
    });
    mockUseNPSMetrics.mockReturnValue({
      metrics: { totalResponses: 1200, promoters: 700, passives: 200, detractors: 300, npsScore: 33, avgScore: 7.9 },
      isLoading: false,
      error: null,
    });

    render(<SatisfactionMetrics />);

    const npsLabel = screen.getAllByText('NPS').find((el) => el.closest('div[data-testid="kpi-card"]'));
    const npsCard = npsLabel?.closest('div[data-testid="kpi-card"]') as HTMLElement;
    expect(npsCard).toBeTruthy();
    expect(within(npsCard).getByText('1200 respostas no período')).toBeInTheDocument();
    // O número do KPI não pode ser o da amostra local (500 respostas / NPS 100).
    expect(within(npsCard).queryByText('100')).not.toBeInTheDocument();
  });

  it('sem resposta no período, o card de NPS não mostra número nem base', () => {
    mockUseNPSSurveys.mockReturnValue({
      surveys: [{ id: 's1', contact_id: 'c1', agent_id: null, score: 10, feedback: null, survey_type: 'manual', created_at: new Date().toISOString() }],
    });
    mockUseNPSMetrics.mockReturnValue({ metrics: null, isLoading: false, error: null });

    render(<SatisfactionMetrics />);

    const npsLabel = screen.getAllByText('NPS').find((el) => el.closest('div[data-testid="kpi-card"]'));
    const npsCard = npsLabel?.closest('div[data-testid="kpi-card"]') as HTMLElement;
    // Sem número não há base a declarar — só o rótulo de "sem respostas no período".
    expect(within(npsCard).queryByText(/^\d+ respostas no período$/)).not.toBeInTheDocument();
  });
});
