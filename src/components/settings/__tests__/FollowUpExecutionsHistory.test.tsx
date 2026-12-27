/**
 * Histórico de follow-up: cancelamento de execuções pending/running.
 * O cron `run_followup_sequences` só envia esses dois estados, então o update
 * precisa continuar filtrado por eles e tratar "0 linhas" como erro visível.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FollowUpExecutionsHistory } from '../FollowUpExecutionsHistory';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  in: vi.fn(),
  updateResult: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ order: () => ({ limit: mocks.list }) }),
      update: (values: unknown) => {
        mocks.update(values);
        return {
          eq: (...args: unknown[]) => {
            mocks.eq(...args);
            return {
              in: (...inArgs: unknown[]) => {
                mocks.in(...inArgs);
                return { select: mocks.updateResult };
              },
            };
          },
        };
      },
    }),
  },
}));

vi.mock('@/hooks/ui/use-toast', () => ({ toast: mocks.toast }));

const execution = (id: string, status: string, contact: string) => ({
  id,
  status,
  current_step: 0,
  created_at: '2026-12-25T12:00:00Z',
  sequence: { name: 'Pós-venda' },
  contact: { name: contact, phone: null },
});

function renderHistory() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <FollowUpExecutionsHistory />
    </QueryClientProvider>,
  );
}

async function openConfirmation() {
  fireEvent.click(await screen.findByRole('button', { name: 'Cancelar follow-up Pós-venda de Ana' }));
}

async function confirmCancel() {
  await openConfirmation();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar follow-up' }));
}

describe('FollowUpExecutionsHistory — cancelamento', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.list.mockResolvedValue({
      data: [
        execution('e1', 'pending', 'Ana'),
        execution('e2', 'running', 'Bia'),
        execution('e3', 'completed', 'Caio'),
        execution('e4', 'cancelled', 'Davi'),
      ],
      error: null,
    });
    mocks.updateResult.mockResolvedValue({ data: [{ id: 'e1' }], error: null });
  });

  it('rotula pending/running e oferece cancelar só neles', async () => {
    renderHistory();

    expect(await screen.findByText('Pendente')).toBeInTheDocument();
    expect(screen.getByText('Em andamento')).toBeInTheDocument();
    expect(screen.queryByText('Ativo')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Cancelar follow-up/ })).toHaveLength(2);
  });

  it('grava cancelled somente enquanto ainda pending/running', async () => {
    renderHistory();
    await confirmCancel();

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: 'Follow-up cancelado' }));
    expect(mocks.update).toHaveBeenCalledWith({ status: 'cancelled', next_step_at: null });
    expect(mocks.eq).toHaveBeenCalledWith('id', 'e1');
    expect(mocks.in).toHaveBeenCalledWith('status', ['pending', 'running']);
    await waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2));
  });

  it('não grava nada se o usuário voltar na confirmação', async () => {
    renderHistory();
    await openConfirmation();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));

    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('avisa quando o update não afeta nenhuma linha', async () => {
    mocks.updateResult.mockResolvedValue({ data: [], error: null });
    renderHistory();
    await confirmCancel();

    await waitFor(() =>
      expect(mocks.toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Não foi possível cancelar', variant: 'destructive' }),
      ),
    );
    expect(mocks.toast).not.toHaveBeenCalledWith({ title: 'Follow-up cancelado' });
  });

  it('mostra erro com nova tentativa em vez de lista vazia', async () => {
    mocks.list.mockResolvedValue({ data: null, error: new Error('falhou') });
    renderHistory();

    expect(await screen.findByText('Erro ao carregar execuções')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    expect(screen.queryByText('Sem execuções')).not.toBeInTheDocument();
  });
});
