import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render as rtlRender, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';

const render = (ui: ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return rtlRender(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
};

/**
 * IA-058 — aba "Alertas" do consumo de IA.
 *
 * O mecanismo (tick, incidente, bloqueio por capacidade) tem prova própria na
 * migration. A prova AQUI é o que o operador consegue FAZER na tela:
 *   1. capacidade pausada aparece com o par modalidade/finalidade e o motivo da pausa;
 *   2. liberar sem motivo é recusado no cliente — a RPC exige motivo e não pode
 *      ser chamada “só para ver”;
 *   3. leitura que falha mostra erro com nova tentativa, jamais “nada a tratar”.
 */

const { mockFrom, mockRpc, estado } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockRpc: vi.fn(),
  estado: { incidentes: [] as unknown[], capacidades: [] as unknown[], erro: null as unknown },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

const { mockToast } = vi.hoisted(() => ({ mockToast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('sonner', () => ({ toast: mockToast }));

import { AIAnomaliasTab } from '@/components/admin/AIAnomaliasTab';

function cadeia(linhas: unknown[]) {
  const builder: Record<string, unknown> = {};
  const devolve = () => Promise.resolve({ data: linhas, error: estado.erro });
  builder.select = () => builder;
  builder.order = () => builder;
  builder.limit = devolve;
  return builder;
}

const INCIDENTE = {
  id: 'inc-1',
  escopo: 'capacidade',
  alvo_id: 'copilot',
  sinal: 'erros',
  janela: '2026-12-05T10:00:00Z',
  modality: 'text',
  purpose: 'copilot',
  status: 'aberto',
  severidade: 'critico',
  valor: 0.82,
  limiar: 0.5,
  samples: 40,
  ocorrencias: 3,
  ultima_deteccao: '2026-12-05T10:15:00Z',
  reconhecido_em: null,
  resolvido_em: null,
};

const BLOQUEIO = {
  modality: 'text',
  purpose: 'copilot',
  status: 'bloqueada',
  bloqueado_em: '2026-12-05T10:15:00Z',
  liberado_em: null,
  motivo: 'taxa de erro acima do limiar',
  incident_id: 'inc-1',
};

beforeEach(() => {
  mockFrom.mockReset();
  mockRpc.mockReset();
  mockToast.error.mockReset();
  mockToast.success.mockReset();
  estado.erro = null;
  estado.incidentes = [INCIDENTE];
  estado.capacidades = [BLOQUEIO];
  mockFrom.mockImplementation((tabela: string) =>
    cadeia(tabela === 'ai_usage_incidents' ? estado.incidentes : estado.capacidades),
  );
});

describe('IA-058 — aba de alertas de consumo', () => {
  it('mostra a capacidade pausada com modalidade/finalidade e motivo', async () => {
    render(<AIAnomaliasTab />);
    const alvo = await screen.findByTestId('capacidade-text/copilot');
    expect(alvo).toHaveTextContent('text/copilot');
    expect(alvo).toHaveTextContent('taxa de erro acima do limiar');
  });

  it('recusa liberar sem motivo e nao chama a RPC', async () => {
    render(<AIAnomaliasTab />);
    await screen.findByTestId('capacidade-text/copilot');

    fireEvent.click(screen.getByRole('button', { name: /Liberar/i }));
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockToast.error).toHaveBeenCalledWith(expect.stringMatching(/Descreva o motivo/i));
  });

  it('libera com motivo, enviando modalidade e finalidade exatas', async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    render(<AIAnomaliasTab />);
    await screen.findByTestId('capacidade-text/copilot');

    fireEvent.change(screen.getByLabelText(/Motivo da liberação de text\/copilot/i), {
      target: { value: 'causa tratada no provedor' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Liberar/i }));

    await waitFor(() => expect(mockRpc).toHaveBeenCalledTimes(1));
    expect(mockRpc).toHaveBeenCalledWith('ai_capability_unblock', {
      p_modality: 'text',
      p_purpose: 'copilot',
      p_motivo: 'causa tratada no provedor',
    });
  });

  it('mostra o incidente com o sinal em percentual', async () => {
    render(<AIAnomaliasTab />);
    expect(await screen.findByText('82.0% de erro (limiar 50%)')).toBeTruthy();
  });

  it('falha de leitura vira erro com nova tentativa, nunca estado vazio', async () => {
    estado.erro = new Error('permission denied for table ai_usage_incidents');
    render(<AIAnomaliasTab />);
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(/permission denied/);
    expect(screen.getByRole('button', { name: /Tentar de novo/i })).toBeTruthy();
    expect(screen.queryByText(/Nenhuma anomalia registrada/i)).toBeNull();
  });
});
