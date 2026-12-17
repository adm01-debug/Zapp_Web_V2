import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * Alerta de credencial recusada.
 *
 * Defeito medido em produção (13/12/2026): `ai-transcribe-audio` com 7.241
 * chamadas e 100% de erro (4.333 `elevenlabs_http_401` + 2.908
 * `openrouter_http_401`), zero transcrições, e nenhum lugar da interface dizendo
 * à operação que a CAUSA é credencial recusada. O painel de saúde mede taxa numa
 * janela de 24 h e o problema dura semanas — então ele nunca aparece como causa.
 *
 * O mock HONRA o filtro `.or(...ilike...)` pedido: se o componente parar de
 * filtrar 401/403 no servidor, a fixture de erro 500 entra na amostra — mas
 * `ehCredencialRecusada` continua barrando, então o teste que prova o filtro de
 * servidor é o de contagem de linhas lidas.
 */
const estado: { linhas: Record<string, unknown>[]; erro: null | { message: string }; lidas: number; consultas: number } = {
  linhas: [],
  erro: null,
  lidas: 0,
  consultas: 0,
};

vi.mock('@/integrations/supabase/client', () => {
  const construtor = () => {
    let resultado = [...estado.linhas];
    const b: Record<string, unknown> = {};
    b.select = () => b;
    b.gte = () => b;
    b.or = (expressao: string) => {
      const alvos = [...expressao.matchAll(/ilike\.\*(\d+)\*/g)].map((m) => m[1]);
      resultado = resultado.filter((linha) =>
        alvos.some((alvo) => String(linha.error_message ?? '').includes(alvo)),
      );
      return b;
    };
    b.order = () => b;
    b.limit = (n: number) => {
      resultado = resultado.slice(0, n);
      estado.lidas = resultado.length;
      return b;
    };
    b.then = (resolve: (v: unknown) => unknown) => {
      estado.consultas += 1;
      return Promise.resolve({ data: estado.erro ? null : resultado, error: estado.erro }).then(resolve);
    };
    return b;
  };
  return { supabase: { from: construtor } };
});

import { AIProviderCredentialAlert } from '@/components/settings/ai-providers/AIProviderCredentialAlert';
import { agruparCredenciaisRecusadas, ehCredencialRecusada } from '@/components/settings/ai-providers/ai-provider-credential-alert';

const renderizar = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    React.createElement(QueryClientProvider, { client }, React.createElement(AIProviderCredentialAlert)),
  );
};

const linha = (
  provedor: string | null,
  funcao: string,
  errorMessage: string,
  httpStatus: number | null,
  created: string,
) => ({
  function_name: funcao,
  error_message: errorMessage,
  created_at: created,
  metadata: { ...(provedor ? { provider: provedor } : {}), ...(httpStatus ? { http_status: httpStatus } : {}) },
});

beforeEach(() => {
  estado.linhas = [];
  estado.erro = null;
  estado.lidas = 0;
  estado.consultas = 0;
});

describe('ehCredencialRecusada', () => {
  it('aceita 401/403 pelo http_status do ledger', () => {
    expect(ehCredencialRecusada(linha('elevenlabs', 'ai-transcribe-audio', 'elevenlabs_http_401', 401, '2026-12-13T02:00:00Z'))).toBe(true);
    expect(ehCredencialRecusada(linha('openrouter', 'ai-proxy', 'recusado', 403, '2026-12-13T02:00:00Z'))).toBe(true);
  });

  it('aceita 401 escrito só no texto, como as funções antigas gravam', () => {
    expect(ehCredencialRecusada(linha(null, 'classify-sticker', 'HTTP 401', null, '2026-12-12T11:00:00Z'))).toBe(true);
    expect(ehCredencialRecusada(linha(null, 'elevenlabs-tts', 'ElevenLabs HTTP 401', null, '2026-11-07T20:00:00Z'))).toBe(true);
  });

  it('NÃO trata falha operacional como credencial recusada', () => {
    expect(ehCredencialRecusada(linha('openrouter', 'ai-proxy', 'openrouter_timeout', null, '2026-12-13T02:00:00Z'))).toBe(false);
    expect(ehCredencialRecusada(linha('openrouter', 'ai-proxy', 'rate_limit_429', 429, '2026-12-13T02:00:00Z'))).toBe(false);
    expect(ehCredencialRecusada(linha('openrouter', 'ai-proxy', 'upstream 500', 500, '2026-12-13T02:00:00Z'))).toBe(false);
  });
});

