import { describe, it, expect, vi, afterEach } from 'vitest';
import { buscarRascunhoDeepLink, hostDoRascunhoPermitido } from '@/lib/rascunhoDeepLink';

/**
 * Caso que este teste protege: o `draft_url` vem de dentro de um link que qualquer
 * um monta. Sem allowlist de host e sem timeout, o link poderia levar o JWT da
 * sessao para um servidor alheio ou travar a abertura da conversa.
 */

const URL_OK = 'https://finance.example/api/rascunho/42';

function resposta(corpo: unknown, ok = true): Response {
  return { ok, json: () => Promise.resolve(corpo) } as unknown as Response;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('hostDoRascunhoPermitido', () => {
  it('aceita o host de quem abriu o link', () => {
    expect(hostDoRascunhoPermitido('finance.example', 'finance.example')).toBe(true);
    expect(hostDoRascunhoPermitido('FINANCE.example', 'https://finance.example')).toBe(false);
  });

  it('recusa host fora da allowlist', () => {
    expect(hostDoRascunhoPermitido('evil.example', 'finance.example')).toBe(false);
    expect(hostDoRascunhoPermitido('', 'finance.example')).toBe(false);
  });
});

describe('buscarRascunhoDeepLink', () => {
  it('devolve o texto do JSON e manda o JWT quando o host e permitido', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(resposta({ texto: '  Ola  ' }));
    const texto = await buscarRascunhoDeepLink({
      url: URL_OK,
      origem: 'finance',
      ref: '42',
      accessToken: 'jwt',
      hostPermitido: () => true,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(texto).toBe('Ola');
    const [chamada, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    const enviada = new URL(chamada);
    expect(enviada.searchParams.get('origem')).toBe('finance');
    expect(enviada.searchParams.get('ref')).toBe('42');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer jwt');
    expect(init.credentials).toBe('omit');
  });

  it('nao faz a chamada quando o host nao e permitido', async () => {
    const fetchImpl = vi.fn();
    const texto = await buscarRascunhoDeepLink({
      url: URL_OK,
      origem: null,
      ref: null,
      hostPermitido: () => false,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(texto).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('descarta resposta de erro, sem JSON, sem texto ou texto vazio', async () => {
    const base = { url: URL_OK, origem: null, ref: null, hostPermitido: () => true };
    for (const corpo of [resposta({}, false), resposta({ outros: 1 }), resposta({ texto: '   ' })]) {
      const fetchImpl = vi.fn().mockResolvedValue(corpo);
      await expect(
        buscarRascunhoDeepLink({ ...base, fetchImpl: fetchImpl as unknown as typeof fetch }),
      ).resolves.toBeNull();
    }
  });

  it('descarta quando o fetch falha ou estoura o tempo', async () => {
    const base = { url: URL_OK, origem: null, ref: null, hostPermitido: () => true };
    const falha = vi.fn().mockRejectedValue(new Error('offline'));
    await expect(
      buscarRascunhoDeepLink({ ...base, fetchImpl: falha as unknown as typeof fetch }),
    ).resolves.toBeNull();

    const lento = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('abortado')));
        }),
    );
    await expect(
      buscarRascunhoDeepLink({ ...base, fetchImpl: lento as unknown as typeof fetch, timeoutMs: 5 }),
    ).resolves.toBeNull();
  });

  it('recusa endereco que nao e HTTPS', async () => {
    const fetchImpl = vi.fn();
    await expect(
      buscarRascunhoDeepLink({
        url: 'http://finance.example/r/1',
        origem: null,
        ref: null,
        hostPermitido: () => true,
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).resolves.toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});