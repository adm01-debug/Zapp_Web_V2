import { render, screen, within, cleanup } from '@testing-library/react';
import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import React from 'react';

/**
 * E13 — conexão sem credencial no cartão da conexão.
 * A checagem de saúde grava health_status='no_credentials' (instância sem token
 * próprio ou 401/403 do provedor). O cartão precisa dizer "Sem credencial", não
 * "Desconectado", e orientar quem pode agir. Estados desconhecidos seguem caindo
 * em "Desconectado" (fallback inalterado).
 */

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));
vi.mock('@/hooks/ui/use-toast', () => ({ toast: vi.fn() }));
vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  return {
    ...actual,
    motion: { div: ({ children }: { children?: React.ReactNode }) => <div>{children}</div> },
      useReducedMotion: vi.fn(() => null),
  };
});
vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuItem: ({ children, onClick, disabled }: {
    children: React.ReactNode; onClick?: () => void; disabled?: boolean;
  }) => <button type="button" role="menuitem" onClick={onClick} disabled={disabled}>{children}</button>,
  DropdownMenuSeparator: () => <hr />,
}));
vi.mock('../BusinessHoursIndicator', () => ({ BusinessHoursIndicator: () => null }));

const { roleState } = vi.hoisted(() => ({
  roleState: { isAdmin: true, isSupervisor: true, roles: ['admin'] as string[], loading: false },
}));
vi.mock('@/hooks/system/useUserRole', () => ({ useUserRole: () => roleState }));

import { ConnectionCard } from '../ConnectionCard';

const baseConnection = {
  id: 'conn-1', name: 'Principal', phone_number: '+55 11 90000-0000', instance_id: 'inst-1',
  status: 'connected', qr_code: null, is_default: true, created_at: '2026-10-08T00:00:00Z',
};

function renderCard(extraProps: Record<string, unknown> = {}, connection = {}) {
  const props = {
    connection: { ...baseConnection, ...connection },
    syncingHistory: null,
    onShowQrCode: vi.fn(), onCopyId: vi.fn(), onDisconnect: vi.fn(), onSetDefault: vi.fn(),
    onDelete: vi.fn(), onBusinessHours: vi.fn(), onQueues: vi.fn(), onSettings: vi.fn(), onSyncHistory: vi.fn(),
    ...extraProps,
  };
  return { ...render(<ConnectionCard {...(props as Parameters<typeof ConnectionCard>[0])} />), props };
}

afterEach(() => cleanup());
beforeEach(() => { roleState.isAdmin = true; roleState.isSupervisor = true; });

const linha = () => screen.getByTestId('connection-health');

describe('ConnectionCard — selo "Sem credencial" (E13)', () => {
  it('no_credentials mostra "Sem credencial" com ícone e NÃO "Desconectado" na linha de saúde', () => {
    renderCard({}, { health_status: 'no_credentials' });
    expect(within(linha()).getByTestId('connection-health-label')).toHaveTextContent('Sem credencial');
    expect(within(linha()).queryByText(/Desconectado/)).toBeNull();
    expect(within(linha()).getByTestId('health-no-credentials')).toBeInTheDocument();
  });

  it('admin com a conexão fora do ar recebe a dica de "Sincronizar credencial" pelo Conectar', () => {
    renderCard({}, { health_status: 'no_credentials', status: 'disconnected' });
    expect(within(linha()).getByTestId('health-no-credentials-hint')).toHaveTextContent('Sincronizar credencial');
    expect(screen.getByRole('button', { name: /Conectar/ })).toBeInTheDocument();
  });

  it('admin com a sessão ainda conectada não recebe dica que aponta para um botão ausente', () => {
    renderCard({}, { health_status: 'no_credentials', status: 'connected' });
    expect(within(linha()).queryByTestId('health-no-credentials-hint')).toBeNull();
  });

  it('quem não é admin é orientado a pedir a um administrador', () => {
    roleState.isAdmin = false;
    roleState.isSupervisor = false;
    renderCard({}, { health_status: 'no_credentials' });
    expect(within(linha()).getByTestId('health-no-credentials-hint')).toHaveTextContent('Peça a um administrador');
  });

  it('disconnected continua "Desconectado" e sem selo de credencial', () => {
    renderCard({}, { health_status: 'disconnected' });
    expect(within(linha()).getByTestId('connection-health-label')).toHaveTextContent('Desconectado');
    expect(within(linha()).queryByTestId('health-no-credentials')).toBeNull();
  });

  it('healthy continua "Saudável"', () => {
    renderCard({}, { health_status: 'healthy' });
    expect(within(linha()).getByTestId('connection-health-label')).toHaveTextContent('Saudável');
  });

  it('estado desconhecido (unknown) mantém o fallback "Desconectado"', () => {
    renderCard({}, { health_status: 'unknown' });
    expect(within(linha()).getByTestId('connection-health-label')).toHaveTextContent('Desconectado');
  });
});
