import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

/**
 * X176 — a tela de supressão só mostrava quem ESTÁ na lista. Este teste trava o
 * modal que usa a RPC `talkx_suppression_list`: mostra quem saiu da lista, trata
 * o recorte vazio e, quando o banco nega (`42501`), manda falar com o
 * administrador em vez de "tentar novamente".
 */

const db = vi.hoisted(() => ({
  chamadas: [] as { nome: string; args: unknown }[],
  resposta: { data: null as unknown, error: null as unknown },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: async (nome: string, args?: unknown) => {
      db.chamadas.push({ nome, args });
      return db.resposta;
    },
  },
}));

import { TalkXSuppressionLedgerDialog } from '../TalkXSuppressionLedgerDialog';

function Wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  db.chamadas = [];
  db.resposta = { data: null, error: null };
});

describe('TalkXSuppressionLedgerDialog', () => {
  it('abre no recorte "removidos" e lista quem saiu da lista', async () => {
    db.resposta = {
      data: {
        total: 1,
        rows: [
          {
            id: 'sup-1',
            contact_name: 'Ana Souza',
            phone: '5511999999999',
            reason_label: 'Pediu para parar',
            reason_tone: 'destructive',
            campaign_name: 'Black Friday',
            origin: 'optout',
            created_at: '2026-01-02T03:04:05Z',
            status: 'removido',
          },
        ],
      },
      error: null,
    };

    render(
      <Wrapper>
        <TalkXSuppressionLedgerDialog open onClose={vi.fn()} />
      </Wrapper>,
    );

    await waitFor(() => expect(screen.getByText('Ana Souza')).toBeInTheDocument());
    expect(db.chamadas[0]).toMatchObject({ nome: 'talkx_suppression_list' });
    expect((db.chamadas[0].args as { p_status: string }).p_status).toBe('removido');
    expect(screen.getByRole('list', { name: 'Histórico da supressão medido no servidor' })).toBeInTheDocument();
    expect(screen.getByText('Removido')).toBeInTheDocument();
    expect(screen.getByText('Campanha: Black Friday')).toBeInTheDocument();
    expect(screen.getByText('1 registro em removidos, contados no banco.')).toBeInTheDocument();
  });

  it('recorte sem ninguém mostra o vazio, não a lista', async () => {
    db.resposta = { data: { total: 0, rows: [] }, error: null };
    const { container } = render(
      <Wrapper>
        <TalkXSuppressionLedgerDialog open onClose={vi.fn()} />
      </Wrapper>,
    );

    await waitFor(() =>
      expect(container.ownerDocument.querySelector('[data-talkx-query="empty"]')).not.toBeNull(),
    );
    expect(screen.getByText('Ninguém saiu da lista de supressão neste recorte.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Histórico da supressão medido no servidor' })).toBeNull();
  });

  it('banco negando (42501) manda falar com o administrador', async () => {
    db.resposta = { data: null, error: { code: '42501', message: 'permission denied' } };
    const { container } = render(
      <Wrapper>
        <TalkXSuppressionLedgerDialog open onClose={vi.fn()} />
      </Wrapper>,
    );

    await waitFor(() =>
      expect(container.ownerDocument.querySelector('[data-talkx-query="perm"]')).not.toBeNull(),
    );
    expect(screen.queryByText('Tentar novamente')).toBeNull();
  });

  it('fechado não consulta o banco', () => {
    render(
      <Wrapper>
        <TalkXSuppressionLedgerDialog open={false} onClose={vi.fn()} />
      </Wrapper>,
    );
    expect(db.chamadas).toHaveLength(0);
  });
});
