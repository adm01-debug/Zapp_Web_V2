/**
 * X141: a aba "Mensagens" da campanha em andamento pagina por cursor no servidor
 * (`updated_at|id`), em vez de parar nas 100 linhas mais recentes.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fetchMessagesPage, flattenMessagePages, useTalkXCampaignMessagesPage,
} from '../useTalkXCampaignMessagesPage';

type Call = { method: string; args: unknown[] };

const h = vi.hoisted(() => ({
  queries: [] as Array<Array<{ method: string; args: unknown[] }>>,
  responses: [] as Array<{ data: unknown; error: { message: string } | null }>,
}));

vi.mock('@/lib/supabaseHelpers', () => ({
  fromTable: (table: string) => {
    const calls: Call[] = [{ method: 'from', args: [table] }];
    h.queries.push(calls);
    const builder: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'order', 'limit', 'or']) {
      builder[method] = (...args: unknown[]) => { calls.push({ method, args }); return builder; };
    }
    builder.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => {
      const response = h.responses.shift() ?? { data: [], error: null };
      return Promise.resolve(response).then(resolve, reject);
    };
    return builder;
  },
}));

const row = (id: string, updatedAt: string) => ({
  id,
  status: 'sent',
  personalized_message: `msg ${id}`,
  sent_at: updatedAt,
  delivered_at: null,
  error_message: null,
  updated_at: updatedAt,
  contacts: { name: `Contato ${id}`, phone: '5511999999999' },
});

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

describe('fetchMessagesPage (X141)', () => {
  beforeEach(() => {
    h.queries = [];
    h.responses = [];
  });

  it('página cheia devolve o cursor updated_at|id da linha mais antiga, com microssegundos intactos', async () => {
    h.responses.push({ data: [row('b', '2026-12-01T10:00:02.123456+00:00'), row('a', '2026-12-01T10:00:01.654321+00:00')], error: null });
    const page = await fetchMessagesPage('c1', null, 2);
    expect(page.items.map((r) => r.id)).toEqual(['b', 'a']);
    expect(page.nextCursor).toBe('2026-12-01T10:00:01.654321+00:00|a');

    const calls = h.queries[0];
    expect(calls).toContainEqual({ method: 'from', args: ['talkx_recipients'] });
    expect(calls).toContainEqual({ method: 'eq', args: ['campaign_id', 'c1'] });
    expect(calls).toContainEqual({ method: 'order', args: ['updated_at', { ascending: false }] });
    expect(calls).toContainEqual({ method: 'order', args: ['id', { ascending: false }] });
    expect(calls).toContainEqual({ method: 'limit', args: [2] });
    expect(String(calls.find((c) => c.method === 'select')?.args[0])).toContain('updated_at');
    expect(calls.some((c) => c.method === 'or')).toBe(false);
  });

  it('página incompleta encerra a lista (nextCursor nulo)', async () => {
    h.responses.push({ data: [row('a', '2026-12-01T10:00:01+00:00')], error: null });
    const page = await fetchMessagesPage('c1', null, 2);
    expect(page.nextCursor).toBeNull();
  });

  it('com cursor, filtra no servidor pelo par updated_at|id', async () => {
    h.responses.push({ data: [], error: null });
    await fetchMessagesPage('c1', '2026-12-01T10:00:01.654321+00:00|a', 2);
    const orCall = h.queries[0].find((c) => c.method === 'or');
    expect(orCall?.args[0]).toBe(
      'updated_at.lt.2026-12-01T10:00:01.654321+00:00,and(updated_at.eq.2026-12-01T10:00:01.654321+00:00,id.lt.a)',
    );
  });

  it('erro do Supabase é lançado, não vira lista vazia', async () => {
    h.responses.push({ data: null, error: { message: 'permission denied' } });
    await expect(fetchMessagesPage('c1', null, 2)).rejects.toMatchObject({ message: 'permission denied' });
  });

  it('achata as páginas sem repetir id', () => {
    const merged = flattenMessagePages([
      { items: [row('b', 't2'), row('a', 't1')], nextCursor: 't1|a' },
      { items: [row('a', 't0'), row('z', 't0')], nextCursor: null },
    ]);
    expect(merged.map((r) => r.id)).toEqual(['b', 'a', 'z']);
  });
});

describe('useTalkXCampaignMessagesPage (X141)', () => {
  beforeEach(() => {
    h.queries = [];
    h.responses = [];
  });

  it('"Carregar mais" acumula a segunda página e encerra quando ela vem incompleta', async () => {
    h.responses.push({ data: [row('b', 't2'), row('a', 't1')], error: null });
    const { result } = renderHook(() => useTalkXCampaignMessagesPage('c1', 2), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.items.map((r) => r.id)).toEqual(['b', 'a']);
    expect(result.current.hasMore).toBe(true);

    h.responses.push({ data: [row('z', 't0')], error: null });
    act(() => { result.current.loadMore(); });

    await waitFor(() => expect(result.current.items.map((r) => r.id)).toEqual(['b', 'a', 'z']));
    expect(result.current.hasMore).toBe(false);
    expect(h.queries[1].find((c) => c.method === 'or')?.args[0]).toBe('updated_at.lt.t1,and(updated_at.eq.t1,id.lt.a)');
  });

  it('erro da consulta vira isError com a mensagem do servidor', async () => {
    h.responses.push({ data: null, error: { message: 'boom' } });
    const { result } = renderHook(() => useTalkXCampaignMessagesPage('c1', 2), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe('boom');
    expect(result.current.items).toEqual([]);
  });

  it('sem campanha não consulta', () => {
    renderHook(() => useTalkXCampaignMessagesPage(null, 2), { wrapper });
    expect(h.queries).toHaveLength(0);
  });
});
