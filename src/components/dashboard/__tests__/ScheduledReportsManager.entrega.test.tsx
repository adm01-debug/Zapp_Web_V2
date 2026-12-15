import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { ScheduledReportsManager } from '../ScheduledReportsManager';

// DASH-085: a lista de relatórios agendados mostrava só a quantidade de
// destinatários. Quem agenda não descobria que o último envio falhou, saiu pela
// metade ou foi bloqueado (dono sem permissão) — a config parecia saudável.
// Agora o cartão lê `last_delivery_status/at/error`, gravados pela edge.
const mocks = vi.hoisted(() => ({
  configs: [] as Array<Record<string, unknown>>,
  isSupervisor: false,
  release: vi.fn(),
}));

vi.mock('@/hooks/dashboard/useScheduledReportConfigs', () => ({
  useScheduledReportConfigs: () => ({
    configs: mocks.configs,
    isLoading: false,
    createConfig: { mutate: vi.fn(), isPending: false },
    toggleActive: { mutate: vi.fn() },
    sendNow: { mutate: vi.fn(), isPending: false },
    releaseClaim: { mutate: mocks.release, isPending: false, variables: undefined },
    deleteConfig: { mutate: vi.fn() },
  }),
}));
vi.mock('@/hooks/system/useUserRole', () => ({
  useUserRole: () => ({ isSupervisor: mocks.isSupervisor }),
}));

function config(extra: Record<string, unknown>) {
  return {
    id: 'cfg-1',
    name: 'Resumo semanal',
    report_type: 'full',
    frequency: 'weekly',
    recipients: ['gestor@empresa.com'],
    is_active: true,
    created_at: '2026-12-01T12:00:00.000Z',
    ...extra,
  };
}

describe('ScheduledReportsManager — resultado do último envio (DASH-085)', () => {
  beforeEach(() => {
    mocks.configs.length = 0;
    mocks.isSupervisor = false;
    mocks.release.mockClear();
  });

  it('config nunca enviada diz "Ainda não enviado"', () => {
    mocks.configs.push(config({ last_delivery_status: null, last_delivery_at: null, last_delivery_error: null }));
    render(<ScheduledReportsManager />);
    const cartao = screen.getByTestId('report-delivery-cfg-1');
    expect(within(cartao).getByText('Ainda não enviado')).toBeInTheDocument();
  });

  it('envio parcial aparece como parcial, com o motivo', () => {
    mocks.configs.push(config({
      last_delivery_status: 'partial',
      last_delivery_at: '2026-12-04T11:00:00.000Z',
      last_delivery_error: 'Falha no envio para um ou mais destinatários',
    }));
    render(<ScheduledReportsManager />);
    const cartao = screen.getByTestId('report-delivery-cfg-1');
    expect(within(cartao).getByText(/Envio parcial/)).toBeInTheDocument();
    expect(within(cartao).getByText('Falha no envio para um ou mais destinatários')).toBeInTheDocument();
  });

  it('bloqueio por permissão do dono não se confunde com sucesso', () => {
    mocks.configs.push(config({
      last_delivery_status: 'forbidden',
      last_delivery_at: '2026-12-04T11:00:00.000Z',
      last_delivery_error: 'O criador deste relatório não tem mais permissão de envio',
    }));
    render(<ScheduledReportsManager />);
    const cartao = screen.getByTestId('report-delivery-cfg-1');
    expect(within(cartao).getByText(/Bloqueado/)).toBeInTheDocument();
    expect(within(cartao).queryByText(/Último envio OK/)).toBeNull();
  });

  it('envio OK mostra a data e o próximo agendamento', () => {
    mocks.configs.push(config({
      last_delivery_status: 'sent',
      last_delivery_at: '2026-12-04T11:00:00.000Z',
      last_delivery_error: null,
      next_send_at: '2026-12-11T11:00:00.000Z',
    }));
    render(<ScheduledReportsManager />);
    const cartao = screen.getByTestId('report-delivery-cfg-1');
    expect(within(cartao).getByText(/Último envio OK/)).toBeInTheDocument();
    expect(within(cartao).getByText(/Próximo:/)).toBeInTheDocument();
  });

  describe('falha seguida e ciclo preso (DASH-084)', () => {
    const preso = {
      last_attempt_status: 'failed',
      last_attempt_error: 'Resend recusou o envio',
      consecutive_failures: 2,
      claimed_until: new Date(Date.now() + 5 * 60_000).toISOString(),
    };

    it('mostra as falhas seguidas e o motivo da última tentativa', () => {
      mocks.configs.push(config(preso));
      render(<ScheduledReportsManager />);
      const cartao = screen.getByTestId('report-delivery-cfg-1');
      expect(within(cartao).getByText('2 falhas seguidas')).toBeInTheDocument();
      expect(within(cartao).getByText('Resend recusou o envio')).toBeInTheDocument();
    });

    it('sem falha nada aparece, nem o botão', () => {
      mocks.isSupervisor = true;
      mocks.configs.push(config({ consecutive_failures: 0, last_attempt_status: 'sent', claimed_until: null }));
      render(<ScheduledReportsManager />);
      expect(screen.queryByTestId('report-failures-cfg-1')).toBeNull();
      expect(screen.queryByRole('button', { name: /Liberar ciclo/ })).toBeNull();
    });

    it('"Liberar ciclo" só para admin/supervisor e chama a liberação do relatório certo', () => {
      mocks.configs.push(config(preso));
      const { unmount } = render(<ScheduledReportsManager />);
      expect(screen.queryByRole('button', { name: /Liberar ciclo/ })).toBeNull();
      unmount();

      mocks.isSupervisor = true;
      render(<ScheduledReportsManager />);
      fireEvent.click(screen.getByRole('button', { name: 'Liberar ciclo Resumo semanal' }));
      expect(mocks.release).toHaveBeenCalledWith('cfg-1');
    });

    it('não oferece liberar quando não há ciclo preso ou o relatório está pausado', () => {
      mocks.isSupervisor = true;
      mocks.configs.push(config({ ...preso, claimed_until: null }));
      const { unmount } = render(<ScheduledReportsManager />);
      expect(screen.queryByRole('button', { name: /Liberar ciclo/ })).toBeNull();
      unmount();

      mocks.configs.length = 0;
      mocks.configs.push(config({ ...preso, is_active: false }));
      render(<ScheduledReportsManager />);
      expect(screen.queryByRole('button', { name: /Liberar ciclo/ })).toBeNull();
    });

    it('lease já vencido não oferece liberar (o ciclo já está livre)', () => {
      mocks.isSupervisor = true;
      mocks.configs.push(config({ ...preso, claimed_until: new Date(Date.now() - 60_000).toISOString() }));
      render(<ScheduledReportsManager />);
      expect(screen.queryByRole('button', { name: /Liberar ciclo/ })).toBeNull();
    });
  });
});
