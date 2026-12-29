import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

/**
 * A policy de escrita de `public.playbooks` filtra por
 * `is_admin_or_supervisor(auth.uid())` SEM levantar erro: a escrita de um agente
 * comum volta `{ data: [], error: null }`. O gerenciador lia só `error` e
 * anunciava "Playbook atualizado" / "Playbook removido" sem nada ter mudado.
 *
 * Aqui o cliente devolve a resposta real do PostgREST nesse caso (zero linhas,
 * sem erro) e a tela tem de mostrar a falha, não o sucesso.
 */

const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock('sonner', () => ({
  toast: { success: (m: string) => toastSuccess(m), error: (m: string) => toastError(m) },
}));

const PLAYBOOK = {
  id: 'pb-1',
  name: 'Boas-vindas',
  description: null,
  category: 'sales',
  steps: [],
  is_active: true,
  created_at: '2026-12-01T00:00:00Z',
};

/** Resposta do PostgREST quando o RLS barra: zero linhas e nenhum erro. */
const escritaBarrada = () => ({
  select: async () => ({ data: [], error: null }),
});

const escritaAceita = () => ({
  select: async () => ({ data: [{ id: PLAYBOOK.id }], error: null }),
});

const ultimoResultado = () => {
  const resultados = escritaUpdate.mock.results;
  return resultados[resultados.length - 1]?.value;
};

const escritaUpdate = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      if (tabela !== 'playbooks') throw new Error(`tabela inesperada: ${tabela}`);
      return {
        select: () => ({ order: async () => ({ data: [PLAYBOOK], error: null }) }),
        update: (payload: Record<string, unknown>) => {
          escritaUpdate(payload);
          return { eq: () => ultimoResultado() };
        },
        delete: () => ({
          eq: () => {
            escritaUpdate({ op: 'delete' });
            return ultimoResultado();
          },
        }),
      };
    },
  },
}));

vi.mock('../PlaybookHistoryDialog', () => ({ PlaybookHistoryDialog: () => null }));

import { PlaybooksManager } from '@/components/admin/PlaybooksManager';

describe('PlaybooksManager — escrita descartada pela RLS', () => {
  beforeEach(() => {
    toastSuccess.mockClear();
    toastError.mockClear();
    escritaUpdate.mockReset();
  });

  it('não anuncia "Playbook atualizado" quando o UPDATE não afeta nenhuma linha', async () => {
    escritaUpdate.mockReturnValue(escritaBarrada());
    render(<PlaybooksManager />);
    await waitFor(() => expect(screen.getByText('Boas-vindas')).toBeInTheDocument());

    fireEvent.click(screen.getByLabelText('Editar playbook'));
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(toastSuccess).not.toHaveBeenCalledWith('Playbook atualizado');
    expect(escritaUpdate).toHaveBeenCalled();
  });

  it('anuncia "Playbook atualizado" quando a escrita persiste', async () => {
    escritaUpdate.mockReturnValue(escritaAceita());
    render(<PlaybooksManager />);
    await waitFor(() => expect(screen.getByText('Boas-vindas')).toBeInTheDocument());

    fireEvent.click(screen.getByLabelText('Editar playbook'));
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Playbook atualizado'));
    expect(toastError).not.toHaveBeenCalled();
  });

  it('não anuncia "Playbook removido" quando o DELETE não afeta nenhuma linha', async () => {
    escritaUpdate.mockReturnValue(escritaBarrada());
    render(<PlaybooksManager />);
    await waitFor(() => expect(screen.getByText('Boas-vindas')).toBeInTheDocument());

    fireEvent.click(screen.getByLabelText('Excluir playbook'));
    fireEvent.click(await screen.findByRole('button', { name: /Excluir|Remover/ }));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(toastSuccess).not.toHaveBeenCalledWith('Playbook removido');
  });
});
