import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SatisfactionMetrics } from '../SatisfactionMetrics';

const mockBreakdown = vi.fn();
vi.mock('@/hooks/business/useCSAT', () => ({
  useSatisfactionBreakdown: (...args: unknown[]) => mockBreakdown(...args),
}));

vi.mock('@/hooks/business/useNPSSurveys', () => ({
  useNPSSurveys: () => ({ surveys: [], npsLoaded: true }),
  useNPSMetrics: () => ({ metrics: null, isLoading: false, error: null }),
}));

const byAgent = [
  { agentId: 'a1', agentName: 'Ana', csatPercent: 96, responses: 12 },
  { agentId: 'a2', agentName: 'Bruno', csatPercent: 88, responses: 9 },
  { agentId: 'a3', agentName: 'Carla', csatPercent: 74, responses: 7 },
  { agentId: 'a4', agentName: 'Diego', csatPercent: 61, responses: 5 },
  { agentId: 'a5', agentName: 'Elisa', csatPercent: 50, responses: 4 },
  { agentId: 'a6', agentName: 'Felipe', csatPercent: 40, responses: 3 },
];

function comAgentes(agents: typeof byAgent) {
  return {
    data: {
      totalResponses: 40,
      csatPercent: 82,
      previousCsatPercent: 78,
      trend: 'up',
      trendValue: 4,
      distribution: [{ rating: 5, count: 20 }],
      byAgent: agents,
      byQueue: [],
      timeline: [],
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  };
}

describe('SatisfactionMetrics — ranking completo (C16)', () => {
  beforeEach(() => mockBreakdown.mockReset());

  it('o card mostra só o Top 5 e oferece o ranking completo quando há mais agentes', async () => {
    mockBreakdown.mockReturnValue(comAgentes(byAgent));
    render(<SatisfactionMetrics />);

    const card = screen.getByTestId('sat-agents-card');
    expect(card).toHaveTextContent('Ana');
    expect(card).not.toHaveTextContent('Felipe');

    fireEvent.click(screen.getByTestId('sat-agents-ver-todos'));

    const dialog = await screen.findByRole('dialog', {}, { timeout: 3000 });
    expect(dialog).toHaveTextContent('Felipe');
    expect(dialog).toHaveTextContent('3 avaliações');
    expect(dialog).toHaveTextContent('🥇');
    expect(dialog).toHaveTextContent('#6');
    expect(dialog).toHaveTextContent('40%');
  });

  it('com a equipe toda dentro do Top N, não anuncia ranking completo', () => {
    mockBreakdown.mockReturnValue(comAgentes(byAgent.slice(0, 3)));
    render(<SatisfactionMetrics />);

    expect(screen.queryByTestId('sat-agents-ver-todos')).not.toBeInTheDocument();
  });
});
