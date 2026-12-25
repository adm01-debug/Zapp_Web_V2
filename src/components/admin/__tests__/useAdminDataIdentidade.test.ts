import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// E032: as ações administrativas sensíveis (troca de papel e ativar/desativar
// usuário) exigem prova de identidade recente. Sem a confirmação da tela, o
// hook NÃO chama a RPC: abre o diálogo de senha.
const { mockRpc, mockFrom } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: mockFrom.mockImplementation(() => ({
      select: vi.fn(() => Object.assign(
        Promise.resolve({ data: [], error: null }),
        {
          order: vi.fn().mockResolvedValue({ data: [], error: null }),
          in: vi.fn().mockResolvedValue({ data: [], error: null }),
        },
      )),
      update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
      insert: vi.fn().mockResolvedValue({ data: null, error: null }),
      delete: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
    })),
    rpc: mockRpc,
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'eu' } }, error: null }) },
  },
}));

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/services/auth.service', () => ({
  AuthService: { verifyPassword: vi.fn().mockResolvedValue({ error: null }) },
}));

import { useAdminData } from '@/components/admin/useAdminData';

describe('useAdminData — prova de identidade nas ações sensíveis (E032)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockResolvedValue({ data: null, error: null });
  });

  it('sem confirmação, trocar papel abre o diálogo e não chama a RPC', async () => {
    const { result } = renderHook(() => useAdminData('users', undefined, false));

    await act(async () => {
      await result.current.handleRoleChange('auth-1', 'admin');
    });

    expect(result.current.pedindoIdentidade).toBe(true);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('sem confirmação, ativar/desativar abre o diálogo e não chama a RPC', async () => {
    const { result } = renderHook(() => useAdminData('users', undefined, false));

    await act(async () => {
      await result.current.handleToggleActive({
        id: 'prof-1', user_id: 'auth-1', name: 'Ana', email: null, avatar_url: null,
        nickname: null, signature: null, role: 'agent', job_title: null, department: null,
        phone: null, access_level: 'basic', max_chats: 5, can_download: true, is_active: true,
        created_at: new Date().toISOString(),
      });
    });

    expect(result.current.pedindoIdentidade).toBe(true);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('cancelar o diálogo fecha sem executar a ação', async () => {
    const { result } = renderHook(() => useAdminData('users', undefined, false));

    await act(async () => {
      await result.current.handleRoleChange('auth-1', 'admin');
    });
    act(() => result.current.cancelarProva());

    expect(result.current.pedindoIdentidade).toBe(false);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('com confirmação dada, a ação vai direto para a RPC', async () => {
    const { result } = renderHook(() => useAdminData('users', undefined, true));

    await act(async () => {
      await result.current.handleRoleChange('auth-1', 'supervisor');
    });

    expect(result.current.pedindoIdentidade).toBe(false);
    expect(mockRpc).toHaveBeenCalledWith('admin_set_role', { _user_id: 'auth-1', _role: 'supervisor' });
  });
});
