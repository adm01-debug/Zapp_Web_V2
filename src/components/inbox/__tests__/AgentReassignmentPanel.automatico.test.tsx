/**
 * O painel precisa dizer se o balanceamento roda sozinho (PAR-078).
 *
 * Sem isso, o operador ou não sabe que existe automação, ou acredita que existe
 * quando ela foi desligada — e nos dois casos deixa de agir na mão.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';

const estado = { data: undefined as { enabled: boolean; inactiveMinutes: number } | undefined, isLoading: false };

vi.mock('@/hooks/crm/useAgentReassignment', () => ({
  useAgentReassignment: () => ({
    reassignAbsent: { mutate: vi.fn(), isPending: false },
    reassignOverloaded: { mutate: vi.fn(), isPending: false },
    isLoading: false,
  }),
}));

vi.mock('@/hooks/crm/useQueueRebalanceAuto', () => ({
  QUEUE_REBALANCE_CRON_MINUTES: 5,
  useQueueRebalanceAuto: () => estado,
}));

import { AgentReassignmentPanel } from '../AgentReassignmentPanel';

const renderPainel = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <AgentReassignmentPanel />
      </TooltipProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  estado.data = undefined;
  estado.isLoading = false;
});

describe('AgentReassignmentPanel — status da automação', () => {
  it('mostra o intervalo e a regra quando a automação está ligada', () => {
    estado.data = { enabled: true, inactiveMinutes: 45 };
    renderPainel();
    const status = screen.getByTestId('rebalanceamento-automatico-status');
    expect(status).toHaveTextContent(/a cada 5 minutos/);
    expect(status).toHaveTextContent(/mais de 45 minutos/);
  });

  it('avisa claramente quando está desligada', () => {
    estado.data = { enabled: false, inactiveMinutes: 30 };
    renderPainel();
    expect(screen.getByTestId('rebalanceamento-automatico-status')).toHaveTextContent(
      /Automático desligado/,
    );
  });

  it('não afirma que está ligada enquanto ainda verifica', () => {
    estado.isLoading = true;
    renderPainel();
    const status = screen.getByTestId('rebalanceamento-automatico-status');
    expect(status).toHaveTextContent(/Verificando/);
    expect(status).not.toHaveTextContent(/a cada 5 minutos/);
  });
});
