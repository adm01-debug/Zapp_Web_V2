/**
 * E022 / ADR-012 — a sessão que nasce no navegador (OAuth, token de passkey) só
 * navega depois do porteiro `post-login-gate`. Antes disso, `SSOCallback` ia direto
 * para o destino ao encontrar sessão: IP bloqueado ou conta desativada entrava.
 *
 * Provado renderizando a TELA real, com o `fetch` do porteiro mockado por status:
 * 200 libera, 403/503 encerram a sessão local e voltam para `/auth`.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const signOut = vi.fn(async (_opcoes?: unknown) => ({ error: null }));

vi.mock('@/integrations/supabase/client', () => ({
  SUPABASE_URL: 'https://exemplo.supabase.co',
  SUPABASE_ANON_KEY: 'anon-key',
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: { access_token: 'token-do-usuario' } },
        error: null,
      })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      signOut: (o?: unknown) => signOut(o),
    },
  },
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import SSOCallback from '../SSOCallback';

function renderCallback() {
  return render(
    <MemoryRouter initialEntries={['/sso-callback']}>
      <Routes>
        <Route path="/sso-callback" element={<SSOCallback />} />
        <Route path="/auth" element={<div>tela de login</div>} />
        <Route path="/dashboard" element={<div>tela do dashboard</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

const fetchMock = vi.fn();
const originalFetch = globalThis.fetch;

beforeEach(() => {
  signOut.mockClear();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  window.history.replaceState({}, '', '/sso-callback');
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  window.history.replaceState({}, '', '/');
});

describe('SSOCallback — porteiro pós-login (E022 / ADR-012)', () => {
  it('mostra "Validando acesso" enquanto o porteiro responde', async () => {
    let liberar: (r: Response) => void = () => undefined;
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((resolve) => { liberar = resolve; }),
    );

    renderCallback();

    expect(await screen.findByText('Validando acesso...')).toBeTruthy();

    liberar(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    await waitFor(() => expect(screen.getByText('Login Realizado!')).toBeTruthy());
  });

  it('chama o porteiro com o JWT do usuário', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    renderCallback();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/functions/v1/post-login-gate');
    expect((init as RequestInit).headers).toMatchObject({
      Authorization: 'Bearer token-do-usuario',
    });
  });

  it('recusa do porteiro (403) encerra a sessão e volta para /auth', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Access denied' }), { status: 403 }),
    );

    renderCallback();

    expect(await screen.findByText(/Não foi possível concluir o acesso/)).toBeTruthy();
    expect(signOut).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText('tela de login')).toBeTruthy());
  });

  it('porteiro indisponível (503) também fecha a sessão e não libera o painel', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 503 }));

    renderCallback();

    expect(await screen.findByText(/Não foi possível validar o acesso/)).toBeTruthy();
    expect(signOut).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText('tela de login')).toBeTruthy());
    expect(screen.queryByText('tela do dashboard')).toBeNull();
  });

  it('erro de rede no porteiro falha fechado', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));

    renderCallback();

    expect(await screen.findByText(/Não foi possível validar o acesso/)).toBeTruthy();
    expect(signOut).toHaveBeenCalled();
  });
});