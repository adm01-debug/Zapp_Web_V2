import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

// Mock no limite do módulo de dados: o componente real roda, só as linhas da
// lixeira e as ações são controladas pelo teste.
const { mockRows, mockActions } = vi.hoisted(() => ({
  mockRows: vi.fn(),
  mockActions: vi.fn(),
}));

vi.mock('@/hooks/contacts/useContactsTrash', () => ({
  useContactsTrash: mockRows,
  useContactsTrashActions: mockActions,
}));

import { ContactsTrashDialog } from '../ContactsTrashDialog';

/**
 * CT-086 — decisão do dono (15/12/2026, TAREFA do coordenador no mural):
 * nada é apagado. O expurgo definitivo foi desligado no banco, então a tela
 * não pode oferecer o caminho de apagar nem prometer prazo de expurgo.
 */
const linha = {
  id: 'c1',
  name: 'Maria Souza',
  phone: '11999998888',
  company: 'Promo Brindes',
  deleted_at: '2026-09-30T15:08:23.908994+00:00',
  purge_after: null,
  days_left: null,
};

describe('CT-086 lixeira sem expurgo', () => {
  it('não oferece "Apagar de vez" nem fala em prazo de expurgo', () => {
    mockRows.mockReturnValue({ rows: [linha], isLoading: false, isError: false, refetch: vi.fn() });
    mockActions.mockReturnValue({
      restaurar: { mutate: vi.fn(), isPending: false, variables: undefined },
      expurgar: { mutate: vi.fn(), isPending: false, variables: undefined },
    });

    render(<ContactsTrashDialog open onOpenChange={() => {}} />);

    expect(screen.queryByRole('button', { name: /apagar de vez/i })).toBeNull();
    expect(screen.queryByText(/apagar de vez/i)).toBeNull();
    expect(screen.queryByText(/expira em/i)).toBeNull();
    expect(screen.queryByText(/prazo de retenção cumprido/i)).toBeNull();
    expect(screen.getByText(/guardados aqui para sempre/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /restaurar/i })).toBeTruthy();
  });
});
