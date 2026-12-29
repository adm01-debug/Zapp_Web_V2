import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { from, createSignedUrl, createSignedUrls } = vi.hoisted(() => ({
  from: vi.fn(), createSignedUrl: vi.fn(), createSignedUrls: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { storage: { from } } }));

import { limparUrlsAssinadas, obterUrlAssinada } from '../storageSignedUrlBatch';

const pedir = (path: string, extra: Partial<Parameters<typeof obterUrlAssinada>[0]> = {}) =>
  obterUrlAssinada({ source: `https://x/avatars/${path}`, bucket: 'avatars', path, ttlSeconds: 3600, ...extra });

describe('assinatura de URLs em lote', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    limparUrlsAssinadas();
    from.mockReturnValue({ createSignedUrl, createSignedUrls });
    let n = 0;
    createSignedUrl.mockImplementation(async (path: string) => ({ data: { signedUrl: `assinada:${path}#${++n}` }, error: null }));
    createSignedUrls.mockImplementation(async (paths: string[]) => ({
      data: paths.map((path) => ({ path, error: null, signedUrl: `assinada:${path}#${++n}` })), error: null,
    }));
  });
  afterEach(() => { vi.useRealTimers(); });

  it('50 fotos na mesma tela viram uma chamada', async () => {
    const urls = Array.from({ length: 50 }, (_, i) => pedir(`${i}.jpg`));
    await vi.runAllTimersAsync();
    expect((await Promise.all(urls))[49]).toContain('assinada:49.jpg');
    expect(createSignedUrls).toHaveBeenCalledTimes(1);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it('a mesma foto em vários pontos da tela, e de novo depois, custa um pedido', async () => {
    const [a, b] = [pedir('a.jpg'), pedir('a.jpg')];
    await vi.runAllTimersAsync();
    expect(await a).toBe(await b);
    expect(await pedir('a.jpg')).toBe(await a);
    expect(createSignedUrl).toHaveBeenCalledTimes(1);
  });

  it('assina de novo perto do vencimento, na renovação pedida e quando a foto foi trocada', async () => {
    const primeira = pedir('a.jpg');
    await vi.runAllTimersAsync();
    await primeira;
    const renovada = pedir('a.jpg', { renovar: true });
    await vi.runAllTimersAsync();
    expect(await renovada).not.toBe(await primeira);
    const trocada = pedir('a.jpg', { source: 'https://x/avatars/a.jpg?t=2' });
    await vi.runAllTimersAsync();
    await trocada;
    expect(createSignedUrl).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(3600 * 1000 * 0.85);
    const vencida = pedir('a.jpg');
    await vi.runAllTimersAsync();
    await vencida;
    expect(createSignedUrl).toHaveBeenCalledTimes(4);
  });

  it('uma foto negada falha sozinha e não fica guardada', async () => {
    createSignedUrls.mockResolvedValueOnce({
      data: [{ path: 'ok.jpg', error: null, signedUrl: 'assinada:ok' }, { path: 'negada.jpg', error: 'Object not found', signedUrl: null }], error: null,
    });
    const ok = pedir('ok.jpg');
    const negada = pedir('negada.jpg');
    const recusa = expect(negada).rejects.toThrow('Object not found');
    await vi.runAllTimersAsync();
    await recusa;
    expect(await ok).toBe('assinada:ok');
    const outra = pedir('negada.jpg');
    await vi.runAllTimersAsync();
    expect(await outra).toContain('negada.jpg');
  });

  it('falha da chamada inteira rejeita todos; caminho sem resposta também', async () => {
    createSignedUrls.mockResolvedValueOnce({ data: null, error: new Error('fora do ar') });
    const todas = Promise.allSettled([pedir('a.jpg'), pedir('b.jpg')]);
    await vi.runAllTimersAsync();
    expect((await todas).map((r) => r.status)).toEqual(['rejected', 'rejected']);
    createSignedUrls.mockResolvedValueOnce({ data: [{ path: 'a.jpg', error: null, signedUrl: 'assinada:a' }], error: null });
    const parcial = Promise.allSettled([pedir('a.jpg'), pedir('b.jpg')]);
    await vi.runAllTimersAsync();
    expect((await parcial).map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
  });

  it('na troca de usuário nada é reaproveitado, nem o que ainda estava em voo', async () => {
    const antes = pedir('a.jpg');
    limparUrlsAssinadas();
    const depois = pedir('a.jpg');
    await vi.runAllTimersAsync();
    await antes;
    limparUrlsAssinadas();
    const deNovo = pedir('a.jpg');
    await vi.runAllTimersAsync();
    expect(await deNovo).not.toBe(await depois);
  });
});
