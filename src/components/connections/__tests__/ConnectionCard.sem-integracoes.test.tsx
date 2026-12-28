import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

/** SL-075 E43: o item "Integrações (IA/Bots)" não pode mais existir. VERMELHO antes; VERDE depois. */

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));
vi.mock('@/hooks/ui/use-toast', () => ({ toast: vi.fn() }));
vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  return {
    ...actual,
    motion: { div: ({ children }: { children?: import('react').ReactNode }) => <div>{children}</div> },
      useReducedMotion: vi.fn(() => null),
  };
});
vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuItem: ({ children }: { children: React.ReactNode }) => <div role="menuitem">{children}</div>,
  DropdownMenuSeparator: () => <hr />,
}));
vi.mock('../BusinessHoursIndicator', () => ({ BusinessHoursIndicator: () => null }));
// t_a369905d: o item "Desativar" passou a ser exclusivo de admin; este teste
// valida o menu de um admin (o gate por supervisor é coberto em ConnectionCard.confirmacao.test.tsx).
vi.mock('@/hooks/system/useUserRole', () => ({
  useUserRole: () => ({ isAdmin: true, isSupervisor: true, roles: ['admin'], loading: false }),
}));

import { ConnectionCard } from '../ConnectionCard';

const connection = { id: 'conn-1', name: 'Principal', phone_number: '+55 11 90000-0000', instance_id: 'inst-1', status: 'connected', qr_code: null, is_default: true, created_at: '2026-10-08T00:00:00Z' };
const props = { connection, syncingHistory: null, onShowQrCode: vi.fn(), onCopyId: vi.fn(), onDisconnect: vi.fn(), onSetDefault: vi.fn(), onDelete: vi.fn(), onBusinessHours: vi.fn(), onQueues: vi.fn(), onSettings: vi.fn(), onSyncHistory: vi.fn() };

describe('ConnectionCard — menu sem as integrações que a GO não tem (E43)', () => {
  it('o item "Integrações (IA/Bots)" não existe mais no menu do card', () => {
    render(<ConnectionCard {...props} />);
    expect(screen.getByText('Configurações & Perfil')).toBeTruthy();
    expect(screen.getByText('Sincronizar Histórico')).toBeTruthy();
    expect(screen.getByText('Desativar')).toBeTruthy();
    expect(screen.queryByText(/Integrações \(IA\/Bots\)/)).toBeNull();
    expect(screen.queryByText(/Integrações/)).toBeNull();
  });

  it('o botão do menu do card tem aria-label com o nome da conexão', () => {
    render(<ConnectionCard {...props} />);
    expect(screen.getByRole('button', { name: 'Ações da conexão Principal' })).toBeTruthy();
  });

  it('axe não acusa botão sem nome no menu (button-name/aria-command-name)', async () => {
    const { container } = render(<ConnectionCard {...props} />);
    const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } });
    const semNome = results.violations.filter((v) =>
      ['button-name', 'aria-input-field-name', 'aria-toggle-field-name', 'aria-command-name'].includes(v.id),
    );
    expect(semNome).toEqual([]);
  });
});
