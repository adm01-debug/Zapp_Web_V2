import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * `get_send_metrics`, `ops_metrics` e `instance_auth_event_series` existiam no
 * banco sem tela (`grep -rn` em src/ só achava o arquivo de tipos gerados).
 *
 * Estes testes rodam o painel REAL contra respostas de RPC no formato do banco e
 * prendem o que importa: os números certos chegam à tela, recusa/erro NUNCA vira
 * zero, um bloco que falha não derruba os outros, e o período pedido chega às
 * RPCs (inclusive a série de autenticação, que não tem 30 dias).
 */
const rpc = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));

import { OperationsMetricsPanel } from '../OperationsMetricsPanel';

const ENVIO = {
  since: '2026-12-06T00:00:00Z',
  until: '2026-12-07T00:00:00Z',
  totals: { sending: 1, sent: 10, delivered: 80, read: 7, failed: 2, total: 100 },
  failure_rate: 0.02,
  avg_attempts: 1.13,
  latency_p95_ms: 2500,
  top_errors: [{ error_code: 'WA_TIMEOUT', count: 5 }],
  by_connection: [{ connection_id: 'c1', connection_name: 'PRINCIPAL', total: 100, failed: 2 }],
};
const OPERACAO = {
  window_hours: 24,
  since: '2026-12-06T00:00:00Z',
  connections: [{ connection_id: 'c1', connection_name: 'PRINCIPAL', incoming: 300, outgoing: 120, failed: 2 }],
  queues: [{ queue_id: 'q1', queue_name: 'Vendas', answered: 40, avg_wait_seconds: 90, p95_wait_seconds: 600 }],
};
const SERIE = [
  { bucket: '2026-12-06T10:00:00Z', instance: 'PRINCIPAL', auth_failures: 2, disconnected: 1, errors: 0, total: 10 },
  { bucket: '2026-12-06T11:00:00Z', instance: 'PRINCIPAL', auth_failures: 1, disconnected: 0, errors: 1, total: 8 },
];

function responder(over: Partial<Record<string, { data?: unknown; error?: unknown }>> = {}) {
  rpc.mockImplementation(async (nome: string) => {
    const padrao: Record<string, { data: unknown; error: null }> = {
      get_send_metrics: { data: ENVIO, error: null },
      ops_metrics: { data: OPERACAO, error: null },
      instance_auth_event_series: { data: SERIE, error: null },
    };
    return over[nome] ?? padrao[nome];
  });
}

function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <OperationsMetricsPanel />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  rpc.mockReset();
});

