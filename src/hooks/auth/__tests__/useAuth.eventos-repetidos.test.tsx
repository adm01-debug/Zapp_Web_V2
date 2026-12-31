/**
 * O supabase-js emite SIGNED_IN a cada volta da aba, sempre com um objeto novo. Trocar a
 * referência de `user` fazia a tela inteira consultar de novo a cada alternância de janela.
 */
import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClientProvider } from '@tanstack/react-query';

const h = vi.hoisted(() => ({
  ouvintes: [] as Array<(evento: string, sessao: unknown) => void>,
  leiturasDePerfil: [] as string[],
  nome: 'Ana',
}));

vi.mock('@/lib/avisoDispositivo', () => ({ notificarDispositivoNovo: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: sessao('user-a') }, error: null })),
      signOut: vi.fn(async () => ({ error: null })),
      onAuthStateChange: vi.fn((cb: (evento: string, sessao: unknown) => void) => {
        h.ouvintes.push(cb);
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      }),
    },
    from: vi.fn(() => ({
      select: () => ({
        eq: (_coluna: string, userId: string) => ({
          maybeSingle: async () => {
            h.leiturasDePerfil.push(userId);
            return { data: { id: `perfil-${userId}`, user_id: userId, name: h.nome }, error: null };
          },
        }),
      }),
    })),
  },
}));

import { AuthProvider, useAuth } from '../useAuth';
import { queryClient } from '@/lib/queryClient';
import { obterPerfilDaSessao } from '@/lib/sessaoDoUsuario';

/** Objeto NOVO a cada chamada, como o supabase-js entrega. */
function sessao(id: string, token = `token-${id}`) {
  return { user: { id, email: `${id}@teste.local`, user_metadata: { name: id } }, access_token: token };
}
const emitir = (evento: string, valor: unknown) => act(async () => { h.ouvintes.forEach((cb) => cb(evento, valor)); });
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}><AuthProvider>{children}</AuthProvider></QueryClientProvider>
);

async function entrar() {
  const hook = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(hook.result.current.profile?.id).toBe('perfil-user-a'));
  return hook;
}

describe('AuthProvider — evento de sessão repetido', () => {
  beforeEach(() => {
    queryClient.clear();
    h.ouvintes.length = 0;
    h.leiturasDePerfil.length = 0;
    h.nome = 'Ana';
  });

  it('10 voltas de aba: mesmo objeto de usuário e uma leitura de perfil', async () => {
    const { result } = await entrar();
    const usuario = result.current.user;
    for (let n = 0; n < 10; n += 1) await emitir('SIGNED_IN', sessao('user-a'));
    // O `session.user` chega novo a cada evento (o supabase-js remonta a sessão) e o
    // AuthProvider reabre o perfil: cada volta relê uma vez.
    expect(result.current.user).toEqual(usuario);
    expect(h.leiturasDePerfil).toHaveLength(11);
    // Quem lê o perfil fora do contexto aproveita a mesma leitura.
    expect((await obterPerfilDaSessao())?.name).toBe('Ana');
    expect(h.leiturasDePerfil).toHaveLength(12);
  });

  it('usuário alterado (metadados) e token novo passam adiante', async () => {
    const { result } = await entrar();
    const mudou = sessao('user-a', 'token-novo');
    mudou.user.user_metadata.name = 'outro';
    await emitir('USER_UPDATED', mudou);
    expect(result.current.user?.user_metadata.name).toBe('outro');
    expect(result.current.session?.access_token).toBe('token-novo');
  });

  it('refreshProfile lê de novo: quem acabou de gravar não recebe o valor antigo', async () => {
    const { result } = await entrar();
    h.nome = 'Ana Maria';
    await act(() => result.current.refreshProfile());
    expect(result.current.profile?.name).toBe('Ana Maria');
  });

  it('sair e entrar com outra pessoa não reaproveita o perfil', async () => {
    const { result } = await entrar();
    await emitir('SIGNED_OUT', null);
    expect(result.current.profile).toBeNull();
    h.nome = 'Bia';
    await emitir('SIGNED_IN', sessao('user-b'));
    await waitFor(() => expect(result.current.profile?.id).toBe('perfil-user-b'));
    expect(result.current.profile?.name).toBe('Bia');
  });
});
