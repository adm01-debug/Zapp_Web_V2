/**
 * CT-086/CT-087 — lixeira de contatos (UI).
 *
 * Cobre o que o operador faz: abrir, ver os dias restantes de cada contato,
 * restaurar um e restaurar a seleção da página. O painel não é decorativo — o
 * defeito original era justamente não existir tela para desfazer a exclusão.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { useState } from 'react';

const estado = vi.hoisted(() => ({
  rows: [] as unknown[],
  total: 0,
  isLoading: false,
  isError: false,
  restoreMutate: vi.fn(),
  expireMutate: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('@/hooks/crm/useContactTrash', () => ({
  CONTACT_TRASH_PAGE_SIZE: 30,
  useContactTrash: () => ({
    rows: estado.rows,
    total: estado.total,
    isLoading: estado.isLoading,
    isError: estado.isError,
    error: null,
    refetch: estado.refetch,
  }),
  useRestoreContacts: () => ({ mutateAsync: estado.restoreMutate, isPending: false }),
  useExpireContactTrash: () => ({ mutateAsync: estado.expireMutate, isPending: false }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }));

import { ContactTrashDialog } from '@/components/contacts/ContactTrashDialog';

const ITENS = [
  { id: 'a', name: 'Ana Silva', phone: '11999990000', email: null, company: 'ACME', deleted_at: '2026-12-01T10:00:00Z', days_left: 18 },
  { id: 'b', name: 'Bia Souza', phone: null, email: 'bia@x.com', company: null, deleted_at: '2026-11-20T10:00:00Z', days_left: 0 },
];

beforeEach(() => {
  estado.rows = [];
  estado.total = 0;
  estado.isLoading = false;
  estado.isError = false;
  estado.restoreMutate.mockReset();
  estado.restoreMutate.mockResolvedValue(1);
  estado.expireMutate.mockReset();
  estado.expireMutate.mockResolvedValue(0);
  estado.refetch.mockReset();
});

function abrir() {
  render(<ContactTrashDialog open onOpenChange={() => {}} />);
}

describe('ContactTrashDialog', () => {
  it('lista os contatos com os dias restantes e marca o vencido', () => {
    estado.rows = ITENS;
    estado.total = 2;
    abrir();

    expect(screen.getByText('Ana Silva')).toBeInTheDocument();
    expect(screen.getByText('restam 18 dias')).toBeInTheDocument();
    expect(screen.getByText('expira hoje')).toBeInTheDocument();
    expect(screen.getByText(/2 contato\(s\) na lixeira/)).toBeInTheDocument();
  });

  it('restaura um contato da linha e avisa a tela para recarregar', async () => {
    estado.rows = [ITENS[0]];
    estado.total = 1;
    const onRestored = vi.fn();
    render(<ContactTrashDialog open onOpenChange={() => {}} onRestored={onRestored} />);

    fireEvent.click(screen.getByRole('button', { name: /Restaurar/i }));

    await waitFor(() => expect(estado.restoreMutate).toHaveBeenCalledWith(['a']));
    await waitFor(() => expect(onRestored).toHaveBeenCalled());
  });

  it('restaura em lote a seleção da página', async () => {
    estado.rows = ITENS;
    estado.total = 2;
    const onRestored = vi.fn();
    render(<ContactTrashDialog open onOpenChange={() => {}} onRestored={onRestored} />);

    fireEvent.click(screen.getByRole('button', { name: 'Selecionar página' }));
    fireEvent.click(screen.getByRole('button', { name: /Restaurar selecionados/i }));

    await waitFor(() => expect(estado.restoreMutate).toHaveBeenCalledWith(['a', 'b']));
  });

  it('mostra o vazio explicando a retenção quando não há excluídos', () => {
    abrir();
    expect(screen.getByText('A lixeira está vazia')).toBeInTheDocument();
    expect(screen.getByText(/aparecem aqui por 30 dias/i)).toBeInTheDocument();
  });

  it('limpa a busca ao fechar, para a proxima abertura comecar do zero', () => {
    estado.rows = ITENS;
    estado.total = ITENS.length;

    function Controlado() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button onClick={() => setOpen(true)}>reabrir</button>
          <ContactTrashDialog open={open} onOpenChange={setOpen} />
        </>
      );
    }

    render(<Controlado />);
    fireEvent.change(screen.getByLabelText('Buscar na lixeira'), { target: { value: 'ana' } });
    expect(screen.getByLabelText('Buscar na lixeira')).toHaveValue('ana');

    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Fechar' })); });
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'reabrir' })); });

    expect(screen.getByLabelText('Buscar na lixeira')).toHaveValue('');
  });

  it('mostra o erro de permissão em vez de lista vazia', () => {
    estado.isError = true;
    abrir();
    expect(screen.getByText('Não foi possível ler a lixeira.')).toBeInTheDocument();
  });
});
