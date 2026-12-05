import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// GO-01: na Evolution GO a Edge responde `notSupported` para `get-settings`.
// Antes a aba "Config" mostrava erro genérico ("verifique a conexão") num
// recurso que simplesmente não existe no provedor. Agora o `notSupported`
// marca a ação e a aba some (mesmo padrão da aba Presença, E43).

const getSettings = vi.fn();

vi.mock('@/hooks/integrations/useEvolutionApi', () => ({
  useEvolutionApi: () => ({
    isLoading: false,
    getSettings,
    setSettings: vi.fn(),
    fetchProfile: vi.fn().mockResolvedValue({}),
    updateProfileName: vi.fn(),
    updateProfileStatus: vi.fn(),
    updateProfilePicture: vi.fn(),
    removeProfilePicture: vi.fn(),
    updatePrivacySettings: vi.fn(),
    findLabels: vi.fn(),
    setPresence: vi.fn(),
  }),
}));

vi.mock('@/lib/logger', () => ({
  getLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, children }: { open: boolean; children: React.ReactNode }) => (open ? <div>{children}</div> : null),
  DialogContent: ({ children }: { children: React.ReactNode }) => <section>{children}</section>,
  DialogHeader: ({ children }: { children: React.ReactNode }) => <header>{children}</header>,
  DialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
  DialogDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
}));

import { InstanceSettingsDialog } from '../InstanceSettingsDialog';
import { __resetUnsupportedForTests } from '@/hooks/evolution/useUnsupportedActions';

const abrir = () => (
  <InstanceSettingsDialog open onOpenChange={vi.fn()} instanceName="PRINCIPAL" connectionName="Principal" />
);

beforeEach(() => {
  sessionStorage.clear();
  __resetUnsupportedForTests();
  getSettings.mockReset();
});

describe('InstanceSettingsDialog — aba Config na Evolution GO (GO-01)', () => {
  it('notSupported não vira erro de conexão e some com a aba Config', async () => {
    getSettings.mockRejectedValue(Object.assign(new Error('Recurso não suportado'), { notSupported: true }));
    render(abrir());

    await waitFor(() => expect(screen.queryByRole('tab', { name: /config/i })).not.toBeInTheDocument());
    expect(screen.queryByText(/verifique a conexão/i)).not.toBeInTheDocument();
    // As outras abas continuam acessíveis.
    expect(screen.getByRole('tab', { name: /perfil/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /privacidade/i })).toBeInTheDocument();
  });

  it('falha real continua mostrando erro com "Tentar de novo"', async () => {
    getSettings.mockRejectedValue(new Error('timeout'));
    render(abrir());

    expect(await screen.findByRole('button', { name: /tentar de novo/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /config/i })).toBeInTheDocument();
  });
});