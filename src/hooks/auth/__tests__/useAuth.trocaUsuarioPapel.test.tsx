import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query';
import React from 'react';
import { useAuth, AuthProvider } from '../useAuth';
import { supabase } from '@/integrations/supabase/client';

/**
 * IA-020 — "Invalidar caches/acesso".
 *
 * 1. SIGNED_IN de OUTRO usuário na mesma aba (sem SIGNED_OUT) trocava a
 *    identidade sem tocar no cache do React Query: resultados lidos com o
 *    acesso anterior continuavam servidos.
 * 2. Perder/ganhar papel não revalidava nada: o cache seguia com o que foi lido
 *    com o papel antigo.
 */

const harness = vi.hoisted(() => ({
  assinantes: [] as Array<(event: string, session: unknown) => void>,
  limparRascunhosInbox: vi.fn(),
}));

vi.mock('@/lib/inboxDraftSession', () => ({ clearInboxDraftSessions: harness.limparRascunhosInbox }));
vi.mock('@/lib/avisoDispositivo', () => ({ notificarDispositivoNovo: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => {
  const construtor = {
    select: () => construtor,
    eq: () => construtor,
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
  };
  return {
    supabase: {
      auth: {
        getSession: vi.fn(),
        refreshSession: vi.fn(),
        setSession: vi.fn(),
        signOut: vi.fn(),
        onAuthStateChange: vi.fn((cb: (event: string, session: unknown) => void) => {
          harness.assinantes.push(cb);
          return { data: { subscription: { unsubscribe: vi.fn() } } };
        }),
      },
      from: vi.fn(() => construtor),
    },
  };
});

const sessao = (userId: string) => ({ user: { id: userId }, access_token: `token-${userId}` }) as never;

const emitir = async (evento: string, userId: string | null) => {
  await act(async () => {
    harness.assinantes.forEach((cb) => cb(evento, userId ? sessao(userId) : null));
  });
};

describe('AuthProvider — troca de usuário e de papel limpam o cache (IA-020)', () => {
  let queryClient: QueryClient;
  let pararObservador: (() => void) | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    harness.assinantes.length = 0;
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: sessao('user-a') }, error: null } as never);
  });

  afterEach(() => {
    pararObservador?.();
    pararObservador = null;
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );

  async function montarComUsuarioA() {
    const hook = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(hook.result.current.user?.id).toBe('user-a'));
    await waitFor(() => expect(harness.assinantes.length).toBeGreaterThan(0));
    return hook;
  }

  it('SIGNED_IN de outro usuário sem SIGNED_OUT descarta o cache e os rascunhos do anterior', async () => {
    const { result } = await montarComUsuarioA();
    queryClient.setQueryData(['ai-recent-analyses', 'user-a', 5], [{ id: 'analise-de-a' }]);

    await emitir('SIGNED_IN', 'user-b');

    expect(result.current.user?.id).toBe('user-b');
    expect(queryClient.getQueryData(['ai-recent-analyses', 'user-a', 5])).toBeUndefined();
    expect(harness.limparRascunhosInbox).toHaveBeenCalledTimes(1);
  });

  it('consulta ativa é refeita com o acesso novo na troca de usuário', async () => {
    await montarComUsuarioA();
    const queryFn = vi.fn().mockResolvedValueOnce('dado-de-a').mockResolvedValue('dado-de-b');
    const observador = new QueryObserver(queryClient, { queryKey: ['painel'], queryFn });
    pararObservador = observador.subscribe(() => undefined);
    await waitFor(() => expect(queryClient.getQueryData(['painel'])).toBe('dado-de-a'));

    await emitir('SIGNED_IN', 'user-b');

    await waitFor(() => expect(queryClient.getQueryData(['painel'])).toBe('dado-de-b'));
    expect(queryFn).toHaveBeenCalledTimes(2);
  });

  it('TOKEN_REFRESHED / SIGNED_IN do MESMO usuário não limpa nada', async () => {
    await montarComUsuarioA();
    queryClient.setQueryData(['contatos'], ['c1']);

    await emitir('TOKEN_REFRESHED', 'user-a');
    await emitir('SIGNED_IN', 'user-a');

    expect(queryClient.getQueryData(['contatos'])).toEqual(['c1']);
    expect(harness.limparRascunhosInbox).not.toHaveBeenCalled();
  });

  it('papel muda: resultados lidos com o acesso anterior saem; papéis e boot ficam', async () => {
    await montarComUsuarioA();
    queryClient.setQueryData(['app-bootstrap', 'user-a'], { roles: ['admin'] });
    queryClient.setQueryData(['user-roles', 'user-a'], ['admin']); // primeiro valor: só registra
    queryClient.setQueryData(['relatorio-gerencial'], ['linha-sensivel']);
    queryClient.setQueryData(['user-nav-permissions', 'user-a', []], ['multiplix.dispatch.create']);
    expect(queryClient.getQueryData(['relatorio-gerencial'])).toEqual(['linha-sensivel']);

    act(() => {
      queryClient.setQueryData(['user-roles', 'user-a'], ['agent']);
    });

    expect(queryClient.getQueryData(['relatorio-gerencial'])).toBeUndefined();
    expect(queryClient.getQueryData(['user-nav-permissions', 'user-a', []])).toBeUndefined();
    expect(queryClient.getQueryData(['user-roles', 'user-a'])).toEqual(['agent']);
    expect(queryClient.getQueryData(['app-bootstrap', 'user-a'])).toEqual({ roles: ['admin'] });
  });

  it('mesmo conjunto em outra ordem não é troca de papel', async () => {
    await montarComUsuarioA();
    queryClient.setQueryData(['user-roles', 'user-a'], ['admin', 'agent']);
    queryClient.setQueryData(['relatorio-gerencial'], ['linha']);

    act(() => {
      queryClient.setQueryData(['user-roles', 'user-a'], ['agent', 'admin']);
    });

    expect(queryClient.getQueryData(['relatorio-gerencial'])).toEqual(['linha']);
  });

  it('papel relido do servidor e diferente revalida o boot; vindo do boot (setQueryData) não', async () => {
    await montarComUsuarioA();
    const invalidar = vi.spyOn(queryClient, 'invalidateQueries');
    queryClient.setQueryData(['user-roles', 'user-a'], ['admin']);

    act(() => {
      queryClient.setQueryData(['user-roles', 'user-a'], ['supervisor']);
    });
    expect(invalidar).not.toHaveBeenCalledWith({ queryKey: ['app-bootstrap'] });

    await act(async () => {
      await queryClient.fetchQuery({ queryKey: ['user-roles', 'user-a'], queryFn: () => Promise.resolve(['agent']) });
    });
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ['app-bootstrap'] });
  });
});