describe('agruparCredenciaisRecusadas', () => {
  it('agrupa por provedor, conta as chamadas e junta as funções afetadas', () => {
    const grupos = agruparCredenciaisRecusadas([
      linha('elevenlabs', 'ai-transcribe-audio', 'elevenlabs_http_401', 401, '2026-12-13T02:00:00Z'),
      linha('elevenlabs', 'elevenlabs-tts', 'ElevenLabs HTTP 401', null, '2026-11-07T20:00:00Z'),
      linha('openrouter', 'ai-proxy', 'openrouter_http_401', 401, '2026-12-12T13:00:00Z'),
    ]);
    expect(grupos).toHaveLength(2);
    expect(grupos[0].chave).toBe('elevenlabs');
    expect(grupos[0].chamadas).toBe(2);
    expect(grupos[0].funcoes).toEqual(['ai-transcribe-audio', 'elevenlabs-tts']);
    expect(grupos[0].statusHttp).toEqual([401]);
    expect(grupos[0].primeiroEm).toBe('2026-11-07T20:00:00Z');
    expect(grupos[0].ultimoEm).toBe('2026-12-13T02:00:00Z');
    expect(grupos[1].chave).toBe('openrouter');
  });

  it('sem provider no metadata cai na função e não esconde a linha', () => {
    const grupos = agruparCredenciaisRecusadas([
      linha(null, 'classify-sticker', 'HTTP 401', null, '2026-12-12T11:00:00Z'),
    ]);
    expect(grupos).toHaveLength(1);
    expect(grupos[0].chave).toBe('classify-sticker');
    expect(grupos[0].rotulo).toContain('classify-sticker');
  });
});

