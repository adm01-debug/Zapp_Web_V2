import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({ estado: vi.fn() }));

vi.mock('@/hooks/system/useSendMetrics', async () => {
  const real = await vi.importActual<typeof import('@/hooks/system/useSendMetrics')>(
    '@/hooks/system/useSendMetrics',
  );
  return { ...real, useSendMetrics: () => h.estado() };
});

import { SendHealthPanel } from '../SendHealthPanel';

const DADOS = {
  since: '2026-12-05T12:10:00+00:00',
  until: '2026-12-06T12:00:00+00:00',
  totals: { sending: 3, sent: 40, delivered: 30, read: 20, failed: 7, total: 100 },
  failureRate: 0.07,
  avgAttempts: 1.4,
  latencyP95Ms: 2500,
  topErrors: [{ error_code: 'rate_limit', count: 5 }],
  byConnection: [{ connection_id: 'c1', connection_name: 'PRINCIPAL', total: 100, failed: 7 }],
};

function estado(over: Record<string, unknown> = {}) {
  return { data: DADOS, loading: false, error: null, isError: false, refetch: vi.fn(), ...over };
}

beforeEach(() => {
  h.estado.mockReset();
  h.estado.mockReturnValue(estado());
});

describe('SendHealthPanel', () => {
  it('mostra entregues, falhas, em envio e p95', () => {
    render(<SendHealthPanel />);

    expect(screen.getByTestId('saude-envio-entregues')).toHaveTextContent('50');
    expect(screen.getByTestId('saude-envio-falhas')).toHaveTextContent('7');
    expect(screen.getByTestId('saude-envio-em-envio')).toHaveTextContent('3');
    expect(screen.getByTestId('saude-envio-p95')).toHaveTextContent('2,5 s');
  });

  it('taxa de falha acima do limite vira alerta', () => {
    render(<SendHealthPanel />);

    expect(screen.getByTestId('saude-envio-alerta')).toHaveTextContent('7,0%');
  });

  it('taxa dentro do limite não alerta', () => {
    h.estado.mockReturnValue(estado({ data: { ...DADOS, failureRate: 0.01, totals: { ...DADOS.totals, failed: 1 } } }));

    render(<SendHealthPanel />);

    expect(screen.queryByTestId('saude-envio-alerta')).toBeNull();
  });

  it('lista conexões e erros do provedor', () => {
    render(<SendHealthPanel />);

    expect(screen.getByTestId('saude-envio-conexoes')).toHaveTextContent('PRINCIPAL');
    expect(screen.getByTestId('saude-envio-conexoes')).toHaveTextContent('7 falhas');
    expect(screen.getByTestId('saude-envio-erros')).toHaveTextContent('rate_limit');
    expect(screen.getByTestId('saude-envio-erros')).toHaveTextContent('5x');
  });

  it('latência sem carimbo mostra traço', () => {
    h.estado.mockReturnValue(estado({ data: { ...DADOS, latencyP95Ms: null } }));

    render(<SendHealthPanel />);

    expect(screen.getByTestId('saude-envio-p95')).toHaveTextContent('—');
  });

  it('carregando mostra esqueleto', () => {
    h.estado.mockReturnValue(estado({ data: null, loading: true }));

    render(<SendHealthPanel />);

    expect(screen.getByTestId('saude-envio-carregando')).toBeInTheDocument();
    expect(screen.queryByTestId('saude-envio-kpis')).toBeNull();
  });

  it('erro aparece como alerta com a mensagem da RPC', () => {
    h.estado.mockReturnValue(estado({ data: null, isError: true, error: new Error('permission denied') }));

    render(<SendHealthPanel />);

    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent('Não foi possível ler a saúde de envio.');
    expect(alerta).toHaveTextContent('permission denied');
  });

  it('período sem envio mostra vazio, não zeros', () => {
    h.estado.mockReturnValue(estado({ data: { ...DADOS, totals: { ...DADOS.totals, total: 0 } } }));

    render(<SendHealthPanel />);

    expect(screen.getByTestId('saude-envio-vazio')).toBeInTheDocument();
    expect(screen.queryByTestId('saude-envio-kpis')).toBeNull();
  });
});
