import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const h = vi.hoisted(() => ({
  sessao: { user: { id: 'usuario-1' } } as { user: { id: string } } | null,
  listar: vi.fn(),
  reenviar: vi.fn(),
  descartar: vi.fn(),
  assinar: vi.fn(),
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ session: h.sessao }),
}));

vi.mock('@/services/outbound-message.service', () => ({
  listOfflineQueueForCurrentUser: h.listar,
  retryOfflineQueuedMessage: h.reenviar,
  discardOfflineQueuedMessage: h.descartar,
  subscribeOfflineQueue: h.assinar,
}));

import { OfflineQueueIndicator } from '../offline-queue-indicator';

function item(extra: Record<string, unknown> = {}) {
  return {
    clientMessageId: 'id-1',
    userId: 'usuario-1',
    contactId: 'contato-1',
    content: 'mensagem que nao saiu',
    messageType: 'text',
    mediaUrl: null,
    caption: null,
    replyToId: null,
    whatsappConnectionId: null,
    enqueuedAt: 1,
    attempts: 1,
    ...extra,
  };
}

describe('OfflineQueueIndicator (E009)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.sessao = { user: { id: 'usuario-1' } };
    h.assinar.mockReturnValue(() => {});
  });

  it('sem item pendente nao renderiza nada', async () => {
    h.listar.mockResolvedValue([]);
    const { container } = render(<OfflineQueueIndicator />);
    await waitFor(() => expect(h.listar).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra o item que desistiu e reenvia ao clicar em Reenviar', async () => {
    h.listar.mockResolvedValueOnce([item({ failed: true, failureReason: 'contato inexistente' })]);
    h.listar.mockResolvedValue([]);
    const { container } = render(<OfflineQueueIndicator />);

    const resumo = await screen.findByText(/1 mensagem\(ns\) não enviada/i);
    expect(resumo).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { expanded: false }));
    expect(screen.getByText(/contato inexistente/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Reenviar' }));
    await waitFor(() => expect(h.reenviar).toHaveBeenCalledWith('id-1'));
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('descartar tira o item da fila sem reenviar', async () => {
    h.listar.mockResolvedValueOnce([item()]);
    h.listar.mockResolvedValue([]);
    render(<OfflineQueueIndicator />);

    await screen.findByText(/1 mensagem\(ns\) aguardando envio/i);
    await userEvent.click(screen.getByRole('button', { expanded: false }));
    await userEvent.click(screen.getByRole('button', { name: 'Descartar mensagem da fila' }));
    expect(h.descartar).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /Confirmar: descartar/ }));

    await waitFor(() => expect(h.descartar).toHaveBeenCalledWith('id-1'));
    expect(h.reenviar).not.toHaveBeenCalled();
  });

  it('sem sessao nao le a fila', async () => {
    h.sessao = null;
    render(<OfflineQueueIndicator />);
    expect(h.listar).not.toHaveBeenCalled();
  });
});
