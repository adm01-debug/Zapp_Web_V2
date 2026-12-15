import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { ScheduledReportsManager } from '../ScheduledReportsManager';

// SL-168 — a tile "Personalizada" de "Frequências Comuns" gravava a frequência
// `biweekly` (que a lista rotula "Quinzenal") por não existir o valor
// "personalizada" nas constantes do componente. A coluna `frequency` de
// `scheduled_report_configs` é TEXT sem CHECK, então o valor novo é de front.
const mocks = vi.hoisted(() => ({
  configs: [] as Array<Record<string, unknown>>,
  mutate: vi.fn(),
  deleteMutate: vi.fn(),
}));

vi.mock('@/hooks/dashboard/useScheduledReportConfigs', () => ({
  useScheduledReportConfigs: () => ({
    configs: mocks.configs,
    isLoading: false,
    createConfig: { mutate: mocks.mutate, isPending: false },
    toggleActive: { mutate: vi.fn() },
    sendNow: { mutate: vi.fn(), isPending: false },
    deleteConfig: { mutate: mocks.deleteMutate },
  }),
}));

vi.mock('@/hooks/system/useUserRole', () => ({
  useUserRole: () => ({ isSupervisor: false }),
}));

describe('ScheduledReportsManager — frequência "Personalizada"', () => {
  beforeEach(() => {
    mocks.configs.length = 0;
    mocks.mutate.mockClear();
  });

  it('a tile "Personalizada" grava a frequência personalizada, não "biweekly"', () => {
    render(<ScheduledReportsManager />);

    fireEvent.click(screen.getByText('Personalizada').closest('button')!);
    fireEvent.change(screen.getByPlaceholderText('Ex: Relatório semanal de performance'), {
      target: { value: 'Fechamento do mês' },
    });
    fireEvent.change(screen.getByPlaceholderText('email1@promobrindes.com.br, email2@promobrindes.com.br'), {
      target: { value: 'gestor@promobrindes.com.br' },
    });
    fireEvent.click(screen.getByText('Criar relatório'));

    expect(mocks.mutate).toHaveBeenCalledTimes(1);
    expect(mocks.mutate.mock.calls[0][0]).toMatchObject({
      name: 'Fechamento do mês',
      frequency: 'custom',
      recipients: ['gestor@promobrindes.com.br'],
    });
  });

  it('o relatório gravado com a frequência personalizada aparece na lista com o rótulo da tile', () => {
    mocks.configs.push({
      id: 'cfg-1',
      name: 'Fechamento do mês',
      report_type: 'performance',
      frequency: 'custom',
      recipients: ['gestor@promobrindes.com.br'],
      is_active: true,
      created_at: '2026-10-08T12:00:00.000Z',
    });

    render(<ScheduledReportsManager />);

    const linha = screen.getByText('Fechamento do mês').closest('div')!.parentElement as HTMLElement;
    expect(within(linha).getByText('Personalizada')).toBeInTheDocument();
    expect(within(linha).queryByText('custom')).not.toBeInTheDocument();
  });
});

describe('ScheduledReportsManager — exclusão pede confirmação', () => {
  beforeEach(() => {
    mocks.configs.length = 0;
    mocks.deleteMutate.mockClear();
    mocks.configs.push({
      id: 'cfg-1',
      name: 'Fechamento do mês',
      report_type: 'performance',
      frequency: 'weekly',
      recipients: ['gestor@promobrindes.com.br'],
      is_active: true,
      created_at: '2026-10-08T12:00:00.000Z',
    });
  });

  it('clicar na lixeira abre o diálogo e NÃO exclui antes de confirmar', () => {
    render(<ScheduledReportsManager />);
    fireEvent.click(screen.getByRole('button', { name: 'Excluir relatório Fechamento do mês' }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(mocks.deleteMutate).not.toHaveBeenCalled();
  });

  it('"Cancelar" fecha o diálogo sem excluir', () => {
    render(<ScheduledReportsManager />);
    fireEvent.click(screen.getByRole('button', { name: 'Excluir relatório Fechamento do mês' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(mocks.deleteMutate).not.toHaveBeenCalled();
  });

  it('"Excluir" no diálogo chama deleteConfig.mutate com o id', () => {
    render(<ScheduledReportsManager />);
    fireEvent.click(screen.getByRole('button', { name: 'Excluir relatório Fechamento do mês' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Excluir' }));
    expect(mocks.deleteMutate).toHaveBeenCalledTimes(1);
    expect(mocks.deleteMutate).toHaveBeenCalledWith('cfg-1');
  });
});
