/**
 * F60 — seletor "Conexão de envio". Prova: aviso de `max_chars` da conexão
 * escolhida; erro e vazio não bloqueiam (fica a automática); conexão que sumiu da
 * lista volta para automática.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({
  query: { data: undefined as unknown, isLoading: false, isError: false },
}));

vi.mock('@/hooks/integrations/useMultiplixSendConnections', () => ({
  useMultiplixSendConnections: () => h.query,
}));

import { MultiplixConnectionPicker } from '../MultiplixConnectionPicker';

const CONNS = [
  { id: 'c-curta', name: 'Curta', capabilities: { max_chars: 10 } },
  { id: 'c-livre', name: 'Livre', capabilities: {} },
];

beforeEach(() => {
  h.query = { data: CONNS, isLoading: false, isError: false };
});

describe('MultiplixConnectionPicker', () => {
  it('avisa quando o texto passa do max_chars declarado da conexão escolhida', () => {
    render(<MultiplixConnectionPicker value="c-curta" onChange={vi.fn()} messageLength={11} />);
    expect(screen.getByRole('status')).toHaveTextContent('aceita até 10 caracteres');
  });

  it('sem max_chars declarado (ou automática) não avisa', () => {
    const { rerender } = render(<MultiplixConnectionPicker value="c-livre" onChange={vi.fn()} messageLength={5000} />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    rerender(<MultiplixConnectionPicker value={null} onChange={vi.fn()} messageLength={5000} />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('erro de leitura avisa e mantém a automática', () => {
    h.query = { data: undefined, isLoading: false, isError: true };
    render(<MultiplixConnectionPicker value={null} onChange={vi.fn()} messageLength={0} />);
    expect(screen.getByRole('alert')).toHaveTextContent('segue pela conexão automática');
  });

  it('lista vazia mostra o estado vazio', () => {
    h.query = { data: [], isLoading: false, isError: false };
    render(<MultiplixConnectionPicker value={null} onChange={vi.fn()} messageLength={0} />);
    expect(screen.getByText(/Nenhuma conexão conectada disponível/)).toBeInTheDocument();
  });

  it('conexão escolhida que sumiu da lista volta para automática', () => {
    const onChange = vi.fn();
    render(<MultiplixConnectionPicker value="caiu" onChange={onChange} messageLength={0} />);
    expect(onChange).toHaveBeenCalledWith(null);
  });
});
