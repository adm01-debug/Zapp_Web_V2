/**
 * E022 / ADR-012 — porteiro pós-login no serviço do navegador.
 *
 * Toda resposta diferente de 2xx (e qualquer falha de rede) encerra a sessão local
 * e devolve recusa: tratar exceção como sucesso reabriria o buraco que a edge fecha.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const signOut = vi.fn(async (_opcoes?: unknown) => ({ error: null }));

vi.mock('@/integrations/supabase/client', () => ({
  SUPABASE_URL: 'https://exemplo.supabase.co',
  SUPABASE_ANON_KEY: 'anon-key',
  supabase: { auth: { signOut: (opcoes?: unknown) => signOut(opcoes) } },
}));

import {
  runPostLoginGate,
  POST_LOGIN_GATE_DENIED,
  POST_LOGIN_GATE_UNAVAILABLE,
} from '@/services/postLoginGate';

const fetchMock = vi.fn();
const originalFetch = globalThis.fetch;

beforeEach(() => {
  signOut.mockClear();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('postLoginGate — porteiro pós-login (E022 / ADR-012)', () => {
  it('200 libera e não mexe na sessão', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    await expect(runPostLoginGate('jwt')).resolves.toEqual({ ok: true });
    expect(signOut).not.toHaveBeenCalled();
  });

  it('envia o JWT do usuário no Authorization', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 200 }));

    await runPostLoginGate('jwt-do-usuario');

    const [, init] = fetchMock.mock.calls[0];
    expect((init as RequestInit).headers).toMatchObject({ Authorization: 'Bearer jwt-do-usuario' });
  });

  it.each([403, 500, 503])('%i encerra a sessão local e recusa', async (status) => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status }));

    const resultado = await runPostLoginGate('jwt');

    expect(resultado.ok).toBe(false);
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('403 usa a mensagem genérica de recusa', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 403 }));

    await expect(runPostLoginGate('jwt')).resolves.toEqual({
      ok: false,
      kind: 'denied',
      message: POST_LOGIN_GATE_DENIED,
    });
  });

  it('falha de rede falha fechado', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));

    await expect(runPostLoginGate('jwt')).resolves.toEqual({
      ok: false,
      kind: 'unavailable',
      message: POST_LOGIN_GATE_UNAVAILABLE,
    });
    expect(signOut).toHaveBeenCalled();
  });
});