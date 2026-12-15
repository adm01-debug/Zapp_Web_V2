/**
 * IA-182 — matriz contratual dos provedores de IA (adaptadores + despacho central).
 *
 * O que já tinha cobertura em outros arquivos e NÃO se repete aqui:
 *   - prazo/corpo que não termina nos adaptadores (`_shared/ai-providers.test.ts`);
 *   - `withRetry` e `classifyFailure` isolados (`ai-resilience-prazos-retry.contract.test.ts`);
 *   - fallback só com `allow_fallback` (vive no `ai-proxy`: `ai-fallback-and-test.contract.test.ts`);
 *   - modelo fora da allowlist (`ai-routing.contract.test.ts`).
 *
 * O que fica provado aqui, cenário por cenário, SEM rede (fetch dublado):
 *   (A) os 3 adaptadores (`callLovableAI`, `callOpenAICompatible`, `callCustomWebhook`)
 *       são REPASSE: devolvem o status e os bytes do corpo intactos (inclusive corpo
 *       não-JSON e JSON sem `choices`), não lançam por HTTP de erro, relançam erro de
 *       transporte — e `classifyFailure` dá a classe certa de cada desfecho;
 *   (B) o despacho `generateWithRouting` transforma cada desfecho do provedor num
 *       resultado estável: ok/status/errorCode, status gravado no log de uso, orçamento
 *       liberado ou liquidado, quantas tentativas, e `fallbackUsed`/`model_substituted`
 *       sempre falsos (o despacho não faz fallback nem troca modelo).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const CAMINHO_PROVIDERS = '../../supabase/functions/_shared/ai-providers.ts';
const CAMINHO_GENERATE = '../../supabase/functions/_shared/ai-generate.ts';

type Adaptador = 'callLovableAI' | 'callOpenAICompatible' | 'callCustomWebhook';

interface ProvidersModule {
  callLovableAI: (p: Record<string, unknown>) => Promise<Response>;
  callOpenAICompatible: (p: Record<string, unknown>) => Promise<Response>;
  callCustomWebhook: (p: Record<string, unknown>) => Promise<Response>;
  classifyFailure: (status: number | null, err?: unknown) => string;
}

const PARAMS_ADAPTADOR: Record<Adaptador, Record<string, unknown>> = {
  callLovableAI: { apiKey: 'k', messages: [{ role: 'user', content: 'oi' }] },
  callOpenAICompatible: {
    endpoint: 'https://provedor.teste/v1/chat/completions',
    apiKey: 'k',
    messages: [{ role: 'user', content: 'oi' }],
  },
  callCustomWebhook: {
    endpoint: 'https://webhook.teste/ia',
    apiKey: 'k',
    messages: [{ role: 'user', content: 'oi' }],
  },
};

const CORPOS = {
  valido: JSON.stringify({ choices: [{ message: { content: 'ok' } }] }),
  semChoices: JSON.stringify({ id: 'x', object: 'chat.completion' }),
  naoJson: '<html>502 Bad Gateway</html>',
};

/**
 * IA-016: `validatedAiFetch` resolve o DNS do host antes de enviar. Os endpoints
 * deste arquivo são fictícios (`*.teste`), então os adaptadores recebem este
 * resolver público — o mesmo padrão de `_shared/ai-providers.test.ts`.
 */
const DNS_PUBLICO = async () => ['93.184.216.34'];

