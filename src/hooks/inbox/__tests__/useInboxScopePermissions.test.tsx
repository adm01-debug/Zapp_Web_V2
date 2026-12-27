/**
 * Escopo da inbox por permissão: 'Todos' exige inbox.view_all, 'Departamento' exige
 * inbox.view_department (view_all cobre os dois). Falha de leitura e carregamento
 * não concedem nada; a tentativa indevida é auditada por log_unauthorized_inbox_scope
 * sem nunca quebrar a tela.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockRpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u1' } }),
}));

const mockWarn = vi.fn();
vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), warn: (...a: unknown[]) => mockWarn(...a), info: vi.fn(), debug: vi.fn() },
}));

import { useInboxScopePermissions } from '../useInboxScopePermissions';
import { queryClient } from '@/lib/queryClient';

const wrapper = ({ children }: { children: React.ReactNode }) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

/** Responde user_has_permission conforme o conjunto concedido. */
function concede(granted: string[]) {
  mockRpc.mockImplementation((fn: string, args: Record<string, string>) => {
    if (fn === 'user_has_permission') {
      return Promise.resolve({ data: granted.includes(args._permission_name), error: null });
    }
    return Promise.resolve({ data: null, error: null });
  });
}

beforeEach(() => {
  queryClient.clear();
  mockRpc.mockReset();
  mockWarn.mockReset();
});

describe('useInboxScopePermissions', () => {
  it('agente sem permissão: nada concedido e a tentativa vai para a RPC com o escopo "all"', async () => {
    concede([]);
    const { result } = renderHook(() => useInboxScopePermissions(), { wrapper });
    await waitFor(() => expect(result.current.settled).toBe(true));

    expect(result.current.canViewAll).toBe(false);
    expect(result.current.canViewDepartment).toBe(false);

    await act(async () => { await result.current.reportUnauthorized('all'); });
    expect(mockRpc).toHaveBeenCalledWith('log_unauthorized_inbox_scope', { p_scope: 'all' });
  });

  it('supervisor com as duas permissões: concedido e sem chamada de auditoria', async () => {
    concede(['inbox.view_all', 'inbox.view_department']);
    const { result } = renderHook(() => useInboxScopePermissions(), { wrapper });
    await waitFor(() => expect(result.current.settled).toBe(true));

    expect(result.current.canViewAll).toBe(true);
    expect(result.current.canViewDepartment).toBe(true);
    expect(mockRpc.mock.calls.some(([fn]) => fn === 'log_unauthorized_inbox_scope')).toBe(false);
  });

  it('com a matriz na carga inicial decide sem consultar permissão por permissão', async () => {
    const permissao = (name: string) => ({ role: 'supervisor', permission_id: name, permission: { id: name, name, description: null, category: 'inbox' } });
    mockRpc.mockImplementation((fn: string) => Promise.resolve(fn === 'app_bootstrap'
      ? { data: { roles: ['supervisor'], role_permissions: [permissao('inbox.view_department'), { ...permissao('inbox.view_all'), role: 'admin' }] }, error: null }
      : { data: true, error: null }));
    const { result } = renderHook(() => useInboxScopePermissions(), { wrapper });
    await waitFor(() => expect(result.current.settled).toBe(true));

    // view_all existe na matriz, mas só para admin: não vale para o supervisor.
    expect(result.current).toMatchObject({ canViewDepartment: true, canViewAll: false });
    expect(mockRpc.mock.calls.map(([fn]) => fn)).toEqual(['app_bootstrap']);
  });

  it('só inbox.view_department: departamento sim, todos não', async () => {
    concede(['inbox.view_department']);
    const { result } = renderHook(() => useInboxScopePermissions(), { wrapper });
    await waitFor(() => expect(result.current.settled).toBe(true));

    expect(result.current.canViewDepartment).toBe(true);
    expect(result.current.canViewAll).toBe(false);
  });

  it('enquanto carrega nada é concedido nem tratado como tentativa indevida', () => {
    mockRpc.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useInboxScopePermissions(), { wrapper });

    expect(result.current.loading).toBe(true);
    expect(result.current.settled).toBe(false);
    expect(result.current.canViewAll).toBe(false);
    expect(result.current.canViewDepartment).toBe(false);
  });

  it('erro ao ler a permissão: acesso negado (fail-closed) e sinaliza erro, sem "settled"', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    const { result } = renderHook(() => useInboxScopePermissions(), { wrapper });
    await waitFor(() => expect(result.current.error).toBe(true));

    expect(result.current.canViewAll).toBe(false);
    expect(result.current.canViewDepartment).toBe(false);
    expect(result.current.settled).toBe(false);
  });

  it('RPC de auditoria com erro ou exceção não quebra a tela (vira aviso no log)', async () => {
    concede([]);
    const { result } = renderHook(() => useInboxScopePermissions(), { wrapper });
    await waitFor(() => expect(result.current.settled).toBe(true));

    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'rls' } });
    await act(async () => { await result.current.reportUnauthorized('department'); });
    expect(mockWarn).toHaveBeenCalledTimes(1);

    mockRpc.mockRejectedValueOnce(new Error('rede'));
    await act(async () => { await result.current.reportUnauthorized('all'); });
    expect(mockWarn).toHaveBeenCalledTimes(2);
  });
});
