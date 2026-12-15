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
const execucoes = {
  data: undefined as
    | { status: string; returnMessage: string | null; startTime: string | null; endTime: string | null }[]
    | undefined,
  isLoading: false,
};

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
  useQueueRebalanceCronRuns: () => execucoes,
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
  execucoes.data = undefined;
  execucoes.isLoading = false;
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

/**
 * A frase "a cada 5 minutos" só vale se o cron realmente rodou. Quando o job
 * ficou 288/288 execuções falhando ninguém viu, porque a tela não mostrava nada.
 */
describe('AgentReassignmentPanel — prova de execução do cron', () => {
  const execucao = (status: string, returnMessage: string | null = null) => ({
    data: [{ status, returnMessage, startTime: '2026-12-07T05:00:00Z', endTime: null }],
    isLoading: false,
  });

  it('mostra que a última execução deu certo', () => {
    estado.data = { enabled: true, inactiveMinutes: 30 };
    execucoes.data = execucao('succeeded').data;
    renderPainel();
    expect(screen.getByTestId('rebalanceamento-ultima-execucao')).toHaveTextContent(
      /Última execução deu certo/,
    );
  });

  it('mostra a falha com a mensagem do banco', () => {
    estado.data = { enabled: true, inactiveMinutes: 30 };
    execucoes.data = execucao('failed', 'authentication_required').data;
    renderPainel();
    const prova = screen.getByTestId('rebalanceamento-ultima-execucao');
    expect(prova).toHaveTextContent(/Última execução falhou/);
    expect(prova).toHaveTextContent(/authentication_required/);
  });

  it('avisa quando não há nenhuma execução registrada', () => {
    estado.data = { enabled: true, inactiveMinutes: 30 };
    execucoes.data = [];
    renderPainel();
    expect(screen.getByTestId('rebalanceamento-ultima-execucao')).toHaveTextContent(
      /Nenhuma execução registrada/,
    );
  });

  it('não mostra prova de execução quando a automação está desligada', () => {
    estado.data = { enabled: false, inactiveMinutes: 30 };
    execucoes.data = execucao('failed').data;
    renderPainel();
    expect(screen.queryByTestId('rebalanceamento-ultima-execucao')).not.toBeInTheDocument();
  });
});