const CLASSE_ESPERADA: Record<number, string> = {
  200: 'permanent', // não é falha: `withRetry` só retenta `transient`
  400: 'permanent',
  401: 'permanent',
  404: 'permanent',
  422: 'permanent',
  408: 'transient',
  429: 'transient',
  500: 'transient',
  503: 'transient',
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('(A) adaptadores de provedor: repasse fiel + classe de falha (IA-182)', () => {
  const adaptadores: Adaptador[] = ['callLovableAI', 'callOpenAICompatible', 'callCustomWebhook'];
  const casos = Object.keys(CLASSE_ESPERADA).flatMap((status) =>
    (Object.keys(CORPOS) as Array<keyof typeof CORPOS>).map((corpo) => [Number(status), corpo] as const),
  );

  for (const nome of adaptadores) {
    for (const comPrazo of [false, true]) {
      it.each(casos)(
        `${nome}${comPrazo ? ' (com prazo)' : ''}: HTTP %i + corpo %s → mesmo status, mesmos bytes, sem lançar`,
        async (status, corpo) => {
          const mod = (await import(CAMINHO_PROVIDERS)) as unknown as ProvidersModule;
          const fetchSpy = vi.fn(async () => new Response(CORPOS[corpo], { status }));
          vi.stubGlobal('fetch', fetchSpy);

          const params = {
            ...PARAMS_ADAPTADOR[nome],
            options: { timeoutMs: comPrazo ? 5_000 : undefined, dns: DNS_PUBLICO },
          };
          const resposta = await mod[nome](params);

          expect(fetchSpy).toHaveBeenCalledTimes(1);
          expect(resposta.status).toBe(status);
          expect(await resposta.text()).toBe(CORPOS[corpo]);
          expect(mod.classifyFailure(resposta.status)).toBe(CLASSE_ESPERADA[status]);
        },
      );
    }

    it(`${nome}: erro de transporte é RELANÇADO e classificado como transitório`, async () => {
      const mod = (await import(CAMINHO_PROVIDERS)) as unknown as ProvidersModule;
      const erro = new TypeError('fetch failed');
      vi.stubGlobal('fetch', vi.fn(async () => { throw erro; }));

      await expect(mod[nome]({ ...PARAMS_ADAPTADOR[nome], options: { timeoutMs: 5_000, dns: DNS_PUBLICO } })).rejects.toBe(erro);
      expect(mod.classifyFailure(null, erro)).toBe('transient');
    });
  }

  it('falha sem status nem erro reconhecível é estado desconhecido (nunca retentada às cegas)', async () => {
    const mod = (await import(CAMINHO_PROVIDERS)) as unknown as ProvidersModule;
    expect(mod.classifyFailure(null, new Error('efeito enviado, desfecho incerto'))).toBe('state_unknown');
  });
});

/* ---------------------------------------------------------------------------------------- */
/* (B) despacho central                                                                     */
/* ---------------------------------------------------------------------------------------- */

interface GenerateResult {
  ok: boolean;
  response: Response;
  data: Record<string, unknown> | null;
  status: string;
  errorCode: string | null;
  fallbackUsed?: boolean;
}

interface LogEntry {
  status: string;
  errorMessage: string | null;
  metadata?: { model_substituted?: boolean };
}

const PROVEDOR = {
  id: 'p-matriz',
  name: 'Matriz',
  provider_type: 'openai_compatible',
  // IA-017: o endpoint tem de ser o host VINCULADO ao secret
  // (`AI_PROVIDER_SECRET_HOSTS` em `_shared/ai-provider-egress.ts`). Com um
  // host inventado, `requireSecret` recusa antes do despacho
  // (`ProviderConfigError: Nome de secret inválido para o provedor`) e todo o
  // bloco (B) media a recusa de configuração em vez do desfecho do provedor.
  // A rede é dublada neste arquivo, então o host só precisa casar com o vínculo.
  api_endpoint: 'https://api.openai.com/v1/chat/completions',
  api_key_secret_name: 'OPENAI_API_KEY',
  model: 'gpt-4o',
  system_prompt: null,
  config: null,
  is_active: true,
  is_default: true,
  use_for: ['copilot', 'analysis', 'summary', 'tagging', 'auto_reply'],
};

const D = {
  logs: [] as LogEntry[],
  release: vi.fn(async (_id: string, _reason?: string) => {}),
  settle: vi.fn(async (_id: string, _tokens: number) => {}),
};

/**
 * Carrega o despacho com o banco, o log de uso, o orçamento, o circuito e as flags
 * dublados (nenhum socket). Os ADAPTADORES e o `withRetry` são os reais; só o jitter
 * do backoff é fixado (1 ms) para a contagem de tentativas ser determinística.
 */
async function carregarDespacho(): Promise<(p: Record<string, unknown>) => Promise<GenerateResult>> {
  vi.resetModules();
  vi.stubGlobal('Deno', {
    env: {
      get: (k: string) =>
        ({
          SUPABASE_URL: 'https://projeto.teste.supabase.co',
          SUPABASE_SERVICE_ROLE_KEY: 'service-role-ficticia',
          OPENAI_API_KEY: 'chave-ficticia',
        })[k],
    },
      // IA-016: o egress validado resolve o DNS do host antes de enviar. Sem
      // resolver de produção (Deno.resolveDns) aqui dentro, todo provedor cairia
      // como "endpoint inválido" antes de chegar ao fetch dublado.
      resolveDns: async () => ['93.184.216.34'],
  });
  vi.doMock('npm:@supabase/supabase-js@2.87.1', () => ({
    createClient: () => ({ from: () => ({ select: async () => ({ data: [PROVEDOR], error: null }) }) }),
  }));
  vi.doMock('../../supabase/functions/_shared/ai-usage.ts', () => ({
    logAiUsage: async (entry: LogEntry) => { D.logs.push(entry); },
    extractTokenUsage: (data: Record<string, unknown>) => {
      const usage = data?.usage as Record<string, number> | undefined;
      return {
        inputTokens: Number(usage?.prompt_tokens ?? 0),
        outputTokens: Number(usage?.completion_tokens ?? 0),
        model: (data?.model as string) || null,
      };
    },
  }));
  vi.doMock('../../supabase/functions/_shared/ai-budget.ts', () => ({
    reserveBudget: async () => ({ id: 'res-matriz', allowed: true, usedTokens: 0, limitTokens: 200_000 }),
    settleBudget: D.settle,
    releaseBudget: D.release,
  }));
  vi.doMock('../../supabase/functions/_shared/ai-circuit.ts', () => ({
    admitAiProviderCall: async () => ({ allowed: true, state: 'closed', consecutiveFailures: 0 }),
  }));
  vi.doMock('../../supabase/functions/_shared/ai-feature-flags.ts', () => ({
    isAiProviderEnabled: async () => true,
  }));
  vi.doMock('../../supabase/functions/_shared/secure-random.ts', () => ({ secureRandomFloat: () => 0 }));

  const mod = (await import(CAMINHO_GENERATE)) as unknown as {
    generateWithRouting: (p: Record<string, unknown>) => Promise<GenerateResult>;
  };
  return mod.generateWithRouting;
}

const PEDIDO = { purpose: 'copilot', functionName: 'ai-matriz', messages: [{ role: 'user', content: 'oi' }] };

function semEfeitoColateral(r: GenerateResult): void {
  expect(r.fallbackUsed, 'o despacho não faz fallback').toBe(false);
  expect(D.logs, 'todo desfecho grava exatamente UMA linha de uso').toHaveLength(1);
  expect(D.logs[0].metadata?.model_substituted, 'o despacho não troca o modelo').toBe(false);
}

describe('(B) generateWithRouting: desfecho do provedor → resultado estável (IA-182)', () => {
  beforeEach(() => {
    D.logs = [];
    D.release.mockClear();
    D.settle.mockClear();
  });

  it('200 com choices → ok:true, log success e orçamento liquidado com o uso real', async () => {
    const fetchSpy = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }], usage: { prompt_tokens: 7, completion_tokens: 3 } }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchSpy);
    const r = await (await carregarDespacho())(PEDIDO);

    expect(r.ok).toBe(true);
    expect(r.data?.choices).toEqual([{ message: { content: 'ok' } }]);
    expect(D.logs[0].status).toBe('success');
    expect(D.settle).toHaveBeenCalledWith('res-matriz', 10);
    expect(D.release).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    semEfeitoColateral(r);
  });

  it('200 com corpo NÃO-JSON → ok:false, data null e log de erro com o motivo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(CORPOS.naoJson, { status: 200 })));
    const r = await (await carregarDespacho())(PEDIDO);

    expect(r.ok).toBe(false);
    expect(r.data).toBeNull();
    expect(D.logs[0].status).toBe('error');
    expect(D.logs[0].errorMessage).toBe('Resposta do provedor nao e JSON valido.');
    semEfeitoColateral(r);
  });

  // Comportamento ATUAL, fixado de propósito: o despacho não lê o conteúdo; quem decide
  // que "sem choices" é resposta vazia é o consumidor (EMPTY_RESPONSE no consumidor).
  it.each([
    ['sem choices', { id: 'x' }],
    ['choices vazio', { choices: [] }],
  ])('200 com JSON %s → ok:true e data sem conteúdo (o consumidor decide)', async (_rotulo, corpo) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(corpo), { status: 200 })));
    const r = await (await carregarDespacho())(PEDIDO);

    expect(r.ok).toBe(true);
    expect(r.data).toEqual(corpo);
    expect(D.logs[0].status).toBe('success');
    semEfeitoColateral(r);
  });

  it.each([400, 401, 404, 422])(
    'HTTP %i (erro do PEDIDO) → status preservado, request_error, 1 tentativa e reserva liberada',
    async (status) => {
      const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ error: 'x' }), { status }));
      vi.stubGlobal('fetch', fetchSpy);
      const r = await (await carregarDespacho())(PEDIDO);

      expect(r.ok).toBe(false);
      expect(r.response.status).toBe(status);
      expect(r.errorCode).toBeNull();
      expect(D.logs[0].status).toBe('request_error');
      expect(D.logs[0].errorMessage).toBe(`HTTP ${status}`);
      expect(fetchSpy, 'erro permanente não é retentado').toHaveBeenCalledTimes(1);
      expect(D.release).toHaveBeenCalledWith('res-matriz', `http_${status}`);
      expect(D.settle).not.toHaveBeenCalled();
      semEfeitoColateral(r);
    },
  );

  it.each([408, 429, 500, 503])(
    'HTTP %i (falha do PROVEDOR) → status preservado, log error, retentado até o teto e reserva liberada',
    async (status) => {
      const fetchSpy = vi.fn(async () => new Response('falhou', { status }));
      vi.stubGlobal('fetch', fetchSpy);
      const r = await (await carregarDespacho())(PEDIDO);

      expect(r.ok).toBe(false);
      expect(r.response.status).toBe(status);
      expect(D.logs[0].status).toBe('error');
      expect(fetchSpy, '1 tentativa + 2 retentativas (RETRY_MAX)').toHaveBeenCalledTimes(3);
      expect(D.release).toHaveBeenCalledWith('res-matriz', `http_${status}`);
      semEfeitoColateral(r);
    },
  );

  it('fetch que lança (rede) → 502 sem errorCode, retentado e reserva liberada como provider_error', async () => {
    const fetchSpy = vi.fn(async () => { throw new TypeError('fetch failed'); });
    vi.stubGlobal('fetch', fetchSpy);
    const r = await (await carregarDespacho())(PEDIDO);

    expect(r.ok).toBe(false);
    expect(r.response.status).toBe(502);
    expect(r.errorCode).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(D.logs[0].status).toBe('error');
    expect(D.release).toHaveBeenCalledWith('res-matriz', 'provider_error');
    semEfeitoColateral(r);
  });

  it('prazo vencido → 504 com errorCode TIMEOUT e reserva liberada como timeout', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) =>
        new Promise<Response>((_res, rej) => {
          init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')));
        }),
      ),
    );
    const r = await (await carregarDespacho())({ ...PEDIDO, timeoutMs: 40 });

    expect(r.ok).toBe(false);
    expect(r.response.status).toBe(504);
    expect(r.errorCode).toBe('TIMEOUT');
    const corpo = (await r.response.json()) as { error?: { code?: string } };
    expect(corpo.error?.code).toBe('TIMEOUT');
    expect(D.logs[0].status).toBe('error');
    expect(D.logs[0].errorMessage).toMatch(/^Timeout apos 40ms/);
    expect(D.release).toHaveBeenCalledWith('res-matriz', 'timeout');
    semEfeitoColateral(r);
  });
});
