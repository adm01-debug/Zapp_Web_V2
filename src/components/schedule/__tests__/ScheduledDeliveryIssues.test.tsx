/**
 * Agendada que não saiu precisa aparecer na tela, com o motivo; a que está em envio
 * aparece como "Enviando", nunca como enviada.
 */
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const held = vi.hoisted(() => ({
  result: { data: [] as unknown[], error: null as { message: string } | null },
  statuses: [] as string[],
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const query = {
        select: () => query,
        in: (_column: string, values: string[]) => { held.statuses = values; return query; },
        gte: () => query,
        order: () => query,
        limit: () => Promise.resolve(held.result),
      };
      return query;
    },
  },
}));

vi.mock('../ScheduleCalendarView', () => ({ ScheduleCalendarView: () => null }));

import { ScheduledDeliveryIssues } from '../ScheduledDeliveryIssues';

const linha = (id: string, status: string, error_message: string | null) => ({
  id, status, error_message,
  content: `mensagem ${id}`,
  scheduled_at: '2026-12-25T13:00:00.000Z',
  contacts: { name: 'Ana' },
});

function renderizar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ScheduledDeliveryIssues />
    </QueryClientProvider>,
  );
}

describe('ScheduledDeliveryIssues', () => {
  beforeEach(() => {
    held.result = { data: [], error: null };
  });

  it('mostra falha com motivo, expirada e em envio', async () => {
    held.result.data = [
      linha('a', 'failed', 'conexao_invalida'),
      linha('b', 'expired', 'expirada: atraso acima de 15 min'),
      linha('c', 'sending', null),
    ];
    renderizar();

    expect(await screen.findByText('Falhou')).toBeInTheDocument();
    expect(screen.getByText(/desconectada ou indisponível/)).toBeInTheDocument();
    expect(screen.getByText('Expirada')).toBeInTheDocument();
    expect(screen.getByText('Enviando')).toBeInTheDocument();
    expect(held.statuses).toEqual(['sending', 'failed', 'expired']);
  });

  it('diz quando não há problema', async () => {
    renderizar();
    expect(await screen.findByText(/Nenhum envio com falha/)).toBeInTheDocument();
  });

  it('erro de leitura não parece lista vazia', async () => {
    held.result = { data: [], error: { message: 'boom' } };
    renderizar();
    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
});
