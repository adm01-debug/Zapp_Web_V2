/**
 * X144: a lista de destinatários da campanha vem da RPC paginada
 * `talkx_campaign_recipients_page` (cursor do servidor), não de um teto fixo de
 * linhas lidas de `talkx_recipients`.
 *
 * O contrato que a tela consome é o deste teste:
 * 1. "Carregar mais" acumula as páginas (nada é perdido, nada reinicia);
 * 2. trocar filtro zera a paginação (não mistura públicos);
 * 3. erro da RPC vira `isError` com a mensagem do servidor, nunca lista vazia silenciosa;
 * 4. os filtros vão ao SERVIDOR (`p_status`/`p_segment_id`), não são aplicados no cliente.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTalkXRecipientsPage } from '../useTalkXRecipientsPage';

const h = vi.hoisted(() => ({
  calls: [] as Array<Record<string, unknown>>,
  pages: {} as Record<string, unknown>,
  error: null as { message: string } | null,
}));

vi.mock('@/lib/supabaseHelpers', () => ({
  supabase: {
    rpc: (_name: string, args: Record<string, unknown>) => {
      h.calls.push(args);
      if (h.error) return Promise.resolve({ data: null, error: h.error });
      const key = `${args.p_status ?? 'all'}|${args.p_cursor ?? 'first'}`;
      return Promise.resolve({ data: h.pages[key] ?? null, error: null });
    },
  },
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

const page = (ids: string[], next: string | null) => ({
  rows: ids.map((id) => ({ id })),
  next_cursor: next,
  total: 120,
  kpis: { total: 120, sent: 10, delivered: 8, failed: 2, pending: 110, outcome_unknown: 0 },
});

describe('useTalkXRecipientsPage (X144)', () => {
  beforeEach(() => {
    h.calls = [];
    h.error = null;
    h.pages = {
      'all|first': page(['a1', 'a2'], 'cur2'),
      'all|cur2': page(['a3'], null),
      'failed|first': page(['f1'], null),
    };
  });

  it('"Carregar mais" acumula as páginas pelo cursor do servidor', async () => {
    const { result } = renderHook(
      () => useTalkXRecipientsPage({ campaignId: 'c1' }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    expect(result.current.hasMore).toBe(true);
    expect(result.current.total).toBe(120);

    act(() => result.current.loadMore());

    await waitFor(() => expect(result.current.rows).toHaveLength(3));
    expect(result.current.rows.map((r) => r.id)).toEqual(['a1', 'a2', 'a3']);
    expect(result.current.hasMore).toBe(false);
    // a segunda chamada leva o cursor da primeira página, não reinicia do zero
    expect(h.calls.some((c) => c.p_cursor === 'cur2')).toBe(true);
  });

  it('trocar o filtro zera a paginação em vez de misturar públicos', async () => {
    const { result, rerender } = renderHook(
      ({ status }: { status: string | null }) => useTalkXRecipientsPage({ campaignId: 'c1', status }),
      { wrapper, initialProps: { status: null as string | null } },
    );

    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.rows).toHaveLength(3));

    rerender({ status: 'failed' });

    await waitFor(() => expect(result.current.rows.map((r) => r.id)).toEqual(['f1']));
    // o filtro vai ao servidor como parâmetro da RPC
    expect(h.calls.some((c) => c.p_status === 'failed')).toBe(true);
  });

  it('erro da RPC vira isError com a mensagem do servidor (nunca lista vazia silenciosa)', async () => {
    h.error = { message: 'permission denied for function talkx_campaign_recipients_page' };

    const { result } = renderHook(
      () => useTalkXRecipientsPage({ campaignId: 'c1' }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toContain('permission denied');
  });

  it('sem campanha aberta a RPC não é chamada', async () => {
    const { result } = renderHook(
      () => useTalkXRecipientsPage({ campaignId: null }),
      { wrapper },
    );

    expect(result.current.rows).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(h.calls).toHaveLength(0);
  });
});