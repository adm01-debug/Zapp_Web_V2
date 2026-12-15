/**
 * Entrada para a página de instalação do app (PWA).
 *
 * `src/pages/Install.tsx` está registrada em `/install` (src/routes/AppRoutes.tsx:104), mas
 * nenhuma tela levava até ela: só chegava quem digitasse a URL. O cartão "Instalar aplicativo"
 * em Configurações › Dispositivos é a entrada pelo produto.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';

vi.mock('@/hooks/ui/useDeviceDetection', () => ({
  useDeviceDetection: () => ({
    devices: [],
    sessions: [],
    loading: false,
    currentDeviceId: null,
    trustDevice: vi.fn(),
    removeDevice: vi.fn(),
    endSession: vi.fn(),
    endAllOtherSessions: vi.fn(),
    refetch: vi.fn(),
  }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { DevicesPanel } from '../DevicesPanel';

function SondaDaRota() {
  const { pathname } = useLocation();
  return <div>{pathname}</div>;
}

describe('DevicesPanel — entrada para instalar o app', () => {
  it('mostra o cartão com um botão de nome acessível', () => {
    render(
      <MemoryRouter>
        <DevicesPanel />
      </MemoryRouter>,
    );

    expect(screen.getByText('Instalar aplicativo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver como instalar o aplicativo' })).toBeInTheDocument();
  });

  it('o botão leva à rota /install', async () => {
    render(
      <MemoryRouter initialEntries={['/configuracoes']}>
        <DevicesPanel />
        <SondaDaRota />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ver como instalar o aplicativo' }));

    expect(await screen.findByText('/install')).toBeTruthy();
  });
});