describe('AIProviderCredentialAlert', () => {
  it('mostra o provedor, o total e as funções afetadas', async () => {
    estado.linhas = [
      linha('elevenlabs', 'ai-transcribe-audio', 'elevenlabs_http_401', 401, '2026-12-13T02:00:00Z'),
      linha('openrouter', 'ai-transcribe-audio', 'openrouter_http_401', 401, '2026-12-13T02:00:00Z'),
    ];
    renderizar();
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toContain('Credencial de provedor de IA recusada');
    expect(alerta.textContent).toContain('2 chamadas');
    expect(alerta.textContent).toContain('elevenlabs');
    expect(alerta.textContent).toContain('openrouter');
    expect(alerta.textContent).toContain('ai-transcribe-audio');
    expect(alerta.textContent).toContain('HTTP 401');
  });

  it('não aparece quando o único erro é operacional (429/500)', async () => {
    estado.linhas = [linha('openrouter', 'ai-proxy', 'rate_limit_429', 429, '2026-12-13T02:00:00Z')];
    const { container } = renderizar();
    // `waitFor` do testing-library embrulha a atualização em act(): espera a
    // consulta resolver de verdade em vez de dormir um tempo arbitrário.
    await waitFor(() => expect(estado.consultas).toBeGreaterThan(0));
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('não aparece sem nenhuma linha na janela', async () => {
    estado.linhas = [];
    const { container } = renderizar();
    await waitFor(() => expect(estado.consultas).toBeGreaterThan(0));
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('erro de leitura não se passa por "nada a alertar"', async () => {
    estado.erro = { message: 'permission denied' };
    renderizar();
    await screen.findByText(/Não foi possível verificar as credenciais/);
    // e não é o alerta vermelho de credencial recusada
    expect(screen.queryByText(/Credencial de provedor de IA recusada/)).toBeNull();
  });
});
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * Alerta de credencial recusada.
 *
 * Defeito medido em produção (13/12/2026): `ai-transcribe-audio` com 7.241
 * chamadas e 100% de erro (4.333 `elevenlabs_http_401` + 2.908
 * `openrouter_http_401`), zero transcrições, e nenhum lugar da interface dizendo
 * à operação que a CAUSA é credencial recusada. O painel de saúde mede taxa numa
 * janela de 24 h e o problema dura semanas — então ele nunca aparece como causa.
 *
 * O mock HONRA o filtro `.or(...ilike...)` pedido: se o componente parar de
 * filtrar 401/403 no servidor, a fixture de erro 500 entra na amostra — mas
 * `ehCredencialRecusada` continua barrando, então o teste que prova o filtro de
 * servidor é o de contagem de linhas lidas.
 */
const estado: { linhas: Record<string, unknown>[]; erro: null | { message: string }; lidas: number; consultas: number } = {
  linhas: [],
  erro: null,
  lidas: 0,
  consultas: 0,
};

vi.mock('@/integrations/supabase/client', () => {
  const construtor = () => {
    let resultado = [...estado.linhas];
    const b: Record<string, unknown> = {};
    b.select = () => b;
    b.gte = () => b;
    b.or = (expressao: string) => {
      const alvos = [...expressao.matchAll(/ilike\.\*(\d+)\*/g)].map((m) => m[1]);
      resultado = resultado.filter((linha) =>
        alvos.some((alvo) => String(linha.error_message ?? '').includes(alvo)),
      );
      return b;
    };
    b.order = () => b;
    b.limit = (n: number) => {
      resultado = resultado.slice(0, n);
      estado.lidas = resultado.length;
      return b;
    };
    b.then = (resolve: (v: unknown) => unknown) => {
      estado.consultas += 1;
      return Promise.resolve({ data: estado.erro ? null : resultado, error: estado.erro }).then(resolve);
    };
    return b;
  };
  return { supabase: { from: construtor } };
});

import {
  AIProviderCredentialAlert,
  agruparCredenciaisRecusadas,
  ehCredencialRecusada,
} from '@/components/settings/ai-providers/AIProviderCredentialAlert';

const renderizar = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    React.createElement(QueryClientProvider, { client }, React.createElement(AIProviderCredentialAlert)),
  );
};

const linha = (
  provedor: string | null,
  funcao: string,
  errorMessage: string,
  httpStatus: number | null,
  created: string,
) => ({
  function_name: funcao,
  error_message: errorMessage,
  created_at: created,
  metadata: { ...(provedor ? { provider: provedor } : {}), ...(httpStatus ? { http_status: httpStatus } : {}) },
});

beforeEach(() => {
  estado.linhas = [];
  estado.erro = null;
  estado.lidas = 0;
  estado.consultas = 0;
});

describe('ehCredencialRecusada', () => {
  it('aceita 401/403 pelo http_status do ledger', () => {
    expect(ehCredencialRecusada(linha('elevenlabs', 'ai-transcribe-audio', 'elevenlabs_http_401', 401, '2026-12-13T02:00:00Z'))).toBe(true);
    expect(ehCredencialRecusada(linha('openrouter', 'ai-proxy', 'recusado', 403, '2026-12-13T02:00:00Z'))).toBe(true);
  });

  it('aceita 401 escrito só no texto, como as funções antigas gravam', () => {
    expect(ehCredencialRecusada(linha(null, 'classify-sticker', 'HTTP 401', null, '2026-12-12T11:00:00Z'))).toBe(true);
    expect(ehCredencialRecusada(linha(null, 'elevenlabs-tts', 'ElevenLabs HTTP 401', null, '2026-11-07T20:00:00Z'))).toBe(true);
  });

  it('NÃO trata falha operacional como credencial recusada', () => {
    expect(ehCredencialRecusada(linha('openrouter', 'ai-proxy', 'openrouter_timeout', null, '2026-12-13T02:00:00Z'))).toBe(false);
    expect(ehCredencialRecusada(linha('openrouter', 'ai-proxy', 'rate_limit_429', 429, '2026-12-13T02:00:00Z'))).toBe(false);
    expect(ehCredencialRecusada(linha('openrouter', 'ai-proxy', 'upstream 500', 500, '2026-12-13T02:00:00Z'))).toBe(false);
  });
});

describe('agruparCredenciaisRecusadas', () => {
  it('agrupa por provedor, conta as chamadas e junta as funções afetadas', () => {
    const grupos = agruparCredenciaisRecusadas([
      linha('elevenlabs', 'ai-transcribe-audio', 'elevenlabs_http_401', 401, '2026-12-13T02:00:00Z'),
      linha('elevenlabs', 'elevenlabs-tts', 'ElevenLabs HTTP 401', null, '2026-11-07T20:00:00Z'),
      linha('openrouter', 'ai-proxy', 'openrouter_http_401', 401, '2026-12-12T13:00:00Z'),
    ]);
    expect(grupos).toHaveLength(2);
    expect(grupos[0].chave).toBe('elevenlabs');
    expect(grupos[0].chamadas).toBe(2);
    expect(grupos[0].funcoes).toEqual(['ai-transcribe-audio', 'elevenlabs-tts']);
    expect(grupos[0].statusHttp).toEqual([401]);
    expect(grupos[0].primeiroEm).toBe('2026-11-07T20:00:00Z');
    expect(grupos[0].ultimoEm).toBe('2026-12-13T02:00:00Z');
    expect(grupos[1].chave).toBe('openrouter');
  });

  it('sem provider no metadata cai na função e não esconde a linha', () => {
    const grupos = agruparCredenciaisRecusadas([
      linha(null, 'classify-sticker', 'HTTP 401', null, '2026-12-12T11:00:00Z'),
    ]);
    expect(grupos).toHaveLength(1);
    expect(grupos[0].chave).toBe('classify-sticker');
    expect(grupos[0].rotulo).toContain('classify-sticker');
  });
});

describe('AIProviderCredentialAlert', () => {
  it('mostra o provedor, o total e as funções afetadas', async () => {
    estado.linhas = [
      linha('elevenlabs', 'ai-transcribe-audio', 'elevenlabs_http_401', 401, '2026-12-13T02:00:00Z'),
      linha('openrouter', 'ai-transcribe-audio', 'openrouter_http_401', 401, '2026-12-13T02:00:00Z'),
    ];
    renderizar();
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toContain('Credencial de provedor de IA recusada');
    expect(alerta.textContent).toContain('2 chamadas');
    expect(alerta.textContent).toContain('elevenlabs');
    expect(alerta.textContent).toContain('openrouter');
    expect(alerta.textContent).toContain('ai-transcribe-audio');
    expect(alerta.textContent).toContain('HTTP 401');
  });

  it('não aparece quando o único erro é operacional (429/500)', async () => {
    estado.linhas = [linha('openrouter', 'ai-proxy', 'rate_limit_429', 429, '2026-12-13T02:00:00Z')];
    const { container } = renderizar();
    // `waitFor` do testing-library embrulha a atualização em act(): espera a
    // consulta resolver de verdade em vez de dormir um tempo arbitrário.
    await waitFor(() => expect(estado.consultas).toBeGreaterThan(0));
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('não aparece sem nenhuma linha na janela', async () => {
    estado.linhas = [];
    const { container } = renderizar();
    await waitFor(() => expect(estado.consultas).toBeGreaterThan(0));
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('erro de leitura não se passa por "nada a alertar"', async () => {
    estado.erro = { message: 'permission denied' };
    renderizar();
    await screen.findByText(/Não foi possível verificar as credenciais/);
    // e não é o alerta vermelho de credencial recusada
    expect(screen.queryByText(/Credencial de provedor de IA recusada/)).toBeNull();
  });
});
