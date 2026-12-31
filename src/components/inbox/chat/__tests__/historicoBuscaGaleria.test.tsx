import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc, linhasDoZapp, filtros, toastInfo } = vi.hoisted(() => ({
  rpc: vi.fn(), linhasDoZapp: { atual: [] as unknown[] }, filtros: [] as string[], toastInfo: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => {
  const consulta = () => {
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'not', 'order', 'in']) q[m] = () => q;
    q.or = (f: string) => { filtros.push(f); return q; };
    q.limit = () => Promise.resolve({ data: linhasDoZapp.atual, error: null });
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ count: 2, error: null }).then(ok);
    return q;
  };
  return {
    supabase: {
      rpc: (...a: unknown[]) => rpc(...a), from: consulta,
      storage: { from: () => ({ createSignedUrls: (ps: string[]) => Promise.resolve({ data: ps.map((path) => ({ path, signedUrl: `assinada:${path}` })), error: null }) }) },
    },
  };
});
vi.mock('sonner', () => ({ toast: { info: toastInfo, error: vi.fn(), success: vi.fn() } }));
vi.mock('@tanstack/react-query', async (original) => ({ ...(await original<object>()), useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));

import { fetchMediaPage, MEDIA_PAGE_SIZE, type ContactMediaItem } from '@/hooks/chat/useContactMedia';
import { fetchContactMediaCounts } from '@/hooks/chat/useContactMediaCounts';
import { useFilesActions } from '@/hooks/chat/useFilesActions';
import { buscarNoHistorico, type ArquivoHistoricoRow } from '@/lib/historicoArquivos';

const em = (min: number) => new Date(Date.UTC(2026, 8, 1, 12) + min * 60_000).toISOString();
const doZapp = (id: string, min: number) => ({
  id, media_url: `https://exemplo.supabase.co/storage/v1/object/public/whatsapp-media/${id}.jpg`, message_type: 'image', media_type: null, media_mimetype: 'image/jpeg',
  media_filename: null, media_size: 1, media_meta: null, caption: null, content: '', sender: 'contact', agent_id: null, ptt: null, created_at: em(min),
});
const antigo = (id: string, min: number, extra: Partial<ArquivoHistoricoRow> = {}): ArquivoHistoricoRow => ({
  id, criada_em: em(min), autor: 'cliente', atendente_nome: null, tipo: 'image', conteudo: '[Imagem]', arquivo_caminho: `ab/${id}.jpg`,
  arquivo_mimetype: 'image/jpeg', arquivo_bytes: 5, ...extra,
});

beforeEach(() => {
  rpc.mockReset();
  toastInfo.mockReset();
  linhasDoZapp.atual = [];
  filtros.length = 0;
});

describe('galeria de arquivos', () => {
  it('mistura os arquivos das duas origens por data e assina os do histórico', async () => {
    linhasDoZapp.atual = [doZapp('z2', 10), doZapp('z1', 0)];
    rpc.mockResolvedValue({ data: [antigo('h2', 5), antigo('h1', -5)], error: null });
    const { items, nextCursor } = await fetchMediaPage('c1', null);
    expect(items.map((i) => i.id)).toEqual(['z2', 'h2', 'z1', 'h1']);
    expect(items[1]).toMatchObject({ historico: true, signedUrl: 'assinada:ab/h2.jpg' });
    expect(nextCursor).toBeNull();
  });

  it('percorre todas as páginas sem pular nem repetir arquivo', async () => {
    const todosZ = Array.from({ length: 100 }, (_, i) => doZapp(`z${String(i).padStart(3, '0')}`, -i * 2));
    const todosH = Array.from({ length: 130 }, (_, i) => antigo(`h${String(i).padStart(3, '0')}`, -i));
    const antes = <T,>(l: T[], f: (x: T) => [string, string], c: { createdAt: string; id: string } | null) =>
      l.filter((x) => { const [d, id] = f(x); return !c || d < c.createdAt || (d === c.createdAt && id < c.id); })
        .sort((a, b) => (f(b).join() > f(a).join() ? 1 : -1)).slice(0, MEDIA_PAGE_SIZE + 1);
    const vistos: string[] = [];
    let cursor: { createdAt: string; id: string } | null = null;
    do {
      const c = cursor;
      linhasDoZapp.atual = antes(todosZ, (x) => [x.created_at, x.id], c);
      rpc.mockResolvedValue({ data: antes(todosH, (x) => [x.criada_em, x.id], c), error: null });
      const pagina = await fetchMediaPage('c1', c);
      vistos.push(...pagina.items.map((i) => i.id));
      cursor = pagina.nextCursor;
    } while (cursor);
    expect(vistos).toHaveLength(230);
    expect(new Set(vistos).size).toBe(230);
  });

  it('documento antigo ganha nome pela data e mostra quem enviou na época', async () => {
    rpc.mockResolvedValue({ data: [antigo('h', 0, { tipo: 'document', arquivo_caminho: 'ab/x.pdf', autor: 'atendente', atendente_nome: 'Ana - Compras' })], error: null });
    const { items } = await fetchMediaPage('c1', null);
    expect(items[0]).toMatchObject({ displayName: 'Documento de 01-09-2026.pdf', senderLabel: 'Ana - Compras', type: 'document', extension: 'pdf' });
  });

  it('soma as duas origens nos contadores', async () => {
    rpc.mockResolvedValue({ data: [{ tipo: 'image', total: 3 }, { tipo: 'audio', total: 4 }], error: null });
    expect(await fetchContactMediaCounts('c1')).toEqual({ all: 9, image: 5, video: 2, audio: 6, document: 2, sticker: 2 });
  });

  it('falha do histórico não passa por lista completa; banco sem a migration, sim', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '57014', message: 'timeout' } });
    await expect(fetchMediaPage('c1', null)).rejects.toThrow('timeout');
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'x' } });
    await expect(fetchMediaPage('c1', null)).resolves.toEqual({ items: [], nextCursor: null });
  });

  it('arquivo do histórico não pode ser apagado', async () => {
    const { result } = renderHook(() => useFilesActions({ contactId: 'c1' } as never));
    let apagou = true;
    await act(async () => { apagou = await result.current.deleteMessage({ id: 'h', historico: true } as ContactMediaItem); });
    expect(apagou).toBe(false);
    expect(toastInfo).toHaveBeenCalled();
  });
});

describe('busca geral', () => {
  it('leva termo, tipo, período e etiquetas ao banco', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    const desde = new Date(em(0));
    await buscarNoHistorico({ termo: 'caneca', tipo: 'image', soLinks: false, desde, tags: ['VIP'], limite: 20 });
    expect(rpc).toHaveBeenCalledWith('historico_buscar', { p_termo: 'caneca', p_tipo: 'image', p_so_links: false, p_desde: desde.toISOString(), p_tags: ['VIP'], p_limite: 20 });
    await buscarNoHistorico({ termo: 'a', tipo: 'audio', soLinks: false, desde: null, tags: [], limite: 20 });
    expect(rpc).toHaveBeenLastCalledWith('historico_buscar', expect.objectContaining({ p_termo: null, p_tags: null, p_desde: null }));
  });
});
