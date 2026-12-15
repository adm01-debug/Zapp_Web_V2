import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ContactActionButtons } from '../ContactActionButtons';

/**
 * O menu tinha só "Bloquear", sempre igual: não havia estado de bloqueio na tela
 * (a RPC `set_contact_blocked` e `contacts.blocked_at` existiam no banco desde
 * 12/10/2026 sem nenhum chamador). Agora o rótulo diz a verdade sobre o contato.
 */
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));
vi.mock('@/hooks/gmail/useContactUnreadEmails', () => ({
  useContactUnreadEmails: () => ({ count: 0, status: 'ok' }),
}));
vi.mock('@/hooks/system/useCRMIntegrationEnabled', () => ({ useCRMIntegrationEnabled: () => false }));
vi.mock('@/hooks/integrations/useSyncToCRM', () => ({
  useSyncToCRM: () => ({ syncConversationAsync: vi.fn(), isSyncing: false, isConfigured: false }),
}));
vi.mock('@/hooks/system/useFeatureFlag', () => ({
  useFeatureFlag: (_key: string, fallback = false) => fallback,
}));
vi.mock('@/hooks/system/useNavigationHistory', () => ({ navigateToView: vi.fn() }));
vi.mock('@/components/ui/tooltip', () => ({
  TooltipProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipContent: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));

const contact = { id: 'c1', name: 'Maria Silva', phone: '+5511999999999', email: 'maria@test.com' };

/** O Radix abre o dropdown no pointerdown; o tile "Mais" é o do ícone de reticências. */
function abrirMenu() {
  const trigger = screen
    .getAllByTestId('contact-action-tile')
    .find((t) => t.querySelector('svg.lucide-ellipsis'))!;
  fireEvent.pointerDown(trigger);
  fireEvent.pointerUp(trigger);
  fireEvent.click(trigger);
}

describe('ContactActionButtons — rótulo da ação de bloqueio', () => {
  beforeEach(() => vi.clearAllMocks());

  it('contato não bloqueado: o menu oferece Bloquear', () => {
    render(<ContactActionButtons contact={contact} onStartCall={vi.fn()} />);
    abrirMenu();
    expect(screen.getByText('Bloquear')).toBeInTheDocument();
    expect(screen.queryByText('Desbloquear')).toBeNull();
  });

  it('contato bloqueado no banco: o menu oferece Desbloquear', () => {
    render(<ContactActionButtons contact={contact} onStartCall={vi.fn()} isContactBlocked />);
    abrirMenu();
    expect(screen.getByText('Desbloquear')).toBeInTheDocument();
    expect(screen.queryByText('Bloquear')).toBeNull();
  });

  it('o clique continua indo pelo onQuickAction("block"), que alterna no hook', () => {
    const onQuickAction = vi.fn();
    render(
      <ContactActionButtons contact={contact} onStartCall={vi.fn()} onQuickAction={onQuickAction} isContactBlocked />,
    );
    abrirMenu();
    fireEvent.click(screen.getByText('Desbloquear'));
    expect(onQuickAction).toHaveBeenCalledWith('block');
  });
});
