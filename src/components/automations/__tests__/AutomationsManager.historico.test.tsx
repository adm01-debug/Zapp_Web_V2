import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * A trilha `automation_executions` só vale se houver por onde abri-la. Este teste
 * trava a ENTRADA na UI: o botão "Histórico" no cabeçalho do gerenciador e o
 * diálogo que ele abre. Sem isso a tabela volta a ser backend sem tela.
 */

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const encadeado = {
        select: () => encadeado,
        order: () => encadeado,
        limit: () => encadeado,
        eq: () => encadeado,
        then: (aceita: (r: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(aceita),
      };
      return encadeado;
    },
  },
}));

import { AutomationsManager } from '../AutomationsManager';

function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AutomationsManager />
    </QueryClientProvider>,
  );
}

describe('AutomationsManager — entrada do histórico de disparos', () => {
  beforeEach(() => vi.clearAllMocks());

  it('o botão Histórico existe no cabeçalho', async () => {
    montar();
    await waitFor(() => expect(screen.getByRole('button', { name: /histórico/i })).toBeInTheDocument());
  });

  it('o diálogo só abre no clique, e não antes', async () => {
    montar();
    await waitFor(() => expect(screen.getByRole('button', { name: /histórico/i })).toBeInTheDocument());
    expect(screen.queryByText('Histórico de disparos')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /histórico/i }));

    await waitFor(() => expect(screen.getByText('Histórico de disparos')).toBeInTheDocument());
    // O painel monta carregando e só depois resolve: espera o estado final.
    await waitFor(() => expect(screen.getByTestId('execucoes-vazio')).toBeInTheDocument());
  });
});
