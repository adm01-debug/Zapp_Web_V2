import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';

/** DASH-076 — a tela diz o que é observado, o que é estimado, a faixa e o erro medido. */
const h = vi.hoisted(() => ({
  estado: {} as Record<string, unknown>,
}));

vi.mock('@/hooks/business/useOnlineCapacity', () => ({ useOnlineCapacity: () => 3 }));
vi.mock('@/hooks/business/useDemandPrediction', () => ({ useDemandPrediction: () => h.estado }));

import { DemandPrediction } from '../DemandPrediction';

const base = {
  data: [
    { time: '10:00', actual: 4, predicted: 4, lower: 1, upper: 7, isPrediction: false },
    { time: '11:00', predicted: 5, lower: 2, upper: 8, isPrediction: true },
  ],
  insights: { maxPredicted: 5, avgPredicted: 5, currentActual: 4, trend: 'up', peakTime: '11:00', capacityRisk: true },
  backtest: { n: 4, mae: 2, mape: 44 },
  methodology: 'Metodologia de teste.',
  isLoading: false,
  isError: false,
};

function renderizar() {
  return render(
    <TooltipProvider>
      <DemandPrediction />
    </TooltipProvider>,
  );
}

describe('DemandPrediction — observado × estimado', () => {
  beforeEach(() => {
    h.estado = { ...base };
  });

  it('legendas nomeiam observado, estimado e faixa empírica (nada de "Dados Reais" nem ±20%)', () => {
    renderizar();
    expect(screen.getByText('Observado (hoje)')).toBeInTheDocument();
    expect(screen.getByText('Estimado (média 7 dias, mesma hora)')).toBeInTheDocument();
    expect(screen.getByText('Faixa (mín–máx 7 dias)')).toBeInTheDocument();
    expect(screen.queryByText('Dados Reais')).not.toBeInTheDocument();
    expect(screen.queryByText(/±20%/)).not.toBeInTheDocument();
  });

  it('mostra o erro medido nas horas completas', () => {
    renderizar();
    expect(screen.getByTestId('demand-backtest')).toHaveTextContent('Erro médio nas últimas 4 horas completas: 2 msgs (44%)');
  });

  it('sem MAPE (nenhuma mensagem observada) diz isso em vez de inventar porcentagem', () => {
    h.estado = { ...base, backtest: { n: 4, mae: 3, mape: null } };
    renderizar();
    expect(screen.getByTestId('demand-backtest')).toHaveTextContent('3 msgs (sem mensagens observadas para calcular %)');
  });

  it('estados de carregando, erro e vazio', () => {
    h.estado = { ...base, isLoading: true };
    const { unmount } = renderizar();
    expect(screen.getByTestId('demand-backtest')).toHaveTextContent('Carregando histórico');
    expect(screen.getByTestId('demand-sem-dados')).toBeInTheDocument();
    expect(screen.queryByText('Capacidade')).not.toBeInTheDocument();
    unmount();

    h.estado = { ...base, isError: true };
    const r2 = renderizar();
    expect(screen.getByTestId('demand-backtest')).toHaveTextContent('Não foi possível carregar');
    // No erro não afirma tendência nem "Capacidade: OK" sem dado.
    expect(screen.getByTestId('demand-sem-dados')).toBeInTheDocument();
    expect(screen.queryByText('Capacidade')).not.toBeInTheDocument();
    expect(screen.queryByText('Tendência')).not.toBeInTheDocument();
    r2.unmount();

    h.estado = { ...base, backtest: { n: 0, mae: 0, mape: null } };
    renderizar();
    expect(screen.getByTestId('demand-backtest')).toHaveTextContent('Sem horas completas de hoje');
  });
});
