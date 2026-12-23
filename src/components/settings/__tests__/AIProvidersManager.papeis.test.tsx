import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

/**
 * IA-149 — matriz de papéis da aba "Gestão IA". O banco já é só-admin para
 * `ai_providers`; a tela passa a seguir a mesma regra: admin configura,
 * supervisor só acompanha a saúde (operação). O agente nem monta a aba
 * (coberto em SettingsView.test.tsx).
 */

const refetchSpy = vi.hoisted(() => vi.fn());
const roleState = vi.hoisted(() => ({
  isAdmin: false, isSupervisor: false, loading: false, rolesLoadError: false, refetch: refetchSpy,
}));
const useAIProvidersSpy = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/system/useUserRole', () => ({
  useUserRole: () => roleState,
}));

vi.mock('@/components/settings/ai-providers/useAIProviders', () => ({
  useAIProviders: () => {
    useAIProvidersSpy();
    return {
      providers: [],
      isLoading: false,
      dialogOpen: false,
      setDialogOpen: vi.fn(),
      editingId: null,
      form: {},
      setForm: vi.fn(),
      testing: null,
      saveMutation: { isPending: false, mutate: vi.fn() },
      deleteMutation: { mutate: vi.fn() },
      handleTest: vi.fn(),
      openEdit: vi.fn(),
      openNew: vi.fn(),
      toggleUseFor: vi.fn(),
    };
  },
}));

vi.mock('@/components/settings/ai-providers/AIProviderFormDialog', () => ({
  AIProviderFormDialog: () => <div data-testid="stub-form-dialog" />,
}));

vi.mock('@/components/settings/ai-providers/AIProviderHealthPanel', () => ({
  AIProviderHealthPanel: () => <div data-testid="stub-health-panel" />,
}));

// O alerta de credencial recusada faz a própria consulta (`ai_usage_logs`) e
// precisa de QueryClientProvider. Aqui o alvo é a matriz de papéis, então ele é
// substituído por um stub — o comportamento dele tem teste próprio.
vi.mock('@/components/settings/ai-providers/AIProviderCredentialAlert', () => ({
  AIProviderCredentialAlert: () => <div data-testid="stub-credential-alert" />,
}));

import { AIProvidersManager } from '../AIProvidersManager';

describe('AIProvidersManager — matriz de papéis (IA-149)', () => {
  beforeEach(() => {
    roleState.isAdmin = false;
    roleState.isSupervisor = false;
    roleState.loading = false;
    roleState.rolesLoadError = false;
    useAIProvidersSpy.mockClear();
    refetchSpy.mockClear();
  });

  it('admin: vê o CRUD de provedores e o painel de saúde', () => {
    roleState.isAdmin = true;
    roleState.isSupervisor = true;
    render(<AIProvidersManager />);

    expect(screen.getByRole('button', { name: /Novo Provedor/ })).toBeInTheDocument();
    expect(screen.getByText('Nenhum provedor configurado.')).toBeInTheDocument();
    expect(screen.getByTestId('stub-form-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('stub-health-panel')).toBeInTheDocument();
    expect(useAIProvidersSpy).toHaveBeenCalled();
  });

  it('supervisor: não vê o CRUD nem dispara a consulta de provedores, mas vê a saúde', () => {
    roleState.isSupervisor = true;
    render(<AIProvidersManager />);

    expect(screen.queryByRole('button', { name: /Novo Provedor/ })).not.toBeInTheDocument();
    expect(screen.queryByTestId('stub-form-dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Configuração de provedores restrita a administradores')).toBeInTheDocument();
    expect(screen.getByTestId('stub-health-panel')).toBeInTheDocument();
    expect(useAIProvidersSpy).not.toHaveBeenCalled();
  });

  it('papel carregando: não mostra o aviso de restrição nem o CRUD', () => {
    roleState.loading = true;
    render(<AIProvidersManager />);

    expect(screen.getByLabelText('Carregando permissões')).toBeInTheDocument();
    expect(screen.queryByText('Configuração de provedores restrita a administradores')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Novo Provedor/ })).not.toBeInTheDocument();
    expect(useAIProvidersSpy).not.toHaveBeenCalled();
  });

  it('erro ao ler papéis: mostra erro com "tentar de novo", não o aviso de restrição nem o CRUD', () => {
    roleState.rolesLoadError = true;
    render(<AIProvidersManager />);

    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível verificar suas permissões');
    expect(screen.queryByText('Configuração de provedores restrita a administradores')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Novo Provedor/ })).not.toBeInTheDocument();
    expect(useAIProvidersSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('stub-health-panel')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    expect(refetchSpy).toHaveBeenCalledTimes(1);
  });
});
