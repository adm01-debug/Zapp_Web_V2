import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Supabase falso: leitura devolve `estado.rows`; escritas ficam registradas em `estado.escritas`
// na ordem em que chegam (a ordem importa em setDefault por causa do índice único parcial).
const estado = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  listError: null as { code?: string; message: string } | null,
  // resultado de cada update, em ordem de chamada
  updateResults: [] as Array<{ data?: Array<{ id: string }> | null; error: { code?: string; message: string } | null }>,
  deleteError: null as { code?: string; message: string } | null,
  escritas: [] as Array<{ tipo: string; payload?: Record<string, unknown>; filtros: Array<[string, string, unknown]> }>,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        order: () => ({
          order: async () => ({ data: estado.listError ? null : estado.rows, error: estado.listError }),
        }),
      }),
      insert: async (payload: Record<string, unknown>) => {
        estado.escritas.push({ tipo: 'insert', payload, filtros: [] });
        return { error: null };
      },
      update: (payload: Record<string, unknown>) => {
        const escrita = { tipo: 'update', payload, filtros: [] as Array<[string, string, unknown]> };
        estado.escritas.push(escrita);
        const result = estado.updateResults.shift() ?? { data: [], error: null };
        const chain: Record<string, unknown> = {};
        chain.eq = (col: string, val: unknown) => { escrita.filtros.push(['eq', col, val]); return chain; };
        chain.neq = (col: string, val: unknown) => { escrita.filtros.push(['neq', col, val]); return chain; };
        chain.select = async () => result;
        chain.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
        return chain;
      },
      delete: () => {
        const escrita = { tipo: 'delete', filtros: [] as Array<[string, string, unknown]> };
        estado.escritas.push(escrita);
        return {
          eq: async (col: string, val: unknown) => {
            escrita.filtros.push(['eq', col, val]);
            return { error: estado.deleteError };
          },
        };
      },
    }),
  },
}));

import { emailSignatureErrorMessage, useEmailSignatures } from '../useEmailSignatures';

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const ROWS = [
  { id: 's1', user_id: 'u1', name: 'Comercial', html: '<p>A</p>', is_default: true, created_at: '', updated_at: '' },
  { id: 's2', user_id: 'u1', name: 'Suporte', html: '<p>B</p>', is_default: false, created_at: '', updated_at: '' },
];

describe('useEmailSignatures', () => {
  beforeEach(() => {
    estado.rows = ROWS.map((row) => ({ ...row }));
    estado.listError = null;
    estado.updateResults = [];
    estado.deleteError = null;
    estado.escritas = [];
  });

  it('lista as assinaturas e expõe a padrão', async () => {
    const { result } = renderHook(() => useEmailSignatures(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.signatures.map((s) => s.id)).toEqual(['s1', 's2']);
    expect(result.current.defaultSignature?.id).toBe('s1');
  });

  it('erro de leitura vira isError (não "lista vazia")', async () => {
    estado.listError = { code: '42501', message: 'rls' };
    const { result } = renderHook(() => useEmailSignatures(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.signatures).toEqual([]);
  });

  it('create grava nome aparado e HTML, sem enviar user_id', async () => {
    const { result } = renderHook(() => useEmailSignatures(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => { await result.current.create.mutateAsync({ name: '  Nova  ', html: '<p>x</p>' }); });
    expect(estado.escritas[0]).toMatchObject({ tipo: 'insert', payload: { name: 'Nova', html: '<p>x</p>' } });
    expect(estado.escritas[0].payload).not.toHaveProperty('user_id');
  });

  it('setDefault desmarca a padrão atual ANTES de marcar a nova', async () => {
    estado.updateResults = [{ data: [{ id: 's1' }], error: null }, { error: null }];
    const { result } = renderHook(() => useEmailSignatures(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => { await result.current.setDefault.mutateAsync('s2'); });
    expect(estado.escritas.map((e) => e.payload)).toEqual([{ is_default: false }, { is_default: true }]);
    expect(estado.escritas[0].filtros).toEqual([['eq', 'is_default', true], ['neq', 'id', 's2']]);
    expect(estado.escritas[1].filtros).toEqual([['eq', 'id', 's2']]);
  });

  it('setDefault com conflito 23505 devolve a padrão anterior e propaga o erro', async () => {
    estado.updateResults = [
      { data: [{ id: 's1' }], error: null },
      { error: { code: '23505', message: 'duplicate key' } },
      { error: null },
    ];
    const { result } = renderHook(() => useEmailSignatures(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    let thrown: unknown;
    await act(async () => {
      try { await result.current.setDefault.mutateAsync('s2'); } catch (error) { thrown = error; }
    });
    expect((thrown as { code?: string }).code).toBe('23505');
    // 3ª escrita = restauração da padrão anterior (s1)
    expect(estado.escritas).toHaveLength(3);
    expect(estado.escritas[2]).toMatchObject({ payload: { is_default: true }, filtros: [['eq', 'id', 's1']] });
    expect(emailSignatureErrorMessage(thrown)).toContain('Já existe outra assinatura padrão');
  });

  it('remove exclui pelo id e propaga erro de exclusão', async () => {
    const { result } = renderHook(() => useEmailSignatures(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => { await result.current.remove.mutateAsync('s2'); });
    expect(estado.escritas[0]).toMatchObject({ tipo: 'delete', filtros: [['eq', 'id', 's2']] });

    estado.deleteError = { code: '42501', message: 'rls' };
    let thrown: unknown;
    await act(async () => {
      try { await result.current.remove.mutateAsync('s1'); } catch (error) { thrown = error; }
    });
    expect((thrown as { code?: string }).code).toBe('42501');
  });
});
