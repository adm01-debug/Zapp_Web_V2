import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ContactCard } from '../ContactCard';
import { baseContact, noop } from './contactDeleteFixtures';

// SEC-SAIDAS_DE_INFORMACAO-10: clicar no telefone/e-mail entrega o dado a um app externo
// (WhatsApp, cliente de e-mail). O clique precisa deixar rastro em audit_logs.
const registrar = vi.fn().mockResolvedValue(undefined);
vi.mock('@/lib/security/externalHandoff', () => ({
  registrarHandoffExterno: (...args: unknown[]) => registrar(...(args as [])),
}));

vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  return { ...actual, useReducedMotion: () => true };
});

function cardProps(contact: ReturnType<typeof baseContact>) {
  return {
    contact,
    isSelected: false,
    onToggleSelect: noop,
    onOpenDetails: noop,
    onOpenChat: noop,
    onEdit: noop,
    onDelete: noop,
    index: 0,
  };
}

describe('ContactCard · encaminhamento para app externo', () => {
  beforeEach(() => registrar.mockClear());

  it('registra o clique no WhatsApp como handoff externo', () => {
    const contato = baseContact({ phone: '5511988887777' });
    render(<ContactCard {...cardProps(contato)} />);

    fireEvent.click(document.querySelector('a[href^="https://wa.me/"]')!);

    expect(registrar).toHaveBeenCalledWith(
      'whatsapp',
      expect.stringContaining('wa.me/5511988887777'),
      'cartao-de-contato',
    );
  });

  it('registra o clique no e-mail e avisa no title que abre app externo', () => {
    const contato = baseContact({ email: 'compras@cliente.com' });
    render(<ContactCard {...cardProps(contato)} />);

    const link = screen.getByText('compras@cliente.com').closest('a')!;
    expect(link.title).toContain('abre o app de e-mail (externo)');
    fireEvent.click(link);

    expect(registrar).toHaveBeenCalledWith('email', 'mailto:compras@cliente.com', 'cartao-de-contato');
  });
});
