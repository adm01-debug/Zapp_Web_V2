import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { rpc, getUser, maybeSingle, toastSuccess, toastError } = vi.hoisted(() => ({
  rpc: vi.fn(),
  getUser: vi.fn(),
  maybeSingle: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpc(...args),
    auth: { getUser: () => getUser() },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => maybeSingle() }) }),
    }),
  },
}));

vi.mock('sonner', () => ({
  toast: { success: (...a: unknown[]) => toastSuccess(...a), error: (...a: unknown[]) => toastError(...a) },
}));

import { useOwnProfile, useSecureProfileUpdate } from '@/hooks/auth/useSecureProfile';

/**
 * `update_own_profile` devolve BOOLEAN: `false` quando não existe perfil para
 * `auth.uid()` — nenhum UPDATE aconteceu. Antes o hook tratava qualquer resposta
 * sem `error` como sucesso e anunciava "atualizado com sucesso" sobre uma gravação
 * que não ocorreu. Estes testes travam os dois lados.
 */
function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return React.createElement(QueryClientProvider, { client: qc }, children);
}

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
  maybeSingle.mockResolvedValue({
    data: { id: 'perf-1', name: 'Maria', email: null, phone: null, birthday: null, signature: null, nickname: null, job_title: null },
    error: null,
  });
  rpc.mockResolvedValue({ data: true, error: null });
});

describe('useOwnProfile', () => {
  it('lê o perfil do usuário logado', async () => {
    const { result } = renderHook(() => useOwnProfile(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.id).toBe('perf-1');
  });

  it('sem sessão devolve null em vez de consultar a tabela', async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const { result } = renderHook(() => useOwnProfile(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
    expect(maybeSingle).not.toHaveBeenCalled();
  });
});

describe('useSecureProfileUpdate', () => {
  it('grava pela RPC e confirma', async () => {
    const { result } = renderHook(() => useSecureProfileUpdate(), { wrapper });
    result.current.mutate({ display_name: 'Maria S.' });
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Perfil atualizado com sucesso'));
    expect(rpc).toHaveBeenCalledWith('update_own_profile', {
      p_display_name: 'Maria S.',
      p_avatar_url: undefined,
      p_phone: undefined,
      p_signature: undefined,
      p_birthday: undefined,
    });
  });

  it('RPC devolvendo false NÃO vira sucesso', async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const { result } = renderHook(() => useSecureProfileUpdate(), { wrapper });
    result.current.mutate({ display_name: 'Maria S.' });
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(String(toastError.mock.calls[0][0])).toContain('perfil não encontrado');
  });

  it('erro da RPC vira aviso, não sucesso', async () => {
    rpc.mockResolvedValue({ data: null, error: new Error('permission denied') });
    const { result } = renderHook(() => useSecureProfileUpdate(), { wrapper });
    result.current.mutate({ display_name: 'Maria S.' });
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});
