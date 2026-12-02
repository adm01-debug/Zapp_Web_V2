import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';

/**
 * DASH-CONTROLS-001 — o card "Capacidade" não pode inventar risco.
 *
 * O item foi marcado PRONTO em 29/11/2026 com a promessa "capacidade padrão de
 * 35 (constante no código) removida", mas `useDemandPrediction` seguia com
 * `currentCapacity = 35` e nenhum teste cobria o card. Aqui a referência vem de
 * `useOnlineCapacity`, que devolve `null` quando ainda não há como saber (lista
 * de operacionais ou canal de presença sem resposta) — e nesse caso o card diz
 * "Sem referência" em vez de acusar "Em Risco".
 */
const h = vi.hoisted(() => ({
  capacidadeOnline: null as number | null,
  estado: {} as Record<string, unknown>,
  capacidadeRecebida: undefined as number | undefined,
}));

vi.mock('@/hooks/business/useOnlineCapacity', () => ({
  useOnlineCapacity: () => h.capacidadeOnline,
}));
vi.mock('@/hooks/business/useDemandPrediction', () => ({
  useDemandPrediction: (_externos?: unknown, capacidade?: number) => {
    h.capacidadeRecebida = capacidade;
    return h.estado;
  },
}));

import { DemandPrediction } from '../DemandPrediction';

const serie = [
  { time: '10:00', actual: 4, predicted: 4, lower: 1, upper: 7, isPrediction: false },
  { time: '11:00', predicted: 9, lower: 2, upper: 12, isPrediction: true },
];

const estadoCom = (capacityRisk: boolean | null) => ({
  data: serie,
  insights: { maxPredicted: 9, avgPredicted: 7, currentActual: 4, trend: 'up', peakTime: '11:00', capacityRisk },
  backtest: { n: 4, mae: 2, mape: 44 },
  methodology: 'Metodologia de teste.',
  isLoading: false,
  isError: false,
});

function renderizar() {
  return render(
    <TooltipProvider>
      <DemandPrediction />
    </TooltipProvider>,
  );
}

describe('DemandPrediction — card Capacidade (DASH-CONTROLS-001)', () => {
  beforeEach(() => {
    h.capacidadeOnline = null;
    h.capacidadeRecebida = undefined;
    h.estado = estadoCom(null);
  });

  it('sem referência de capacidade: diz "Sem referência" e NÃO acusa risco', () => {
    renderizar();
    expect(screen.getByText('Capacidade')).toBeInTheDocument();
    expect(screen.getByText('Sem referência')).toBeInTheDocument();
    expect(screen.getByText('aguardando a presença dos atendentes')).toBeInTheDocument();
    expect(screen.queryByText('Em Risco')).not.toBeInTheDocument();
  });

  it('não passa capacidade nenhuma ao hook quando não há referência (sem o 35 do código)', () => {
    renderizar();
    expect(h.capacidadeRecebida).toBeUndefined();
  });

  it('com atendentes online passa a contagem real ao hook e mostra o plural certo', () => {
    h.capacidadeOnline = 3;
    h.estado = estadoCom(true);
    renderizar();
    expect(h.capacidadeRecebida).toBe(3);
    expect(screen.getByText('Em Risco')).toBeInTheDocument();
    expect(screen.getByText('3 atendentes online')).toBeInTheDocument();
  });

  it('um único atendente online usa o singular', () => {
    h.capacidadeOnline = 1;
    h.estado = estadoCom(false);
    renderizar();
    expect(screen.getByText('OK')).toBeInTheDocument();
    expect(screen.getByText('1 atendente online')).toBeInTheDocument();
  });

  it('zero atendentes online é referência de verdade (0), não "sem referência"', () => {
    h.capacidadeOnline = 0;
    h.estado = estadoCom(true);
    renderizar();
    expect(h.capacidadeRecebida).toBe(0);
    expect(screen.getByText('0 atendentes online')).toBeInTheDocument();
    expect(screen.getByText('Em Risco')).toBeInTheDocument();
  });
});
