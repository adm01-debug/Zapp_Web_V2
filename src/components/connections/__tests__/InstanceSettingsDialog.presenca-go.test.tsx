import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// E43: na Evolution GO o `set-presence` não existe. Depois do primeiro
// `notSupported` a aba "Presença" some do diálogo; antes disso continua lá.

vi.mock('@/hooks/integrations/useEvolutionApi', () => ({
  useEvolutionApi: () => ({
    isLoading: false,
    getSettings: vi.fn().mockResolvedValue({}),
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

beforeEach(() => {
  sessionStorage.clear();
  __resetUnsupportedForTests();
});

describe('InstanceSettingsDialog — aba Presença na Evolution GO', () => {
  it('mostra a aba enquanto a Edge não respondeu notSupported', async () => {
    render(abrir());
    expect(await screen.findByRole('tab', { name: /presença/i })).toBeInTheDocument();
  });

  it('esconde a aba depois do notSupported; as outras ficam', async () => {
    markUnsupported('set-presence');
    render(abrir());
    expect(await screen.findByRole('tab', { name: /config/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /privacidade/i })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /presença/i })).not.toBeInTheDocument();
  });
});
