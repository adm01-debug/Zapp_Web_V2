import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

/**
 * `talkx_insights` existia no banco sem nenhum chamador. Este teste trava:
 *  1) a RPC é chamada pelo nome, com o período da tela em ISO;
 *  2) a resposta `jsonb` vira o formato da tela;
 *  3) recusa do banco (`42501`) sobe CRUA, porque é o boundary que separa
 *     "sem permissão" de "falhou" — traduzir aqui apagaria a diferença.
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

import { useTalkXServerInsights } from '../useTalkXServerInsights';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const DE = new Date('2026-09-07T00:00:00.000Z');
const ATE = new Date('2026-12-06T00:00:00.000Z');

beforeEach(() => {
  db.chamadas = [];
  db.resposta = { data: null, error: null };
});

describe('useTalkXServerInsights', () => {
  it('manda o período da tela para a RPC, em ISO', async () => {
    db.resposta = { data: { summary: { rule_count: 0 }, insights: [] }, error: null };
    const { result } = renderHook(() => useTalkXServerInsights(DE, ATE), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(db.chamadas).toHaveLength(1);
    expect(db.chamadas[0].nome).toBe('talkx_insights');
    expect(db.chamadas[0].args).toEqual({
      p_from: '2026-09-07T00:00:00.000Z',
      p_to: '2026-12-06T00:00:00.000Z',
    });
  });

  it('entrega as regras medidas no formato da tela', async () => {
    db.resposta = {
      data: {
        summary: { rule_count: 1, estimated_lift_pct: 50.6 },
        insights: [{ id: 'best-window', type: 'timing', priority: 'high', sample: 1234, params: { hour: 14 } }],
      },
      error: null,
    };
    const { result } = renderHook(() => useTalkXServerInsights(DE, ATE), { wrapper });
    await waitFor(() => expect(result.current.data).toBeTruthy());

    expect(result.current.data?.estimatedLiftPct).toBe(50.6);
    expect(result.current.data?.insights).toHaveLength(1);
    expect(result.current.data?.insights[0]).toMatchObject({ id: 'best-window', sample: 1234 });
  });

  it('recusa do banco sobe crua, com o code 42501 preservado', async () => {
    db.resposta = { data: null, error: { code: '42501', message: 'insufficient_privilege' } };
    const { result } = renderHook(() => useTalkXServerInsights(DE, ATE), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect((result.current.error as unknown as { code?: string })?.code).toBe('42501');
    expect(result.current.data).toBeUndefined();
  });

  it('período inválido recusado pelo banco não vira lista vazia', async () => {
    db.resposta = { data: null, error: { code: '22023', message: 'invalid_talkx_insights_period' } };
    const { result } = renderHook(() => useTalkXServerInsights(ATE, DE), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.data).toBeUndefined();
  });

  it('cada período é uma consulta própria no cache', async () => {
    db.resposta = { data: { insights: [] }, error: null };
    const { result: primeiro } = renderHook(() => useTalkXServerInsights(DE, ATE), { wrapper });
    await waitFor(() => expect(primeiro.current.isLoading).toBe(false));

    const outroFim = new Date('2026-11-06T00:00:00.000Z');
    const { result: segundo } = renderHook(() => useTalkXServerInsights(DE, outroFim), { wrapper });
    await waitFor(() => expect(segundo.current.isLoading).toBe(false));

    expect(db.chamadas.map((c) => (c.args as { p_to: string }).p_to)).toEqual([
      '2026-12-06T00:00:00.000Z',
      '2026-11-06T00:00:00.000Z',
    ]);
  });
});
