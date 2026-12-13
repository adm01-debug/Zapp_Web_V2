import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

/**
 * Entradas do histórico (`entity_versions`) no gerenciador de playbooks: botão "Histórico"
 * no cartão e no diálogo de edição, e o link "Playbooks excluídos". O diálogo de histórico
 * tem teste próprio; aqui ele é um stub que mostra com que props foi aberto.
 */

const PLAYBOOK = {
  id: 'pb-1',
  name: 'Boas-vindas',
  description: null,
  category: 'sales',
  steps: [],
  is_active: true,
  created_at: '2026-12-01T00:00:00Z',
};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ order: async () => ({ data: [PLAYBOOK], error: null }) }),
    }),
  },
}));

vi.mock('../PlaybookHistoryDialog', () => ({
  PlaybookHistoryDialog: (props: { mode: string; open: boolean; playbook?: { id: string } | null; existingIds?: string[] }) =>
    props.open ? (
      <div data-testid={`dialogo-${props.mode}`} data-playbook={props.playbook?.id ?? ''} data-existentes={(props.existingIds ?? []).join(',')} />
    ) : null,
}));

import { PlaybooksManager } from '@/components/admin/PlaybooksManager';

describe('PlaybooksManager — histórico', () => {
  it('o botão "Histórico do playbook" abre o histórico do cartão', async () => {
    render(<PlaybooksManager />);
    await waitFor(() => expect(screen.getByText('Boas-vindas')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Histórico do playbook' }));
    expect(screen.getByTestId('dialogo-historico').getAttribute('data-playbook')).toBe('pb-1');
  });

  it('o diálogo de edição tem "Histórico" e ele troca para o histórico do playbook', async () => {
    render(<PlaybooksManager />);
    await waitFor(() => expect(screen.getByText('Boas-vindas')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Editar playbook' }));
    fireEvent.click(await screen.findByRole('button', { name: /^Histórico$/ }));
    await waitFor(() => expect(screen.getByTestId('dialogo-historico').getAttribute('data-playbook')).toBe('pb-1'));
  });

  it('"Playbooks excluídos" abre a lixeira sabendo quais playbooks existem hoje', async () => {
    render(<PlaybooksManager />);
    await waitFor(() => expect(screen.getByText('Boas-vindas')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Playbooks excluídos'));
    expect(screen.getByTestId('dialogo-lixeira').getAttribute('data-existentes')).toBe('pb-1');
  });
});
