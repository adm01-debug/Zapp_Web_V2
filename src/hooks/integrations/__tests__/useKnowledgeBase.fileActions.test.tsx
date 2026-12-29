import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

/**
 * Gestão completa dos arquivos da Base de Conhecimento (#2588 / t_ed574498):
 * a aba Arquivos só listava. Um arquivo com falha não podia ser excluído nem
 * reprocessado, e o upload guardava um locator de bucket privado que não abre.
 * Este teste prova `deleteFile` (linha + objeto no Storage, só o permitido),
 * `reprocessFile` (idempotente pelo `ai-kb-ingest`) e a URL assinada.
 */

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  updateEq: vi.fn(),
  updateIs: vi.fn(),
  updateResult: vi.fn(),
  invalidateQueries: vi.fn(),

  invoke: vi.fn(),
  remove: vi.fn(),
  createSignedUrl: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  SUPABASE_URL: 'https://projeto.supabase.co',
  supabase: {
    from: mocks.from,
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn(),
        createSignedUrl: mocks.createSignedUrl,
        remove: mocks.remove,
      })),
    },
    functions: { invoke: mocks.invoke },
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'user-1' } } }) },
  },
}));

vi.mock('@/hooks/ui/use-toast', () => ({ toast: mocks.toast }));
vi.mock('@/lib/queryClient', () => ({ queryClient: { invalidateQueries: mocks.invalidateQueries } }));

import { useKnowledgeBase } from '../useKnowledgeBase';

const OBJETO = 'https://projeto.supabase.co/storage/v1/object/public/whatsapp-media/kb/1_manual.md';

/**
 * Monta as tabelas que o hook usa: artigos vazios + `knowledge_base_files`.
 * Desde o lote de arquivamento (#4631) excluir é ARQUIVAR: o hook lê a linha
 * (select ... maybeSingle) e grava `deleted_at`/`deleted_by` por `update`,
 * conferindo as linhas atingidas com `.select('id')`.
 */
function montarTabelas(opts: {
  row?: { id: string; file_url: string; article_id?: string | null } | null;
  readError?: { message: string } | null;
} = {}) {
  const update = () => {
    const filtro = {
      eq: (coluna: string, valor: string) => {
        mocks.updateEq(coluna, valor);
        return filtro;
      },
      is: (coluna: string, valor: unknown) => {
        mocks.updateIs(coluna, valor);
        return filtro;
      },
      select: () => mocks.updateResult(),
    };
    return filtro;
  };
  mocks.from.mockImplementation((table: string) => {
    if (table !== 'knowledge_base_files') {
      return {
        select: () => ({ order: () => Promise.resolve({ data: [], error: null }) }),
        update,
      };
    }
    return {
      select: () => ({
        order: () => Promise.resolve({ data: [], error: null }),
        eq: () => ({
          is: () => ({ maybeSingle: () => Promise.resolve({ data: opts.row ?? null, error: opts.readError ?? null }) }),
        }),
      }),
      update,
    };
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  montarTabelas({ row: { id: 'arquivo-1', file_url: OBJETO } });
  mocks.updateResult.mockResolvedValue({ data: [{ id: 'arquivo-1' }], error: null });
});

describe('useKnowledgeBase.deleteFile — arquiva a linha, o objeto do Storage fica', () => {
  it('arquiva a linha e anuncia a remoção sem tocar no Storage', async () => {
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.deleteFile('arquivo-1');
    });

    expect(aceito).toBe(true);
    expect(mocks.updateEq).toHaveBeenCalledWith('id', 'arquivo-1');
    expect(mocks.updateIs).toHaveBeenCalledWith('deleted_at', null);
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Arquivo removido' }));
  });

  it('UPDATE negado (RLS) vira erro visível e não anuncia remoção', async () => {
    mocks.updateResult.mockResolvedValue({ data: null, error: { message: 'rls denied' } });
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.deleteFile('arquivo-1');
    });

    expect(aceito).toBe(false);
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Erro ao excluir arquivo', variant: 'destructive' })
    );
  });

  it('UPDATE barrado pela RLS sem erro (zero linhas) NÃO é sucesso', async () => {
    mocks.updateResult.mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.deleteFile('arquivo-1');
    });

    expect(aceito).toBe(false);
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Erro ao excluir arquivo', variant: 'destructive' })
    );
  });

  it('arquivo que já estava arquivado não é encontrado', async () => {
    montarTabelas({ row: null });
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.deleteFile('arquivo-1');
    });

    expect(aceito).toBe(false);
    expect(mocks.updateEq).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Erro ao excluir arquivo', variant: 'destructive' })
    );
  });
});

