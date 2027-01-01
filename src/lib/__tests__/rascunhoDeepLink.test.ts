import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buscarRascunhoDeepLink,
  buscarRascunhoDoZapp,
  buscarRascunhoDoZappComResultado,
  hostDoRascunhoPermitido,
} from '@/lib/rascunhoDeepLink';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_URL: 'https://zapp.example',
  supabase: { auth: { getSession: vi.fn() } },
}));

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

describe('buscarRascunhoDoZappComResultado (rascunho por referência, E339)', () => {
  const REF = '0123456789abcdef0123456789abcdef';
  const URL_ZAPP = `https://zapp.example/?view=inbox&draft=${REF}`;
  const sessao = (token: string | null) =>
    vi.mocked(supabase.auth.getSession).mockResolvedValue({
      data: { session: token ? { access_token: token } : null },
    } as never);
  const resposta = (status: number, corpo: unknown): Response =>
    ({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(corpo) }) as unknown as Response;

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('devolve o texto da referência como ok', async () => {
    sessao('jwt');
    const fetchMock = vi.fn().mockResolvedValue(resposta(200, { texto: '  Olá\r\nquebra  ' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(buscarRascunhoDoZappComResultado(URL_ZAPP)).resolves.toEqual({
      estado: 'ok',
      texto: 'Olá\r\nquebra',
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://zapp.example/functions/v1/deep-link-draft');
    expect(JSON.parse(String(init.body))).toEqual({ draft: REF });
  });

  it('404 rascunho_indisponivel é recusa, não falha de rede', async () => {
    sessao('jwt');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(404, { erro: 'rascunho_indisponivel' })));
    await expect(buscarRascunhoDoZappComResultado(URL_ZAPP)).resolves.toEqual({
      estado: 'recusado',
      motivo: 'indisponivel',
    });
  });

  it('referência ausente ou malformada é recusa sem chamar a rede', async () => {
    sessao('jwt');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(buscarRascunhoDoZappComResultado('https://zapp.example/?view=inbox')).resolves.toEqual({
      estado: 'recusado',
      motivo: 'sem_referencia',
    });
    await expect(buscarRascunhoDoZappComResultado('https://zapp.example/?draft=xyz')).resolves.toEqual({
      estado: 'recusado',
      motivo: 'sem_referencia',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rede fora, 5xx, 401, corpo sem texto ou exceção viram falha (dá para tentar de novo)', async () => {
    sessao('jwt');
    for (const r of [
      resposta(500, { erro: 'x' }),
      resposta(401, { erro: 'nao autorizado' }),
      resposta(404, { erro: 'outra_coisa' }),
      resposta(200, { outros: 1 }),
    ]) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(r));
      await expect(buscarRascunhoDoZappComResultado(URL_ZAPP)).resolves.toEqual({
        estado: 'falha',
        motivo: 'rede',
      });
    }
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(buscarRascunhoDoZappComResultado(URL_ZAPP)).resolves.toEqual({
      estado: 'falha',
      motivo: 'rede',
    });
  });

  it('sem sessão é falha sem_sessao, sem chamar a rede', async () => {
    sessao(null);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(buscarRascunhoDoZappComResultado(URL_ZAPP)).resolves.toEqual({
      estado: 'falha',
      motivo: 'sem_sessao',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('buscarRascunhoDoZapp continua devolvendo só o texto ou null', async () => {
    sessao('jwt');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(200, { texto: 'Oi' })));
    await expect(buscarRascunhoDoZapp(URL_ZAPP)).resolves.toBe('Oi');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(404, { erro: 'rascunho_indisponivel' })));
    await expect(buscarRascunhoDoZapp(URL_ZAPP)).resolves.toBeNull();
  });
});