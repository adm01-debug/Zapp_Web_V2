/**
 * CT-086 -- tela da lixeira.
 *
 * Contrato: a lista vem da RPC, "Restaurar" chama a restauracao daquele contato e avisa a tela
 * de contatos (`onRestored`) para refazer a lista. Sem essa chamada o contato volta ao banco
 * mas continua invisivel na tela.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mutate = vi.fn();
const refetch = vi.fn();
const estado = {
  contacts: [] as Array<Record<string, unknown>>,
  isLoading: false,
  error: null as unknown,
  refetch,
  restore: { mutate, isPending: false, isError: false, error: null as unknown },
};

vi.mock('@/hooks/crm/useContactTrash', () => ({
  useContactTrash: () => estado,
}));

import { ContactTrashDialog } from '@/components/contacts/ContactTrashDialog';

const LINHA = {
  id: 'c-1', name: 'Ana Souza', phone: '11999999999', email: null, contact_type: 'cliente',
  company: 'Promo', assigned_to: null, queue_id: null, avatar_url: null,
  deleted_at: '2026-12-01T10:00:00Z', deleted_by: null, deleted_by_name: 'Bruno',
};

beforeEach(() => {
  mutate.mockReset();
  estado.contacts = [];
  estado.isLoading = false;
  estado.error = null;
  estado.restore = { mutate, isPending: false, isError: false, error: null };
});

describe('ContactTrashDialog', () => {
  it('mostra o vazio quando nao ha contato na lixeira', () => {
    render(<ContactTrashDialog open onOpenChange={() => {}} />);
    expect(screen.getByText(/Nenhum contato na lixeira/i)).toBeTruthy();
  });

  it('restaura o contato da linha e avisa a tela', async () => {
    estado.contacts = [LINHA];
    mutate.mockImplementation((_ids: string[], opts?: { onSuccess?: () => void }) => opts?.onSuccess?.());
    const onRestored = vi.fn();
    render(<ContactTrashDialog open onOpenChange={() => {}} onRestored={onRestored} />);

    await act(async () => {
      await userEvent.click(screen.getByRole('button', { name: /Restaurar Ana Souza/i }));
    });

    expect(mutate).toHaveBeenCalledWith(['c-1'], expect.anything());
    expect(onRestored).toHaveBeenCalled();
  });

  it('explica quando a migration ainda nao foi aplicada', () => {
    estado.error = new Error('Could not find the function public.list_deleted_contacts');
    render(<ContactTrashDialog open onOpenChange={() => {}} />);
    expect(screen.getByRole('alert').textContent).toMatch(/migration CT-086/i);
  });
});