describe('OperationsMetricsPanel', () => {
  it('mostra envio, volume por conexão, espera por fila e autenticação com os números do banco', async () => {
    responder();
    montar();

    await waitFor(() => expect(screen.getByText('Mensagens enviadas')).toBeTruthy());
    expect(screen.getByText('100')).toBeTruthy();
    expect(screen.getByText('2 (2,0%)')).toBeTruthy();
    expect(screen.getByText('1,13')).toBeTruthy();
    expect(screen.getByText('3s')).toBeTruthy(); // 2500 ms
    expect(screen.getByText('WA_TIMEOUT')).toBeTruthy();

    await waitFor(() => expect(screen.getByText('Vendas')).toBeTruthy());
    expect(screen.getByText('2min')).toBeTruthy(); // espera média 90 s (formatSegundos arredonda para minuto)
    expect(screen.getByText('10min')).toBeTruthy(); // p95 600 s
    expect(screen.getByText('300')).toBeTruthy(); // recebidas da conexão

    // série de autenticação soma os baldes da mesma instância: 2 + 1 falhas, 18 verificações
    await waitFor(() => expect(screen.getByText('18')).toBeTruthy());
    expect(screen.getByText('3')).toBeTruthy();
  });

  it('chama as três RPCs com o período padrão de 24h', async () => {
    responder();
    montar();

    await waitFor(() => expect(rpc).toHaveBeenCalledWith('ops_metrics', { p_window_hours: 24 }));
    expect(rpc).toHaveBeenCalledWith('instance_auth_event_series', { p_window: '24h' });
    const envio = rpc.mock.calls.find((c) => c[0] === 'get_send_metrics');
    expect(envio).toBeTruthy();
    const desde = new Date((envio?.[1] as { p_since: string }).p_since).getTime();
    expect(Date.now() - desde).toBeGreaterThan(23.9 * 3_600_000);
    expect(Date.now() - desde).toBeLessThan(24.1 * 3_600_000);
  });

  it('30 dias: ops_metrics recebe 720, a série cai para 7d e a tela avisa, e o pedido de envio fica dentro do limite do banco', async () => {
    responder();
    montar();
    await waitFor(() => screen.getByText('Mensagens enviadas'));

    fireEvent.click(screen.getByRole('button', { name: 'Últimos 30 dias' }));

    await waitFor(() => expect(rpc).toHaveBeenCalledWith('ops_metrics', { p_window_hours: 720 }));
    expect(rpc).toHaveBeenCalledWith('instance_auth_event_series', { p_window: '7d' });
    await waitFor(() => expect(screen.getByRole('note').textContent).toContain('não existe para 30 dias'));
    const ultimoEnvio = [...rpc.mock.calls].reverse().find((c) => c[0] === 'get_send_metrics');
    const desde = new Date((ultimoEnvio?.[1] as { p_since: string }).p_since).getTime();
    // O banco recusa p_since além de 30 dias: o painel precisa ficar do lado de dentro.
    expect(Date.now() - desde).toBeLessThan(30 * 24 * 3_600_000);
  });

  it('recusa 42501 vira "Acesso negado" no bloco, sem número nenhum', async () => {
    responder({ get_send_metrics: { data: null, error: { code: '42501', message: 'forbidden: admin or supervisor required' } } });
    montar();

    await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(0));
    const alerta = screen.getAllByRole('alert')[0];
    expect(alerta.textContent).toContain('Acesso negado');
    expect(alerta.textContent).not.toContain('supervisor required');
    expect(screen.queryByText('Mensagens enviadas')).toBeNull();
  });

  it('um bloco que falha não derruba os outros', async () => {
    responder({ ops_metrics: { data: null, error: { code: 'XX000', message: 'boom interno' } } });
    montar();

    await waitFor(() => expect(screen.getByText('Mensagens enviadas')).toBeTruthy());
    await waitFor(() => expect(screen.getAllByRole('alert').length).toBe(2)); // volume + espera, mesma RPC
    expect(screen.getAllByRole('alert')[0].textContent).toContain('Tente de novo');
    expect(screen.getAllByRole('alert')[0].textContent).not.toContain('boom interno');
    expect(screen.getByText('18')).toBeTruthy(); // autenticação carregou
  });

  it('corpo fora do contrato é erro, não zero', async () => {
    responder({ get_send_metrics: { data: { qualquer: 'coisa' }, error: null } });
    montar();

    await waitFor(() => expect(screen.getAllByRole('alert')[0].textContent).toContain('fora do formato esperado'));
    expect(screen.queryByText('Mensagens enviadas')).toBeNull();
  });

  it('período sem mensagens diz que não há registro, e latência ausente aparece como traço', async () => {
    responder({
      get_send_metrics: {
        data: { ...ENVIO, totals: { sending: 0, sent: 0, delivered: 0, read: 0, failed: 0, total: 0 }, failure_rate: 0, latency_p95_ms: null, top_errors: [], by_connection: [] },
        error: null,
      },
      ops_metrics: { data: { ...OPERACAO, connections: [], queues: [] }, error: null },
      instance_auth_event_series: { data: [], error: null },
    });
    montar();

    await waitFor(() => expect(screen.getAllByText('Nenhum registro neste período.').length).toBe(4));
  });

  it('fila sem resposta no período mostra traço, não "0s"', async () => {
    responder({
      ops_metrics: {
        data: { ...OPERACAO, queues: [{ queue_id: 'q2', queue_name: 'Suporte', answered: 0, avg_wait_seconds: null, p95_wait_seconds: null }] },
        error: null,
      },
    });
    montar();

    const linha = await waitFor(() => screen.getByText('Suporte').closest('tr') as HTMLElement);
    expect(within(linha).getAllByText('—').length).toBe(2);
  });
});
