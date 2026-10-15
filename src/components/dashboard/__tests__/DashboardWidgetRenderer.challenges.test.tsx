import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  DashboardWidgetRenderer,
  buildDailyChallenges,
  type DashboardStats,
} from '../DashboardWidgetRenderer';
import type { DashboardWidget } from '@/hooks/analytics/useDashboardWidgets';
import type { Goal } from '@/hooks/analytics/useGoalsDashboard';

const mockUseGoalsDashboard = vi.fn();
vi.mock('@/hooks/analytics/useGoalsDashboard', () => ({
  useGoalsDashboard: () => mockUseGoalsDashboard(),
}));

vi.mock('@/components/leaderboard/Leaderboard', () => ({ Leaderboard: () => null }));
vi.mock('@/components/gamification/DemoAchievements', () => ({ DemoAchievements: () => null }));
vi.mock('@/components/gamification/TrainingMiniGames', () => ({ TrainingMiniGames: () => null }));
vi.mock('@/components/dashboard/AIStatsWidget', () => ({ AIStatsWidget: () => null }));

const widget = {
  id: 'challenges', title: 'Desafios do Dia', type: 'challenges',
  visible: true, order: 1, size: 'full', level: 2,
} as DashboardWidget;

function stats(overrides: Partial<DashboardStats> = {}): DashboardStats {
  return {
    openConversations: 0,
    totalConversations: 0,
    avgResponseTime: null,
    onlineAgents: 0,
    totalAgents: 0,
    resolvedToday: 0,
    pendingConversations: 0,
    queuesStats: [],
    recentActivity: [],
    ...overrides,
  };
}

/** sentMessages = null simula o hook sem o dado de mensagens enviadas. */
function hookWith(sentMessages: number | null, isLoading = false) {
  return {
    goals: (sentMessages === null
      ? []
      : [{ id: 'messages-sent', current: sentMessages }]) as unknown as Goal[],
    isLoading,
    overallProgress: 0,
    completedGoals: 0,
    period: 'today',
    setPeriod: vi.fn(),
    configDialogOpen: false,
    setConfigDialogOpen: vi.fn(),
  };
}

describe('ChallengesWidget (Desafios do Dia)', () => {
  beforeEach(() => {
    mockUseGoalsDashboard.mockReset();
  });

  it('buildDailyChallenges calcula progresso e conclusão do dado recebido (input diferente, saída diferente)', () => {
    const vazio = buildDailyChallenges(stats({ totalConversations: 1, pendingConversations: 4 }), 0);
    const cheio = buildDailyChallenges(
      stats({ totalConversations: 40, resolvedToday: 5, avgResponseTime: 180, pendingConversations: 0 }),
      10,
    );

    expect(vazio.map((c) => [c.progress, c.done])).toEqual([[0, false], [0, false], [0, false], [60, false]]);
    expect(cheio.map((c) => [c.progress, c.done])).toEqual([[100, true], [100, true], [100, true], [100, true]]);
    // tempo médio sem dado do dia (null) não vira número
    expect(buildDailyChallenges(stats(), null)[2]).toMatchObject({ hasData: false, progress: 0, done: false });
  });

  it('selo e progresso saem do dado do dia e o XP inventado não aparece', () => {
    mockUseGoalsDashboard.mockReturnValue(hookWith(12));
    render(
      <DashboardWidgetRenderer
        widget={widget}
        stats={stats({ totalConversations: 20, resolvedToday: 8, avgResponseTime: 90, pendingConversations: 2 })}
      />,
    );

    // 3 desafios concluídos de 4 (pendências = 2) — o selo é calculado, não fixo
    expect(screen.getByText('3/4')).toBeInTheDocument();
    expect(screen.getByText('12 de 10')).toBeInTheDocument();
    expect(screen.getByText('8 de 5')).toBeInTheDocument();
    expect(screen.getByText('2 de 0')).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.queryByText(/XP/i)).not.toBeInTheDocument();
  });

  it('sem atividade no dia e sem dado do hook, mostra "Sem dados hoje" e nenhum selo', () => {
    mockUseGoalsDashboard.mockReturnValue(hookWith(null));
    render(<DashboardWidgetRenderer widget={widget} stats={stats()} />);

    expect(screen.getByTestId('challenges-sem-dados')).toBeInTheDocument();
    expect(screen.getByText('Sem dados hoje')).toBeInTheDocument();
    expect(screen.queryByText(/^\d\/\d$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/XP/i)).not.toBeInTheDocument();
  });

  it('todos os desafios concluídos mostra 4/4 e 100% em cada um', () => {
    mockUseGoalsDashboard.mockReturnValue(hookWith(10));
    render(
      <DashboardWidgetRenderer
        widget={widget}
        stats={stats({ totalConversations: 3, resolvedToday: 5, avgResponseTime: 180, pendingConversations: 0 })}
      />,
    );

    expect(screen.getByText('4/4')).toBeInTheDocument();
    expect(screen.getAllByText('100%')).toHaveLength(4);
  });

  it('só o desafio sem fonte de dado mostra "Sem dados hoje", o resto segue com número real', () => {
    // hook ainda carregando: mensagens enviadas não tem dado
    mockUseGoalsDashboard.mockReturnValue(hookWith(null, true));
    render(
      <DashboardWidgetRenderer
        widget={widget}
        stats={stats({ totalConversations: 9, resolvedToday: 2, avgResponseTime: 200, pendingConversations: 0 })}
      />,
    );

    expect(screen.queryByTestId('challenges-sem-dados')).not.toBeInTheDocument();
    expect(screen.getAllByText('Sem dados hoje')).toHaveLength(1);
    expect(screen.getByText('1/4')).toBeInTheDocument();
    expect(screen.getByText('90%')).toBeInTheDocument(); // 180s de meta / 200s medidos
    expect(screen.getByText('2 de 5')).toBeInTheDocument();
  });
});
