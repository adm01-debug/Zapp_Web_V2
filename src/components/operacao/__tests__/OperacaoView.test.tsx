/**
 * Tela Operação — `public.ops_metrics` + `public.get_send_metrics`.
 *
 * O defeito: as duas RPCs existiam no banco oficial e NENHUMA tela as chamava — espera
 * por fila e saúde do envio só saíam por SQL. Antes da correção (vermelho):
 * `OperacaoView` não existia.
 *
 * Mock só no limite (cliente Supabase): a tela, o hook e os formatadores reais rodam. As
 * respostas usam a forma exata do jsonb que as funções devolvem.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { mockRpc } = vi.hoisted(() => ({ mockRpc: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mockRpc } }));

const roleState = { isSupervisor: true, isAdmin: false, loading: false };
vi.mock('@/hooks/system/useUserRole', () => ({ useUserRole: () => roleState }));

import { OperacaoView } from '../OperacaoView';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

/** Forma do jsonb de `ops_metrics(24)`. */
const OPS = {
  window_hours: 24,
  since: '2026-12-05T03:00:00+00:00',
  connections: [
    {
      connection_id: '3b0f7f2e-887a-4c00-97de-012313649f9b',
      connection_name: 'Promo Brindes WhatsApp',
      incoming: 28200,
      outgoing: 1884,
      failed: 2,
    },
  ],
  queues: [
    {
      queue_id: '4daa900c-ea89-47d5-8c04-5a188cae296e',
      queue_name: 'Fila Geral',
      answered: 1350,
      avg_wait_seconds: 114414.75,
      p95_wait_seconds: 604479.84,
    },
  ],
};

/** Forma do jsonb de `get_send_metrics(p_since)`. */
const ENVIO = {
  since: '2026-12-05T03:00:00+00:00',
  until: '2026-12-06T03:00:00+00:00',
  totals: { sending: 3, sent: 40, delivered: 1500, read: 300, failed: 5, total: 1848 },
  failure_rate: 0.0027,
  avg_attempts: 1.08,
  latency_p95_ms: 2450.5,
  top_errors: [{ error_code: 'rate_limited', count: 4 }],
  by_connection: [
    {
      connection_id: '3b0f7f2e-887a-4c00-97de-012313649f9b',
      connection_name: 'Promo Brindes WhatsApp',
      total: 1844,
      failed: 2,
    },
  ],
};

function responder(nome: string) {
  return nome === 'ops_metrics'
    ? { data: OPS, error: null }
    : { data: ENVIO, error: null };
}

beforeEach(() => {
  vi.clearAllMocks();
  roleState.isSupervisor = true;
  roleState.loading = false;
  mockRpc.mockImplementation((nome: string) => Promise.resolve(responder(nome)));
});

describe('OperacaoView — números de operação', () => {
  it('chama as duas RPCs com a janela de 24h e mostra espera, volume e saúde do envio', async () => {
    render(<OperacaoView />, { wrapper: TestQueryWrapper });

    await waitFor(() => expect(screen.getByText('Fila Geral')).toBeTruthy());

    expect(mockRpc).toHaveBeenCalledWith('ops_metrics', { p_window_hours: 24 });
    const chamadaEnvio = mockRpc.mock.calls.find(([nome]) => nome === 'get_send_metrics');
    expect(chamadaEnvio).toBeTruthy();
    // 24h atrás (com o minuto de folga que a RPC exige na janela de 30 dias).
    expect(typeof (chamadaEnvio?.[1] as { p_since: string }).p_since).toBe('string');

    // Espera média de 114.414s = 1d 7h; p95 de 604.479s = 6d 23h.
    expect(screen.getByText('1d 7h')).toBeTruthy();
    expect(screen.getByText('6d 23h')).toBeTruthy();
    expect(screen.getByText('1.350')).toBeTruthy();

    // Volume por conexão (recebidas) e totais de envio.
    expect(screen.getByText('28.200')).toBeTruthy();
    expect(screen.getByText('1.848')).toBeTruthy();
    expect(screen.getByText('taxa de 0,27%')).toBeTruthy();
    expect(screen.getByText('2,5 s')).toBeTruthy();
    expect(screen.getByText('rate_limited')).toBeTruthy();
  });

  it('trocar a janela refaz as duas consultas com 168 horas', async () => {
    render(<OperacaoView />, { wrapper: TestQueryWrapper });
    await waitFor(() => expect(screen.getByText('Fila Geral')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: '7 dias' }));

    await waitFor(() =>
      expect(mockRpc).toHaveBeenCalledWith('ops_metrics', { p_window_hours: 168 }),
    );
    expect(mockRpc.mock.calls.filter(([nome]) => nome === 'get_send_metrics').length).toBeGreaterThan(1);
  });

  it('erro de permissão da RPC fica na tela, sem vazar a mensagem do banco', async () => {
    mockRpc.mockImplementation((nome: string) =>
      Promise.resolve(
        nome === 'ops_metrics'
          ? { data: null, error: { message: 'staff_required', code: '42501' } }
          : { data: ENVIO, error: null },
      ),
    );

    render(<OperacaoView />, { wrapper: TestQueryWrapper });

    await waitFor(() => expect(screen.getByTestId('ops-erro')).toBeTruthy());
    expect(screen.queryByText(/staff_required/)).toBeNull();
    // A saúde do envio continua na tela: um painel não derruba o outro.
    expect(screen.getByText('1.848')).toBeTruthy();
  });

  it('janela sem movimento mostra estado vazio em vez de tabela em branco', async () => {
    mockRpc.mockImplementation((nome: string) =>
      Promise.resolve(
        nome === 'ops_metrics'
          ? { data: { ...OPS, connections: [], queues: [] }, error: null }
          : {
              data: { ...ENVIO, top_errors: [], by_connection: [], totals: { sending: 0, sent: 0, delivered: 0, read: 0, failed: 0, total: 0 } },
              error: null,
            },
      ),
    );

    render(<OperacaoView />, { wrapper: TestQueryWrapper });

    await waitFor(() => expect(screen.getByText('Nenhum atendimento respondido nesta janela.')).toBeTruthy());
    expect(screen.getByText('Nenhuma mensagem nesta janela.')).toBeTruthy();
    expect(screen.getByText('Nenhum envio nesta janela.')).toBeTruthy();
    expect(screen.getByTestId('envio-sem-erros')).toBeTruthy();
  });

  it('atendente comum não vê os números: as RPCs recusariam', () => {
    roleState.isSupervisor = false;

    render(<OperacaoView />, { wrapper: TestQueryWrapper });

    expect(screen.getByText('Acesso Restrito')).toBeTruthy();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('espera o papel carregar antes de decidir', () => {
    roleState.isSupervisor = false;
    roleState.loading = true;

    render(<OperacaoView />, { wrapper: TestQueryWrapper });

    expect(screen.queryByText('Acesso Restrito')).toBeNull();
    expect(mockRpc).not.toHaveBeenCalled();
  });
});
