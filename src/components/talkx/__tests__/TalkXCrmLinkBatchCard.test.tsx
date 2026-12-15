import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TalkXCrmLinkBatchCard } from '../tracking/TalkXCrmLinkBatchCard';

/**
 * Painel "Vínculo em lote com o CRM 360" (X036).
 *
 * O que este arquivo prova: o botão que faltava existe, dispara o lote com o
 * limite do contrato da edge (100), mostra o resumo e exibe a trilha de quem
 * não vinculou (com o motivo). Antes do card, o backend do lote não tinha
 * nenhuma entrada na tela.
 */

const estado = vi.hoisted(() => ({
  issues: { data: [] as unknown[], isLoading: false, error: null as Error | null },
  mutate: vi.fn(),
  lote: { isPending: false, isError: false, error: null as Error | null },
}));

vi.mock('@/hooks/integrations/useTalkXCrmLinkBatch', () => ({
  useTalkXCrmLinkIssues: () => ({ ...estado.issues, refetch: vi.fn() }),
  useRunCrmLinkBatch: () => ({ ...estado.lote, mutate: estado.mutate }),
}));

beforeEach(() => {
  estado.issues = { data: [], isLoading: false, error: null };
  estado.mutate = vi.fn();
  estado.lote = { isPending: false, isError: false, error: null };
});

describe('TalkXCrmLinkBatchCard', () => {
  it('sem problemas na trilha, explica que a fila vincularia', () => {
    render(<TalkXCrmLinkBatchCard />);
    expect(screen.getByTestId('talkx-crm-link-batch-vazio')).toBeTruthy();
  });

  it('o botão dispara o lote com o limite do contrato da edge', () => {
    render(<TalkXCrmLinkBatchCard />);
    fireEvent.click(screen.getByTestId('talkx-crm-link-batch-rodar'));
    expect(estado.mutate).toHaveBeenCalledTimes(1);
    expect(estado.mutate.mock.calls[0][0]).toBe(100);
  });

  it('mostra o resumo do lote quando ele termina', async () => {
    estado.mutate = vi.fn((_limit: number, options: { onSuccess: (r: unknown) => void }) => {
      options.onSuccess({ queued: 8, received: 8, linked: 6, issues: 2 });
    });
    render(<TalkXCrmLinkBatchCard />);
    fireEvent.click(screen.getByTestId('talkx-crm-link-batch-rodar'));
    await waitFor(() => {
      expect(screen.getByTestId('talkx-crm-link-batch-resultado').textContent)
        .toBe('Lote de 8: 6 vinculado(s) e 2 ficaram na trilha.');
    });
  });

  it('fila vazia diz que todo mundo já está vinculado', async () => {
    estado.mutate = vi.fn((_limit: number, options: { onSuccess: (r: unknown) => void }) => {
      options.onSuccess({ queued: 0, received: 0, linked: 0, issues: 0 });
    });
    render(<TalkXCrmLinkBatchCard />);
    fireEvent.click(screen.getByTestId('talkx-crm-link-batch-rodar'));
    await waitFor(() => {
      expect(screen.getByTestId('talkx-crm-link-batch-resultado').textContent)
        .toContain('todo mundo já está vinculado');
    });
  });

  it('explica por que cada contato ficou na trilha', () => {
    estado.issues.data = [
      {
        contact_id: '11111111-2222-3333-4444-555555555555',
        status: 'conflict',
        detail: 'telefone com mais de um contato no CRM',
        attempts: 3,
        first_seen_at: '2026-12-01T10:00:00.000Z',
        last_seen_at: '2026-12-06T10:00:00.000Z',
      },
      {
        contact_id: '99999999-2222-3333-4444-555555555555',
        status: 'no_match',
        detail: 'sem contato no CRM para este telefone',
        attempts: 1,
        first_seen_at: '2026-12-01T10:00:00.000Z',
        last_seen_at: '2026-12-06T10:00:00.000Z',
      },
    ];
    render(<TalkXCrmLinkBatchCard />);
    expect(screen.getByText('Mais de um contato no CRM')).toBeTruthy();
    expect(screen.getByText('Não achei no CRM')).toBeTruthy();
    expect(screen.getByText(/3 tentativa/)).toBeTruthy();
  });

  it('erro do lote aparece na tela em vez de sumir', () => {
    estado.lote = { isPending: false, isError: true, error: new Error('Forbidden') };
    render(<TalkXCrmLinkBatchCard />);
    expect(screen.getByTestId('talkx-crm-link-batch-erro').textContent).toContain('Forbidden');
  });
});
