import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// GO-02 (mergeado sobre GO-01): na Evolution GO o `get/set-settings` não existe. A aba "Config" virava
// erro com "Tentar de novo" que nunca resolvia. Depois do primeiro
// `notSupported` a aba some do diálogo.

const getSettings = vi.hoisted(() => vi.fn());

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

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, children }: { open: boolean; children: React.ReactNode }) => (open ? <div>{children}</div> : null),
  DialogContent: ({ children }: { children: React.ReactNode }) => <section>{children}</section>,
  DialogHeader: ({ children }: { children: React.ReactNode }) => <header>{children}</header>,
  DialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
  DialogDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
}));

import { InstanceSettingsDialog } from '../InstanceSettingsDialog';
import { __resetUnsupportedForTests, markUnsupported } from '@/hooks/evolution/useUnsupportedActions';

const abrir = () => (
  <InstanceSettingsDialog open onOpenChange={vi.fn()} instanceName="PRINCIPAL" connectionName="Principal" />
);

const naoSuportado = () => Object.assign(new Error('not supported'), { notSupported: true });

beforeEach(() => {
  sessionStorage.clear();
  __resetUnsupportedForTests();
  getSettings.mockReset();
  getSettings.mockResolvedValue({});
});

describe('InstanceSettingsDialog — aba Config na Evolution GO', () => {
  it('mostra a aba enquanto a Edge não respondeu notSupported', async () => {
    render(abrir());
    expect(await screen.findByRole('tab', { name: /config/i })).toBeInTheDocument();
  });

  it('esconde a aba depois do notSupported, sem depender de recarregar a página', async () => {
    getSettings.mockRejectedValue(naoSuportado());
    render(abrir());
    // O usuário vê a aba sumir sozinha, e o Perfil (que continua funcionando) é o foco.
    expect(await screen.findByRole('tab', { name: /perfil/i })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /config/i })).not.toBeInTheDocument();
  });

  it('esconde a aba numa próxima abertura depois da marca', async () => {
    markUnsupported('get-settings');
    render(abrir());
    expect(await screen.findByRole('tab', { name: /perfil/i })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /config/i })).not.toBeInTheDocument();
  });

  it('falha comum mantém a aba e o "Tentar de novo"', async () => {
    getSettings.mockRejectedValue(new Error('timeout'));
    render(abrir());
    expect(await screen.findByRole('tab', { name: /config/i })).toBeInTheDocument();
  });
});