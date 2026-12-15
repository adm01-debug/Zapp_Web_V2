import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// GO-02 (mergeado sobre GO-01): na Evolution GO o `get/set-settings` não existe. A aba "Config" virava
// erro com "Tentar de novo" que nunca resolvia. Depois do primeiro
// `notSupported` a aba some do diálogo.

const getSettings = vi.hoisted(() => vi.fn());
const setSettings = vi.hoisted(() => vi.fn());
// Referência estável: o diálogo recarrega o perfil quando `fetchProfile` muda de identidade.
const fetchProfile = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/integrations/useEvolutionApi', () => ({
  useEvolutionApi: () => ({
    isLoading: false,
    getSettings,
    setSettings,
    fetchProfile,
    updateProfileName: vi.fn(),
    updateProfileStatus: vi.fn(),
    updateProfilePicture: vi.fn(),
    removeProfilePicture: vi.fn(),
    updatePrivacySettings: vi.fn(),
    findLabels: vi.fn(),
    setPresence: vi.fn(),
  }),
}));

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock('sonner', () => ({ toast: toastMock }));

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
  setSettings.mockReset();
  fetchProfile.mockReset();
  fetchProfile.mockResolvedValue({});
  toastMock.success.mockReset();
  toastMock.error.mockReset();
  toastMock.warning.mockReset();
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

  it('com a marca já existente, o Perfil abre como aba ativa', async () => {
    markUnsupported('get-settings');
    render(abrir());
    const perfil = await screen.findByRole('tab', { name: /perfil/i });
    expect(perfil).toHaveAttribute('aria-selected', 'true');
  });

  it('sem a marca, a Config abre como aba ativa', async () => {
    render(abrir());
    const config = await screen.findByRole('tab', { name: /config/i });
    expect(config).toHaveAttribute('aria-selected', 'true');
  });

  it('notSupported ao salvar vira aviso em português e esconde a aba', async () => {
    getSettings.mockResolvedValue({ rejectCall: true, msgCall: '', groupsIgnore: false, alwaysOnline: false, readMessages: false, readStatus: false, syncFullHistory: false });
    setSettings.mockRejectedValue(naoSuportado());
    render(abrir());
    fireEvent.click(await screen.findByRole('button', { name: /salvar configurações/i }));
    await vi.waitFor(() => expect(toastMock.warning).toHaveBeenCalledTimes(1));
    expect(toastMock.warning.mock.calls[0][0]).toMatch(/não está disponível nesta conexão do WhatsApp/);
    expect(toastMock.error).not.toHaveBeenCalled();
    expect(screen.queryByRole('tab', { name: /config/i })).not.toBeInTheDocument();
  });

  it('falha comum ao salvar continua sendo erro e mantém a aba', async () => {
    getSettings.mockResolvedValue({ rejectCall: true, msgCall: '', groupsIgnore: false, alwaysOnline: false, readMessages: false, readStatus: false, syncFullHistory: false });
    setSettings.mockRejectedValue(new Error('timeout'));
    render(abrir());
    fireEvent.click(await screen.findByRole('button', { name: /salvar configurações/i }));
    await vi.waitFor(() => expect(toastMock.error).toHaveBeenCalledWith('Erro ao salvar'));
    expect(toastMock.warning).not.toHaveBeenCalled();
    expect(screen.getByRole('tab', { name: /config/i })).toBeInTheDocument();
  });
});
