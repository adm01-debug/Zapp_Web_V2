import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

// Mock supabase: E032 levou desativar/reativar para a RPC `admin_set_user_active`
// (SECURITY DEFINER). Ela confere a prova de identidade e o piso do último admin;
// a revogação real das sessões continua no trigger server-side, então
// `functions.invoke` NÃO deve ser chamado por essa ação administrativa.
const { mockRpc, mockInvoke } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockInvoke: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnValue({
        order: vi.fn().mockResolvedValue({ data: [], error: null }),
        in: vi.fn().mockResolvedValue({ data: [], error: null }),
      }),
      update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
      insert: vi.fn().mockResolvedValue({ data: null, error: null }),
      delete: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
    })),
    rpc: mockRpc,
    functions: { invoke: mockInvoke },
  },
}));

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));

import { useAdminData, type UserWithRole } from '@/components/admin/useAdminData';
import { toast } from 'sonner';

function makeUser(overrides: Partial<UserWithRole> = {}): UserWithRole {
  return {
    id: 'prof-1',
    user_id: 'auth-1',
    name: 'Test User',
    email: 'test@test.com',
    avatar_url: null,
    nickname: null,
    signature: null,
    role: 'agent',
    job_title: null,
    department: null,
    phone: null,
    access_level: 'basic',
    max_chats: 5,
    can_download: true,
    is_active: true,
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

describe('useAdminData.handleToggleActive — revogação via contrato backend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockResolvedValue({ error: null });
  });

  it('ao desativar chama admin_set_user_active com _active=false e NÃO invoca a Edge Function (a revogação é do trigger server-side)', async () => {
    const { result } = renderHook(() => useAdminData('users', undefined, true));
    await act(async () => {
      await result.current.handleToggleActive(makeUser({ is_active: true }));
    });

    expect(mockRpc).toHaveBeenCalledWith('admin_set_user_active', { _user_id: 'prof-1', _active: false });
    expect(mockInvoke).not.toHaveBeenCalled();
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('ao reativar chama admin_set_user_active com _active=true e não cria sessão nem dispara revogação', async () => {
    const { result } = renderHook(() => useAdminData('users', undefined, true));
    await act(async () => {
      await result.current.handleToggleActive(makeUser({ is_active: false }));
    });

    expect(mockRpc).toHaveBeenCalledWith('admin_set_user_active', { _user_id: 'prof-1', _active: true });
    expect(mockInvoke).not.toHaveBeenCalled();
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('trata erro da RPC sem anunciar sucesso', async () => {
    mockRpc.mockResolvedValue({ error: { message: 'rls denied' } });
    const { result } = renderHook(() => useAdminData('users', undefined, true));
    await act(async () => {
      await result.current.handleToggleActive(makeUser({ is_active: true }));
    });

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('reentrada (duplo clique) do mesmo usuário não duplica a chamada', async () => {
    let resolveRpc: (value: unknown) => void;
    mockRpc.mockImplementation(() => new Promise((resolve) => { resolveRpc = resolve; }));

    const { result } = renderHook(() => useAdminData('users', undefined, true));
    const user = makeUser({ is_active: true });

    let first: Promise<void> | undefined;
    let second: Promise<void> | undefined;
    act(() => {
      first = result.current.handleToggleActive(user);
      second = result.current.handleToggleActive(user);
    });

    await act(async () => {
      resolveRpc!({ error: null });
      await Promise.all([first, second]);
    });

    expect(mockRpc).toHaveBeenCalledTimes(1);
  });
});
