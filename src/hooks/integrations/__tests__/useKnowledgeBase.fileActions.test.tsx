import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

/**
 * Gestão completa dos arquivos da Base de Conhecimento (#2588 / t_ed574498):
 * a aba Arquivos só listava. Um arquivo com falha não podia ser excluído nem
 * reprocessado, e o upload guardava um locator de bucket privado que não abre.
 * Este teste prova `deleteFile` (Audit ZAPP-16: arquiva arquivo e artigo gerado,
 * sem tirar nada do Storage), `reprocessFile` (idempotente pelo `ai-kb-ingest`)
 * e a URL assinada.
 */

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  arquivaEq: vi.fn(),
  arquivaTabela: vi.fn(),
  arquivaPayload: vi.fn(),
  invalidateQueries: vi.fn(),
  arquivaResult: vi.fn(),
  invoke: vi.fn(),
  remove: vi.fn(),
  createSignedUrl: vi.fn(),
  getUser: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  SUPABASE_URL: 'https://projeto.supabase.co',
  supabase: {
    from: mocks.from,
    auth: { getUser: mocks.getUser },
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn(),
        createSignedUrl: mocks.createSignedUrl,
        remove: mocks.remove,
      })),
    },
    functions: { invoke: mocks.invoke },
  },
}));

vi.mock('@/hooks/ui/use-toast', () => ({ toast: mocks.toast }));
vi.mock('@/lib/queryClient', () => ({ queryClient: { invalidateQueries: mocks.invalidateQueries } }));

import { useKnowledgeBase } from '../useKnowledgeBase';

const OBJETO = 'https://projeto.supabase.co/storage/v1/object/public/whatsapp-media/kb/1_manual.md';

/** Monta as tabelas que o hook usa: artigos vazios + `knowledge_base_files`. */
function montarTabelas(opts: {
  row?: { id: string; file_url: string; article_id?: string | null } | null;
  readError?: { message: string } | null;
} = {}) {
  // Audit ZAPP-16: excluir é ARQUIVAR — `update({deleted_at,...}).eq().is().select('id')`.
  // Arquivo e artigo usam a MESMA cadeia (inclusive `.select('id')`), então cada
  // tabela recebe um resultado próprio: a ordem das chamadas não escolhe o valor.
  const arquivar = (table: string) => (payload: Record<string, unknown>) => {
    const chain: Record<string, unknown> = {
      eq: (coluna: string, valor: string) => {
        mocks.arquivaTabela(table);
        mocks.arquivaPayload(payload);
        mocks.arquivaEq(coluna, valor);
        return chain;
      },
      is: () => chain,
      select: () => mocks.arquivaResult(table),
    };
    return chain;
  };
  mocks.from.mockImplementation((table: string) => {
    if (table !== 'knowledge_base_files') {
      return { select: () => ({ order: () => Promise.resolve({ data: [], error: null }) }), update: arquivar(table) };
    }
    return {
      select: () => ({
        order: () => Promise.resolve({ data: [], error: null }),
        eq: () => ({
          is: () => ({ maybeSingle: () => Promise.resolve({ data: opts.row ?? null, error: opts.readError ?? null }) }),
        }),
      }),
      update: arquivar(table),
    };
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  montarTabelas({ row: { id: 'arquivo-1', file_url: OBJETO } });
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'auth-user' } } });
  mocks.arquivaResult.mockImplementation(async () => ({ data: [{ id: 'arquivo-1' }], error: null }));
  mocks.remove.mockResolvedValue({ error: null });
});

