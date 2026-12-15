import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockUseAgentGamification = vi.fn();
vi.mock('@/hooks/gamification/useAgentGamification', async (original) => {
  const real = await original<typeof import('@/hooks/gamification/useAgentGamification')>();
  return {
    ...real,
    useAgentGamification: () => mockUseAgentGamification(),
  };
});

import { AchievementsPanel } from '../AchievementsPanel';

const conquista = {
  id: 'ac-1',
  profile_id: 'p-1',
  achievement_type: 'speed_demon',
  achievement_name: 'Raio Veloz',
  achievement_description: 'Respondeu 10 conversas em menos de 1 minuto',
  xp_earned: 250,
  earned_at: new Date().toISOString(),
};

describe('AchievementsPanel — detalhe da conquista (C16)', () => {
  beforeEach(() => {
    mockUseAgentGamification.mockReset();
    mockUseAgentGamification.mockReturnValue({
      achievements: [conquista],
      achievementsTotal: 1,
      stats: null,
      isLoading: false,
      hasMore: false,
      isLoadingMore: false,
      isErrorForMore: false,
      loadMore: vi.fn(),
    });
  });

  it('clicar no badge abre o detalhe com raridade e XP reais', async () => {
    render(<AchievementsPanel />);

    fireEvent.click(screen.getAllByTestId('conquista-abrir-detalhe')[0]);

    const dialogo = await screen.findByRole('dialog');
    expect(dialogo).toHaveTextContent('Raio Veloz');
    expect(dialogo).toHaveTextContent('250 XP');
    expect(dialogo).toHaveTextContent('Raro');
    // Conquista já ganha: o XP foi creditado pelo servidor, não há botão de reivindicar.
    expect(dialogo).not.toHaveTextContent('Reivindicar Recompensa');
  });

  it('o detalhe também abre pelo teclado (Enter)', async () => {
    render(<AchievementsPanel />);

    fireEvent.keyDown(screen.getAllByTestId('conquista-abrir-detalhe')[0], { key: 'Enter' });

    expect(await screen.findByRole('dialog')).toHaveTextContent('Raio Veloz');
  });
});