describe('useKnowledgeBase.deleteFile — revoga o artigo gerado pela fonte (IA-090)', () => {
  it('arquivo com artigo: arquiva o ARTIGO junto e invalida a busca', async () => {
    montarTabelas({ row: { id: 'arquivo-1', file_url: OBJETO, article_id: 'artigo-9' } });
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.deleteFile('arquivo-1');
    });

    expect(aceito).toBe(true);
    expect(mocks.updateEq).toHaveBeenCalledWith('id', 'artigo-9');
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['knowledge-base-search'] });
  });

  it('artigo recusado (RLS, zero linhas): o arquivo fica arquivado e o alerta é emitido', async () => {
    montarTabelas({ row: { id: 'arquivo-1', file_url: OBJETO, article_id: 'artigo-9' } });
    mocks.updateResult
      .mockResolvedValueOnce({ data: [{ id: 'arquivo-1' }], error: null })
      .mockResolvedValueOnce({ data: [], error: null });
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.deleteFile('arquivo-1');
    });

    expect(aceito).toBe(true);
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Arquivo excluído, mas o artigo vinculado não foi arquivado',
        variant: 'destructive',
      })
    );
  });

  it('arquivo sem artigo: só a linha do arquivo é arquivada', async () => {
    montarTabelas({ row: { id: 'arquivo-1', file_url: OBJETO, article_id: null } });
    const { result } = renderHook(() => useKnowledgeBase());

    await act(async () => {
      await result.current.deleteFile('arquivo-1');
    });

    expect(mocks.updateEq).toHaveBeenCalledTimes(1);
    expect(mocks.updateEq).toHaveBeenCalledWith('id', 'arquivo-1');
    expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['knowledge-base-search'] });
  });
});

describe('useKnowledgeBase.reprocessFile — reinvoca o pipeline sem duplicar', () => {
  it('reinvoca o ai-kb-ingest com o id do arquivo e anuncia o processamento', async () => {
    mocks.invoke.mockResolvedValue({ data: { status: 'completed', articleId: 'artigo-1' }, error: null });
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.reprocessFile('arquivo-1');
    });

    expect(aceito).toBe(true);
    expect(mocks.invoke).toHaveBeenCalledWith('ai-kb-ingest', { body: { fileId: 'arquivo-1' } });
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Documento processado' }));
  });

  it('documento já concluído é idempotente: não é anunciado como novo processamento', async () => {
    mocks.invoke.mockResolvedValue({ data: { status: 'completed', idempotent: true }, error: null });
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.reprocessFile('arquivo-1');
    });

    expect(aceito).toBe(true);
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Documento já processado' }));
    expect(mocks.toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Documento processado' }));
  });

  it('arquivo em processamento (409) devolve o motivo, não um sucesso', async () => {
    const erro = Object.assign(new Error('Edge Function returned a non-2xx status code'), { context: { status: 409 } });
    mocks.invoke.mockResolvedValue({ data: null, error: erro });
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.reprocessFile('arquivo-1');
    });

    expect(aceito).toBe(false);
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Documento em processamento' }));
  });

  it('falha do pipeline vira erro visível, não silêncio', async () => {
    mocks.invoke.mockResolvedValue({ data: null, error: new Error('boom') });
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.reprocessFile('arquivo-1');
    });

    expect(aceito).toBe(false);
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Falha ao reprocessar', variant: 'destructive' })
    );
  });

  it('formato sem extração não entra no contexto da IA', async () => {
    mocks.invoke.mockResolvedValue({ data: { status: 'unsupported', articleId: null }, error: null });
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.reprocessFile('arquivo-1');
    });

    expect(aceito).toBe(false);
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Sem texto extraível' }));
    expect(mocks.toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Documento processado' }));
  });
});
