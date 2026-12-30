import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * IA-093 — registro de compromissos: estado (proposta/confirmada/alterada/cancelada),
 * condicao e responsavel. Antes so existia aberta/concluida e o unico "dono" era
 * quem digitou a nota.
 */
const h = vi.hoisted(() => {
  const state = {
    notes: [] as Array<Record<string, unknown>>,
    insertPayload: null as Record<string, unknown> | null,
    updatePayload: null as Record<string, unknown> | null,
    updateRow: null as Record<string, unknown> | null,
  };

  function builder(table: string) {
    let op: 'select' | 'insert' | 'update' = 'select';
    let from: number | null = null;
    let to: number | null = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const q: any = {
      select: () => q,
      eq: () => q,
      in: () => q,
      is: () => q,
      order: () => q,
      single: () => q,
      insert: (payload: Record<string, unknown>) => { op = 'insert'; state.insertPayload = payload; return q; },
      update: (payload: Record<string, unknown>) => { op = 'update'; state.updatePayload = payload; return q; },
      range: (f: number, t: number) => { from = f; to = t; return q; },
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => {
        if (table === 'profiles') return Promise.resolve(resolve({ data: [], error: null })).then(undefined, reject);
        if (op === 'insert') return Promise.resolve(resolve({ data: { id: 'novo' }, error: null })).then(undefined, reject);
        if (op === 'update') return Promise.resolve(resolve({ data: state.updateRow, error: null })).then(undefined, reject);
        const data = from === null ? state.notes : state.notes.slice(from, (to ?? 0) + 1);
        return Promise.resolve(resolve({ data, error: null })).then(undefined, reject);
      },
    };
    return q;
  }

  return { builder, state };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => h.builder(table) },
}));
vi.mock('@/hooks/ui/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, profile: { id: 'user-1' } }),
}));

import { useContactNotes, promiseStatusOf, type ContactNote } from '../useContactNotes';

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

const promessa = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'p1',
  contact_id: 'c1',
  author_id: 'user-1',
  content: 'Enviar catalogo',
  category: 'promise',
  is_done: false,
  due_date: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  promise_status: 'proposta',
  promise_condition: null,
  promise_owner_id: null,
  ...over,
});

beforeEach(() => {
  h.state.notes = [promessa()];
  h.state.insertPayload = null;
  h.state.updatePayload = null;
  h.state.updateRow = { ...promessa(), promise_status: 'confirmada' };
});

describe('promiseStatusOf', () => {
  it('sem a coluna (linha antiga) vale proposta; is_done vence e vira cumprida', () => {
    expect(promiseStatusOf({ is_done: false })).toBe('proposta');
    expect(promiseStatusOf({ is_done: false, promise_status: 'cancelada' })).toBe('cancelada');
    expect(promiseStatusOf({ is_done: true, promise_status: 'proposta' })).toBe('cumprida');
    expect(promiseStatusOf({ is_done: false, promise_status: 'lixo' })).toBe('proposta');
  });
});

describe('useContactNotes — compromissos (IA-093)', () => {
  it('concluir promessa grava is_done e o estado cumprida; desmarcar volta para confirmada', async () => {
    const { result } = renderHook(() => useContactNotes('c1'), { wrapper });
    await waitFor(() => expect(result.current.allNotes.length).toBe(1));

    await act(async () => { await result.current.toggleNoteDone(result.current.allNotes[0]); });
    expect(h.state.updatePayload).toEqual({ is_done: true, promise_status: 'cumprida' });

    h.state.updatePayload = null;
    await act(async () => { await result.current.toggleNoteDone({ ...(result.current.allNotes[0] as ContactNote), is_done: true }); });
    expect(h.state.updatePayload).toEqual({ is_done: false, promise_status: 'confirmada' });
  });

  it('nota comum continua alternando so is_done', async () => {
    h.state.notes = [promessa({ category: 'note', promise_status: undefined })];
    const { result } = renderHook(() => useContactNotes('c1'), { wrapper });
    await waitFor(() => expect(result.current.allNotes.length).toBe(1));

    await act(async () => { await result.current.toggleNoteDone(result.current.allNotes[0]); });
    expect(h.state.updatePayload).toEqual({ is_done: true });
  });

  it('cancelar limpa is_done (o banco recusa cancelada cumprida)', async () => {
    const { result } = renderHook(() => useContactNotes('c1'), { wrapper });
    await waitFor(() => expect(result.current.allNotes.length).toBe(1));

    await act(async () => { await result.current.setPromiseStatus('p1', 'cancelada'); });
    expect(h.state.updatePayload).toEqual({ promise_status: 'cancelada', is_done: false });

    h.state.updatePayload = null;
    await act(async () => { await result.current.setPromiseStatus('p1', 'confirmada'); });
    expect(h.state.updatePayload).toEqual({ promise_status: 'confirmada' });
  });

  it('condicao em branco vira null; responsavel e gravado', async () => {
    const { result } = renderHook(() => useContactNotes('c1'), { wrapper });
    await waitFor(() => expect(result.current.allNotes.length).toBe(1));

    await act(async () => { await result.current.setPromiseDetails('p1', { promise_condition: '   ', promise_owner_id: 'user-2' }); });
    expect(h.state.updatePayload).toEqual({ promise_condition: null, promise_owner_id: 'user-2' });

    h.state.updatePayload = null;
    await act(async () => { await result.current.setPromiseDetails('p1', { promise_condition: ' se fechar 50 pecas ' }); });
    expect(h.state.updatePayload).toEqual({ promise_condition: 'se fechar 50 pecas' });
  });

  it('criar promessa ja com estado/condicao/responsavel', async () => {
    const { result } = renderHook(() => useContactNotes('c1'), { wrapper });
    await waitFor(() => expect(result.current.allNotes.length).toBe(1));

    await act(async () => {
      await result.current.addNote('Entrega condicionada', 'promise', null, false, {
        promise_status: 'confirmada',
        promise_condition: 'se a arte for aprovada',
        promise_owner_id: 'user-2',
      });
    });
    expect(h.state.insertPayload).toMatchObject({
      content: 'Entrega condicionada',
      category: 'promise',
      promise_status: 'confirmada',
      promise_condition: 'se a arte for aprovada',
      promise_owner_id: 'user-2',
    });
  });

  it('criar nota comum nao envia campo de compromisso', async () => {
    const { result } = renderHook(() => useContactNotes('c1'), { wrapper });
    await waitFor(() => expect(result.current.allNotes.length).toBe(1));

    await act(async () => { await result.current.addNote('nota qualquer', 'note'); });
    expect(h.state.insertPayload).not.toHaveProperty('promise_status');
    expect(h.state.insertPayload).not.toHaveProperty('promise_condition');
  });
});
