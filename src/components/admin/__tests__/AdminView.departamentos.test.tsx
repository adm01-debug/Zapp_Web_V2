import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

/**
 * A aba "Departamentos" (RPC `departments_overview`) tem de estar MONTADA no
 * AdminView, não só existir como arquivo: o clique no botão da aba precisa chamar a
 * RPC e trazer os números. E como a função exige `is_admin` (42501 para os demais),
 * supervisor não deve nem ver a aba.
 */
const { papel, mockRpc } = vi.hoisted(() => ({
  papel: { isAdmin: true, isSupervisor: true, loading: false },
  mockRpc: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: mockRpc,
    from: () => ({
      select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }),
    }),
    functions: { invoke: vi.fn(async () => ({ data: null, error: null })) },
    auth: { getUser: async () => ({ data: { user: null }, error: null }) },
  },
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('@/hooks/system/useUserRole', () => ({ useUserRole: () => papel }));
vi.mock('../useAdminData', () => ({
  useAdminData: () => ({
    users: [],
    auditLogs: [],
    loading: false,
    fetchData: vi.fn(),
    handleRoleChange: vi.fn(),
    handleToggleActive: vi.fn(),
    handleSaveUser: vi.fn(),
    handleCreateUser: vi.fn(),
  }),
  accessLevelConfig: {
    basic: { label: 'Básico', description: '' },
    standard: { label: 'Padrão', description: '' },
    advanced: { label: 'Avançado', description: '' },
    full: { label: 'Completo', description: '' },
  },
  MIN_PASSWORD_LENGTH: 8,
  AUDIT_PAGE_SIZE: 50,
}));

import { AdminView } from '../AdminView';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

const DEPARTAMENTOS = [
  { department_id: '11111111-1111-4111-8111-111111111111', name: 'Comercial', is_active: true, member_count: 4, queue_count: 2, conversation_count: 37 },
  { department_id: '22222222-2222-4222-8222-222222222222', name: 'Suporte', is_active: true, member_count: 0, queue_count: 0, conversation_count: 0 },
];

beforeEach(() => {
  vi.clearAllMocks();
  papel.isAdmin = true;
  papel.isSupervisor = true;
  mockRpc.mockImplementation(async (nome: string) => (
    nome === 'departments_overview' ? { data: DEPARTAMENTOS, error: null } : { data: [], error: null }
  ));
});

describe('AdminView — aba "Departamentos"', () => {
  it('admin abre a aba e a tela mostra os números da RPC', async () => {
    render(<AdminView />, { wrapper: TestQueryWrapper });

    fireEvent.click(screen.getByRole('tab', { name: /Departamentos/ }));

    expect(await screen.findByText('Comercial')).toBeInTheDocument();
    expect(mockRpc).toHaveBeenCalledWith('departments_overview');
    expect(screen.getByTestId('resumo-sem-membro').textContent).toBe('1');
  });

  it('supervisor não vê a aba (a RPC exige admin)', () => {
    papel.isAdmin = false;
    render(<AdminView />, { wrapper: TestQueryWrapper });

    expect(screen.queryByRole('tab', { name: /Departamentos/ })).toBeNull();
    expect(mockRpc).not.toHaveBeenCalledWith('departments_overview');
  });
});
