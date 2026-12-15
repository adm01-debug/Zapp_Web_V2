import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * `public.ai_jobs` tinha RLS habilitada, ZERO policies e SELECT só para
 * service_role: 18.541 execuções falhadas sem nenhuma tela e sem ninguém
 * conseguir ler. Estes testes rodam o painel REAL contra o corpo da RPC
 * `ai_jobs_health` e prendem: os números certos, recusa como recusa, e função
 * ainda não publicada dita em palavras — nunca "fila saudável".
 */
const rpc = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));

import { AiJobsPanel } from '../AiJobsPanel';

const CORPO = {
  window_hours: 168,
  since: '2026-11-30T00:00:00Z',
  totals: { queued: 0, running: 1, partial: 0, succeeded: 1978, failed: 6306, cancelled: 0, outcome_unknown: 4, total: 8289 },
  failures: [
    { error_code: 'BUDGET_EXCEEDED', function_name: 'copilot-live', kind: 'copilot.tick', count: 3328, last_at: '2026-12-05T18:39:03Z' },
    { error_code: 'CIRCUIT_OPEN', function_name: 'copilot-live', kind: 'copilot.tick', count: 2677, last_at: '2026-12-04T19:51:39Z' },
  ],
  queue: { queued: 2, available_now: 1, running: 1, lease_expired: 1, expired: 0, oldest_queued_at: '2026-12-07T01:00:00Z' },
  recent_failures: [
    { id: 'a1', kind: 'copilot.tick', function_name: 'copilot-live', status: 'failed', error_code: 'CIRCUIT_OPEN', attempt_count: 3, max_attempts: 3, created_at: '2026-12-04T19:51:39Z', finished_at: null },
  ],
};

function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AiJobsPanel />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  rpc.mockReset();
});

describe('AiJobsPanel', () => {
  it('abre em 7 dias e mostra tentativas, falhas com percentual, motivos e o que travou', async () => {
    rpc.mockResolvedValue({ data: CORPO, error: null });
    montar();

    await waitFor(() => expect(rpc).toHaveBeenCalledWith('ai_jobs_health', { p_window_hours: 168 }));
    await waitFor(() => expect(screen.getByText('8.289')).toBeTruthy());
    expect(screen.getByText('1.978')).toBeTruthy();
    expect(screen.getByText('6.306 (76,1%)')).toBeTruthy();
    expect(screen.getByText('BUDGET_EXCEEDED')).toBeTruthy();
    expect(screen.getByText('3.328')).toBeTruthy();
    expect(screen.getByText('Travadas (sem retomar)')).toBeTruthy();
    expect(screen.getByText('3 de 3')).toBeTruthy();
  });

  it('o período muda o que é pedido ao banco', async () => {
    rpc.mockResolvedValue({ data: CORPO, error: null });
    montar();
    await waitFor(() => screen.getByText('8.289'));

    fireEvent.click(screen.getByRole('button', { name: 'Últimas 24 horas' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('ai_jobs_health', { p_window_hours: 24 }));

    fireEvent.click(screen.getByRole('button', { name: 'Últimos 30 dias' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('ai_jobs_health', { p_window_hours: 720 }));
  });

  it('acesso negado aparece como recusa e nenhum número é mostrado', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied for table ai_jobs' } });
    montar();

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Acesso negado'));
    expect(screen.getByRole('alert').textContent).not.toContain('ai_jobs');
    expect(screen.queryByText('Tentativas')).toBeNull();
  });

  it('função ainda não aplicada no banco é dita em palavras, não como fila vazia', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
    montar();

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('ainda não está publicada'));
    expect(screen.queryByText('Nenhuma execução de IA neste período.')).toBeNull();
  });

  it('período sem execução diz que não houve, e não mostra 0%', async () => {
    rpc.mockResolvedValue({
      data: { window_hours: 24, since: '2026-12-06T00:00:00Z', totals: { total: 0 }, failures: [], queue: { queued: 0 }, recent_failures: [] },
      error: null,
    });
    montar();

    await waitFor(() => expect(screen.getByText('Nenhuma execução de IA neste período.')).toBeTruthy());
    expect(screen.getByText('Nada parado na fila.')).toBeTruthy();
    expect(screen.queryByText(/0,0%/)).toBeNull();
  });

  it('corpo fora do contrato é erro, não fila saudável', async () => {
    rpc.mockResolvedValue({ data: { qualquer: 'coisa' }, error: null });
    montar();

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('fora do formato esperado'));
  });

  it('não mostra o conteúdo que a IA processava e avisa disso', async () => {
    rpc.mockResolvedValue({ data: CORPO, error: null });
    montar();

    await waitFor(() => expect(screen.getByText(/não aparece aqui de propósito/)).toBeTruthy());
  });
});
