import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { ScheduledReportsManager } from '../ScheduledReportsManager';

// DASH-085: a lista de relatórios agendados mostrava só a quantidade de
// destinatários. Quem agenda não descobria que o último envio falhou, saiu pela
// metade ou foi bloqueado (dono sem permissão) — a config parecia saudável.
// Agora o cartão lê `last_delivery_status/at/error`, gravados pela edge.
const mocks = vi.hoisted(() => ({
  configs: [] as Array<Record<string, unknown>>,
}));

vi.mock('@/hooks/dashboard/useScheduledReportConfigs', () => ({
  useScheduledReportConfigs: () => ({
    configs: mocks.configs,
    isLoading: false,
    createConfig: { mutate: vi.fn(), isPending: false },
    toggleActive: { mutate: vi.fn() },
    sendNow: { mutate: vi.fn(), isPending: false },
    deleteConfig: { mutate: vi.fn() },
  }),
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
});
