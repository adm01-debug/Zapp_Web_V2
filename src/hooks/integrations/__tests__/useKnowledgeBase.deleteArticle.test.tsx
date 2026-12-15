import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

/**
 * R2-API-053 (#226) — `deleteArticle` descartava o resultado da escrita e anunciava
 * "Artigo removido" mesmo quando o PostgREST devolvia `error`. Audit ZAPP-16: a
 * operação virou arquivamento (`update({deleted_at, deleted_by})` + `.select('id')`),
 * então a prova exige `update` e as linhas atingidas — nada de `delete()`.
 */

const mocks = vi.hoisted(() => ({
  tableFrom: vi.fn(),
  deleteEq: vi.fn(),
  update: vi.fn(),
  updateResult: { data: [{ id: 'artigo-1' }] as Array<{ id: string }> | null, error: null as unknown },
  getUser: vi.fn(),
  toast: vi.fn(),
  invalidateQueries: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: mocks.tableFrom,
    auth: { getUser: mocks.getUser },
    storage: { from: vi.fn(() => ({ upload: vi.fn(), getPublicUrl: vi.fn(), remove: vi.fn() })) },
  },
}));

vi.mock('@/hooks/ui/use-toast', () => ({ toast: mocks.toast }));
vi.mock('@/lib/queryClient', () => ({ queryClient: { invalidateQueries: mocks.invalidateQueries } }));

import { useKnowledgeBase } from '../useKnowledgeBase';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'auth-user' } } });
  mocks.updateResult = { data: [{ id: 'artigo-1' }], error: null };
  // Arquivamento: `update(...).eq(...).is('deleted_at', null).select('id')`.
  const chain: Record<string, unknown> = {
    eq: () => chain,
    is: () => chain,
    select: () => Promise.resolve(mocks.updateResult),
  };
  mocks.tableFrom.mockImplementation(() => ({
    select: () => ({ order: () => Promise.resolve({ data: [], error: null }) }),
    update: (payload: Record<string, unknown>) => {
      mocks.update(payload);
      return chain;
    },
  }));
  mocks.deleteEq.mockResolvedValue({ error: null });
});

describe('useKnowledgeBase.deleteArticle — confirma só depois da persistência', () => {
  it('falha do arquivamento mostra erro e NÃO anuncia "Artigo removido"', async () => {
    mocks.updateResult = { data: null, error: { message: 'rls denied' } };
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.deleteArticle('artigo-1');
    });

    // O que é enviado é arquivamento (com autor), nunca remoção da linha.
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ deleted_at: expect.any(String), deleted_by: 'auth-user' }),
    );
    expect(aceito).toBe(false);
    expect(mocks.invalidateQueries).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledTimes(1);
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
  });

  it('arquivamento aceito anuncia "Artigo removido" e devolve true', async () => {
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.deleteArticle('artigo-1');
    });

    expect(aceito).toBe(true);
    expect(mocks.update).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Artigo removido' }))
    );
    expect(mocks.toast).not.toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
    // IA-090: o artigo excluído não pode continuar no cache da busca da base.
    expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['knowledge-base-search'] });
  });
});
