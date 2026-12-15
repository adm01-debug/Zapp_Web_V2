/**
 * CV-137 — registrar o desfecho (fechou/perdeu) da conversa na aba IA.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const estado = vi.hoisted(() => ({
  desfechos: [] as unknown[],
  isLoading: false,
  isError: false,
  registrar: vi.fn(),
  refetch: vi.fn(),
}));
vi.mock('@/hooks/copilot/useCopilotOutcome', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/hooks/copilot/useCopilotOutcome')>();
  return { ...original, useCopilotOutcome: () => ({ ...estado, registrando: false }) };
});

import { ConversationOutcomeCard } from '../ConversationOutcomeCard';

afterEach(() => {
  cleanup();
  estado.desfechos = [];
  estado.isError = false;
  vi.clearAllMocks();
});

describe('ConversationOutcomeCard', () => {
  it('sem desfecho mostra o estado vazio e as duas ações', () => {
    render(<ConversationOutcomeCard contactId="c1" />);
    expect(screen.getByText('Nenhum desfecho registrado.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fechou' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Perdeu' })).toBeInTheDocument();
  });

  it('fechou envia valor e segmento', () => {
    render(<ConversationOutcomeCard contactId="c1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Fechou' }));
    fireEvent.change(screen.getByLabelText('Valor do pedido'), { target: { value: '1500,50' } });
    fireEvent.change(screen.getByLabelText('Segmento'), { target: { value: 'Bancos' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(estado.registrar).toHaveBeenCalledWith(
      { outcome: 'closed', dealValue: 1500.5, segment: 'Bancos' },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it('perdeu não pede valor do pedido', () => {
    render(<ConversationOutcomeCard contactId="c1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Perdeu' }));
    expect(screen.queryByLabelText('Valor do pedido')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(estado.registrar).toHaveBeenCalledWith(
      { outcome: 'lost', dealValue: null, segment: '' },
      expect.anything(),
    );
  });

  it('lista os desfechos já registrados', () => {
    estado.desfechos = [{ id: 'd1', outcome: 'closed', deal_value: 2000, segment: 'Bancos', seller_id: 'u1', created_at: '2026-12-01T10:00:00Z' }];
    render(<ConversationOutcomeCard contactId="c1" />);
    expect(screen.getByTestId('outcome-list').textContent).toContain('Fechou');
    expect(screen.getByTestId('outcome-list').textContent).toContain('Bancos');
  });
});
