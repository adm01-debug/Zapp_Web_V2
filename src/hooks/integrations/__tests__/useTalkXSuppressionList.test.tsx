import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

/**
 * `talkx_suppression_list` existia no banco sem nenhum chamador. Este teste trava:
 *  1) o recorte da tela (status, busca e página) vai para a RPC pelo nome;
 *  2) busca vazia não vira filtro (o banco devolveria lista vazia à toa);
 *  3) a recusa de papel (`42501`) sobe CRUA, porque é o boundary que separa
 *     "sem permissão" de "falhou".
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

import { useTalkXSuppressionList } from '../useTalkXSuppressionList';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  db.chamadas = [];
  db.resposta = { data: null, error: null };
});

describe('useTalkXSuppressionList', () => {
  it('manda status, limite e offset da página pedida', async () => {
    db.resposta = { data: { total: 0, rows: [] }, error: null };
    const { result } = renderHook(
      () => useTalkXSuppressionList({ status: 'removido', page: 3, pageSize: 10 }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(db.chamadas).toHaveLength(1);
    expect(db.chamadas[0].nome).toBe('talkx_suppression_list');
    expect(db.chamadas[0].args).toEqual({
      p_status: 'removido',
      p_busca: undefined,
      p_limite: 10,
      p_offset: 20,
    });
  });

  it('manda a busca já aparada e ignora espaço em branco', async () => {
    db.resposta = { data: { total: 0, rows: [] }, error: null };
    const { result } = renderHook(
      () => useTalkXSuppressionList({ status: 'todos', busca: '  ana  ' }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(db.chamadas[0].args).toMatchObject({ p_busca: 'ana', p_offset: 0, p_limite: 25 });

    db.chamadas = [];
    const vazia = renderHook(() => useTalkXSuppressionList({ status: 'todos', busca: '   ' }), { wrapper });
    await waitFor(() => expect(vazia.result.current.isLoading).toBe(false));
    expect(db.chamadas[0].args).toMatchObject({ p_busca: undefined });
  });

  it('entrega o histórico no formato da tela', async () => {
    db.resposta = {
      data: {
        total: 2,
        rows: [
          {
            id: 'sup-1',
            contact_name: 'Ana',
            phone: '5511999999999',
            reason_label: 'Pediu para parar',
            reason_tone: 'destructive',
            campaign_name: 'Black Friday',
            status: 'removido',
          },
        ],
      },
      error: null,
    };
    const { result } = renderHook(() => useTalkXSuppressionList({ status: 'removido' }), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.total).toBe(2);
    expect(result.current.data?.rows[0]).toMatchObject({
      id: 'sup-1',
      contactName: 'Ana',
      reasonTone: 'danger',
      status: 'removido',
    });
  });

  it('não chama a RPC com enabled falso', async () => {
    const { result } = renderHook(
      () => useTalkXSuppressionList({ status: 'removido', enabled: false }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.fetchStatus).toBe('idle'));
    expect(db.chamadas).toHaveLength(0);
  });

  it('deixa a recusa do banco subir crua', async () => {
    db.resposta = { data: null, error: { code: '42501', message: 'permission denied' } };
    const { result } = renderHook(() => useTalkXSuppressionList({ status: 'todos' }), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect((result.current.error as { code?: string } | null)?.code).toBe('42501');
  });
});