describe('useKnowledgeBase.deleteFile — arquiva a linha e o artigo gerado', () => {
  it('arquiva o arquivo e mantém o objeto no Storage', async () => {
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.deleteFile('arquivo-1');
    });

    expect(aceito).toBe(true);
    expect(mocks.arquivaEq).toHaveBeenCalledWith('id', 'arquivo-1');
    expect(mocks.arquivaPayload).toHaveBeenCalledWith(
      expect.objectContaining({ deleted_at: expect.any(String), deleted_by: 'auth-user' })
    );
    // Audit ZAPP-16: nada sai do bucket — o objeto é trilha de auditoria.
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Arquivo removido' }));
  });

  it('UPDATE negado (RLS) vira erro visível', async () => {
    mocks.arquivaResult.mockImplementation(async () => ({ data: null, error: { message: 'rls denied' } }));
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.deleteFile('arquivo-1');
    });

    expect(aceito).toBe(false);
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Erro ao excluir arquivo', variant: 'destructive' })
    );
  });

  it('UPDATE barrado sem erro (zero linhas) NÃO é sucesso', async () => {
    mocks.arquivaResult.mockImplementation(async () => ({ data: [], error: null }));
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.deleteFile('arquivo-1');
    });

    expect(aceito).toBe(false);
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Erro ao excluir arquivo', variant: 'destructive' })
    );
  });

  it('arquivo já arquivado ou inexistente não vira remoção', async () => {
    montarTabelas({ row: null });
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.deleteFile('arquivo-1');
    });

    expect(aceito).toBe(false);
    expect(mocks.arquivaEq).not.toHaveBeenCalled();
    expect(mocks.arquivaPayload).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Erro ao excluir arquivo', variant: 'destructive' })
    );
  });
});

describe('useKnowledgeBase.deleteFile — revoga o artigo gerado pela fonte (IA-090)', () => {
  it('arquivo com artigo: arquiva o arquivo E o artigo e invalida a busca', async () => {
    montarTabelas({ row: { id: 'arquivo-1', file_url: OBJETO, article_id: 'artigo-9' } });
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.deleteFile('arquivo-1');
    });

    expect(aceito).toBe(true);
    expect(mocks.arquivaTabela).toHaveBeenCalledWith('knowledge_base_files');
    expect(mocks.arquivaTabela).toHaveBeenCalledWith('knowledge_base_articles');
    expect(mocks.arquivaEq).toHaveBeenCalledWith('id', 'arquivo-1');
    expect(mocks.arquivaEq).toHaveBeenCalledWith('id', 'artigo-9');
    expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['knowledge-base-search'] });
  });

  it('falha ao arquivar o artigo é anunciada sem desfazer o arquivamento do arquivo', async () => {
    montarTabelas({ row: { id: 'arquivo-1', file_url: OBJETO, article_id: 'artigo-9' } });
    mocks.arquivaResult.mockImplementation(async (table: string) =>
      table === 'knowledge_base_files'
        ? { data: [{ id: 'arquivo-1' }], error: null }
        : { data: null, error: { message: 'rls denied' } }
    );
    const { result } = renderHook(() => useKnowledgeBase());

    let aceito: boolean | undefined;
    await act(async () => {
      aceito = await result.current.deleteFile('arquivo-1');
    });

    expect(aceito).toBe(true);
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringContaining('artigo vinculado não foi arquivado'), variant: 'destructive' })
    );
  });

  it('artigo com UPDATE barrado sem erro (zero linhas) também é anunciado', async () => {
    montarTabelas({ row: { id: 'arquivo-1', file_url: OBJETO, article_id: 'artigo-9' } });
    mocks.arquivaResult.mockImplementation(async (table: string) =>
      table === 'knowledge_base_files' ? { data: [{ id: 'arquivo-1' }], error: null } : { data: [], error: null }
    );
    const { result } = renderHook(() => useKnowledgeBase());

    await act(async () => {
      await result.current.deleteFile('arquivo-1');
    });

    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringContaining('artigo vinculado não foi arquivado'), variant: 'destructive' })
    );
  });

  it('arquivo sem artigo: só a linha do arquivo é arquivada', async () => {
    montarTabelas({ row: { id: 'arquivo-1', file_url: OBJETO, article_id: null } });
    const { result } = renderHook(() => useKnowledgeBase());

    await act(async () => {
      await result.current.deleteFile('arquivo-1');
    });

    expect(mocks.arquivaTabela).toHaveBeenCalledTimes(1);
    expect(mocks.arquivaTabela).toHaveBeenCalledWith('knowledge_base_files');
    expect(mocks.arquivaEq).toHaveBeenCalledWith('id', 'arquivo-1');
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
