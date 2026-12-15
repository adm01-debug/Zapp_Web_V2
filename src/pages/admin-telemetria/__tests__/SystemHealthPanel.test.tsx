import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * As edges `status`, `health` e `metrics` existiam deployadas e sem nenhuma tela.
 * Estes testes rodam o painel REAL contra as respostas de verdade das três e prendem
 * o que importa: "fora do ar", "sem permissão" e "não deu para checar" são estados
 * distintos na tela, e nenhum deles aparece como contador zero.
 */
const invoke = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } },
}));
vi.mock('@/lib/logger', () => ({ log: { warn: vi.fn(), error: vi.fn(), debug: vi.fn(), info: vi.fn() } }));

import { SystemHealthPanel } from '../SystemHealthPanel';

const METRICS_OK = `# HELP zapp_edge_up ok
# TYPE zapp_edge_up gauge
zapp_edge_up 1
zapp_webhook_rate_limit_rows_24h 12
zapp_rate_limit_events_24h 0
zapp_query_telemetry_events_24h 345
`;

function respostaDeErro(status: number, corpo?: unknown) {
  // O `context` do FunctionsHttpError é a própria Response: tem json() e clone().
  const context = {
    status,
    json: async () => corpo ?? {},
    clone: () => ({ json: async () => corpo ?? {} }),
  };
  return { data: null, error: { message: 'edge error', context } };
}

function responder(over: Partial<Record<string, unknown>> = {}) {
  invoke.mockImplementation(async (nome: string) => {
    const padrao: Record<string, unknown> = {
      status: { data: { status: 'ok', service: 'zapp-web-v2-edges', version: 'unknown', time: '2026-12-07T01:00:00Z' }, error: null },
      health: { data: { status: 'healthy', checks: { database: { status: 'up', latency_ms: 42 } } }, error: null },
      metrics: { data: METRICS_OK, error: null },
    };
    return over[nome] ?? padrao[nome];
  });
}

function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SystemHealthPanel />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  invoke.mockReset();
});

describe('SystemHealthPanel', () => {
  it('tudo no ar: mostra as três checagens verdes, a latência e os contadores', async () => {
    responder();
    montar();

    await waitFor(() => expect(screen.getAllByText('No ar').length).toBe(3));
    expect(screen.getByText('zapp-web-v2-edges')).toBeTruthy();
    expect(screen.getByText('não informada')).toBeTruthy(); // version 'unknown' não é mostrada crua
    expect(screen.getByText(/42/)).toBeTruthy();
    expect(screen.getByText('345')).toBeTruthy();
    expect(screen.getByText('0')).toBeTruthy(); // zero real aparece como 0
    expect(invoke).toHaveBeenCalledWith('status');
    expect(invoke).toHaveBeenCalledWith('health');
    expect(invoke).toHaveBeenCalledWith('metrics');
  });

  it('banco fora (503) é "Fora do ar" e diz que o banco não respondeu, sem apagar as outras checagens', async () => {
    responder({ health: respostaDeErro(503, { status: 'unhealthy', checks: { database: { status: 'down', latency_ms: 5000 } } }) });
    montar();

    await waitFor(() => expect(screen.getByText('Fora do ar')).toBeTruthy());
    expect(screen.getByText(/banco de dados não respondeu/i)).toBeTruthy();
    expect(screen.getByText(/5000/)).toBeTruthy();
    expect(screen.getAllByText('No ar').length).toBe(2);
  });

  it('403 vira "Sem permissão", não "Fora do ar", e não mostra contador', async () => {
    responder({ metrics: respostaDeErro(403) });
    montar();

    await waitFor(() => expect(screen.getByText('Sem permissão')).toBeTruthy());
    expect(screen.getAllByRole('alert')[0].textContent).toContain('administrador ou supervisor');
    expect(screen.queryByText('Consultas medidas')).toBeNull();
    expect(screen.queryByText('Fora do ar')).toBeNull();
  });

  it('expositor que responde zapp_edge_up 0 é "Fora do ar"', async () => {
    responder({ metrics: { data: '# TYPE zapp_edge_up gauge\nzapp_edge_up 0\n', error: null } });
    montar();

    await waitFor(() => expect(screen.getByText('Fora do ar')).toBeTruthy());
    expect(screen.queryByText('Consultas medidas')).toBeNull();
  });

  it('corpo fora do formato é "Não deu para checar", nunca verde', async () => {
    responder({ status: { data: { qualquer: 'coisa' }, error: null }, metrics: { data: 'lixo\n', error: null } });
    montar();

    await waitFor(() => expect(screen.getAllByText('Não deu para checar').length).toBe(2));
    expect(screen.getAllByRole('alert')[0].textContent).toContain('fora do formato');
  });

  it('"Checar de novo" chama as três edges outra vez', async () => {
    responder();
    montar();
    await waitFor(() => expect(screen.getAllByText('No ar').length).toBe(3));
    invoke.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Checar de novo' }));

    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(3));
  });
});
