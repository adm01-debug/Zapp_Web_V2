/**
 * ZAPP-14 — a biblioteca de midia nao apaga mais nada.
 *
 * Contrato: "Excluir" arquiva. O item sai do catalogo (soft delete em
 * `archived_at`) pela RPC `archive_media_item`, que registra a acao em
 * `audit_logs`; o objeto continua no bucket e a linha continua na tabela.
 * A RPC e o unico caminho: nenhuma escrita direta na tabela (`from().delete()`)
 * e nenhuma remocao no Storage, porque as policies de DELETE de `authenticated`
 * foram revogadas na migration do achado.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

interface QueryResult {
  data?: unknown;
  error?: unknown;
}

const mocks = vi.hoisted(() => ({
  fetchItems: [] as unknown[],
  rpcImpl: (_fn: string, _args: Record<string, unknown>): QueryResult => ({ data: null, error: null }),
  rpc: vi.fn(),
  fetchIs: vi.fn(),
  rowDelete: vi.fn(),
  storageRemove: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => {
  const fetchChain = (): unknown => {
    const q = {
      is: (...args: unknown[]) => {
        mocks.fetchIs(...args);
        return q;
      },
      order: () => q,
      limit: () => q,
      range: () => q,
      then: (
        onFulfilled: (value: QueryResult) => unknown,
        onRejected?: (reason: unknown) => unknown,
      ) => Promise.resolve({ data: mocks.fetchItems, error: null }).then(onFulfilled, onRejected),
    };
    return q;
  };

  return {
    supabase: {
      from: () => ({
        select: () => fetchChain(),
        delete: () => {
          mocks.rowDelete();
          throw new Error('ZAPP-14: exclusao direta nao deve acontecer');
        },
      }),
      rpc: (fn: string, args: Record<string, unknown>) => {
        mocks.rpc(fn, args);
        return Promise.resolve(mocks.rpcImpl(fn, args));
      },
      storage: {
        from: () => ({
          remove: (paths: string[]) => {
            mocks.storageRemove(paths);
            throw new Error('ZAPP-14: remocao no Storage nao deve acontecer');
          },
        }),
      },
    },
  };
});

vi.mock('sonner', () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
    info: mocks.toastInfo,
  },
}));

vi.mock('@/lib/logger', () => ({
  getLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));

import { useMediaLibrary, type MediaItem } from '../useMediaLibrary';

const URL_A = 'https://proj.supabase.co/storage/v1/object/public/stickers/sticker-a.png';
const URL_B = 'https://proj.supabase.co/storage/v1/object/public/stickers/sticker-b.png';

function item(id: string, url: string): MediaItem {
  return {
    id,
    name: `Item ${id}`,
    category: 'memes',
    is_favorite: false,
    use_count: 0,
    created_at: '2026-10-01T00:00:00.000Z',
    uploaded_by: null,
    image_url: url,
  };
}

const ITEM_A = item('a1', URL_A);
const ITEM_B = item('b1', URL_B);

async function mount() {
  const { result } = renderHook(() => useMediaLibrary('stickers'));
  await waitFor(() => expect(result.current.loading).toBe(false));
  return result;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.fetchItems = [ITEM_A, ITEM_B];
  mocks.rpcImpl = () => ({ data: null, error: null });
});

describe('useMediaLibrary - arquivamento em vez de exclusao (ZAPP-14)', () => {
  it('lista so o que nao foi arquivado', async () => {
    await mount();
    expect(mocks.fetchIs).toHaveBeenCalledWith('archived_at', null);
  });

  it('arquiva pela RPC sem tocar no Storage nem apagar a linha', async () => {
    const result = await mount();

    await act(async () => {
      await result.current.handleDelete(ITEM_A);
    });

    expect(mocks.rpc).toHaveBeenCalledWith('archive_media_item', { p_table: 'stickers', p_id: 'a1' });
    expect(mocks.storageRemove).not.toHaveBeenCalled();
    expect(mocks.rowDelete).not.toHaveBeenCalled();
    expect(result.current.items.map((i) => i.id)).not.toContain('a1');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Item arquivado');
  });

  it('mantem o item na biblioteca quando a RPC falha', async () => {
    mocks.rpcImpl = () => ({ data: null, error: { message: 'not_authorized' } });
    const result = await mount();

    await act(async () => {
      await result.current.handleDelete(ITEM_A);
    });

    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalledTimes(1);
    expect(result.current.items.map((i) => i.id)).toContain('a1');
  });

  it('arquiva o lote inteiro e anuncia o total real', async () => {
    const result = await mount();

    act(() => {
      result.current.toggleSelect('a1');
      result.current.toggleSelect('b1');
    });

    await act(async () => {
      await result.current.handleBulkDelete();
    });

    expect(mocks.rpc).toHaveBeenCalledTimes(2);
    expect(mocks.storageRemove).not.toHaveBeenCalled();
    expect(result.current.items).toEqual([]);
    expect(result.current.selected.size).toBe(0);
    expect(mocks.toastSuccess).toHaveBeenCalledWith('2 itens arquivados');
  });

  it('relata o real no lote parcial e deixa so o que falhou selecionado', async () => {
    mocks.rpcImpl = (_fn, args) =>
      args.p_id === 'b1' ? { data: null, error: { message: 'not_authorized' } } : { data: null, error: null };
    const result = await mount();

    act(() => {
      result.current.toggleSelect('a1');
      result.current.toggleSelect('b1');
    });

    await act(async () => {
      await result.current.handleBulkDelete();
    });

    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(result.current.items.map((i) => i.id)).toEqual(['b1']);
    expect(result.current.selected.has('b1')).toBe(true);
    expect(mocks.toastInfo).toHaveBeenCalledWith(expect.stringMatching(/1 de 2.*falh/i));
  });
});
