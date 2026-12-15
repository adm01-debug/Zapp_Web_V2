// CS1 — consentimento LGPD do contato: estado atual, troca privada ao admin e trilha com autor.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const estado: {
  isAdmin: boolean;
  historico: unknown[];
  isPending?: boolean;
  isError?: boolean;
  mutate: ReturnType<typeof vi.fn>;
} = { isAdmin: true, historico: [], mutate: vi.fn() };

vi.mock('@/hooks/system/useUserRole', () => ({ useUserRole: () => ({ isAdmin: estado.isAdmin }) }));
vi.mock('@/hooks/crm/useContactConsentHistory', async () => {
  const real = await vi.importActual<typeof import('@/hooks/crm/useContactConsentHistory')>(
    '@/hooks/crm/useContactConsentHistory',
  );
  return {
    ...real,
    useContactConsentHistory: () => ({
      data: estado.historico,
      isPending: estado.isPending ?? false,
      isError: estado.isError ?? false,
    }),
    useSetContactConsent: () => ({ mutate: estado.mutate, isPending: false, variables: undefined }),
  };
});

import { ContactConsentPanel } from '../ContactConsentPanel';

describe('ContactConsentPanel', () => {
  beforeEach(() => {
    estado.isAdmin = true;
    estado.historico = [];
    estado.mutate = vi.fn();
    estado.isPending = false;
    estado.isError = false;
  });

  it('admin troca o consentimento e o pedido vai para o banco com o contato certo', () => {
    render(<ContactConsentPanel contactId="ctt-1" consentStatus="unknown" />);
    expect(screen.getByTestId('consent-status-atual')).toHaveTextContent('Desconhecido');
    fireEvent.click(screen.getByTestId('consent-btn-granted'));
    expect(estado.mutate).toHaveBeenCalledWith({ contactId: 'ctt-1', status: 'granted' });
    // O botão do estado atual fica desabilitado — não regrava o mesmo valor.
    expect(screen.getByTestId('consent-btn-unknown')).toBeDisabled();
  });

  it('não-admin só consulta: sem botões de troca, com o aviso explícito', async () => {
    // O mock do módulo é assíncrono (importActual): espera a troca de isAdmin chegar.
    estado.isAdmin = false;
    render(<ContactConsentPanel contactId="ctt-1" consentStatus="granted" />);
    expect(screen.queryByTestId('consent-btn-revoked')).not.toBeInTheDocument();
    expect(screen.getByTestId('consent-somente-leitura')).toBeInTheDocument();
  });

  it('histórico mostra de/para, autor e origem', () => {
    estado.historico = [
      {
        id: 'h1', contact_id: 'ctt-1', from_status: 'granted', to_status: 'revoked',
        source: 'admin', changed_by: 'u1', changed_by_name: 'Maria', changed_at: '2026-12-03T14:20:00Z',
      },
      {
        id: 'h2', contact_id: 'ctt-1', from_status: null, to_status: 'granted',
        source: 'system', changed_by: null, changed_by_name: null, changed_at: '2026-11-01T10:00:00Z',
      },
    ];
    render(<ContactConsentPanel contactId="ctt-1" consentStatus="revoked" />);
    const itens = screen.getAllByRole('listitem');
    expect(itens).toHaveLength(2);
    expect(itens[0]).toHaveTextContent('Concedido→Revogado');
    expect(itens[0]).toHaveTextContent('Maria');
    expect(itens[0]).toHaveTextContent('Admin (tela do contato)');
    expect(itens[1]).toHaveTextContent('Automático');
  });

  it('sem registro não inventa linha; erro de consulta não vira "sem registro"', () => {
    const { rerender } = render(<ContactConsentPanel contactId="ctt-1" consentStatus={null} />);
    expect(screen.getByTestId('consent-historico-vazio')).toBeInTheDocument();
    expect(screen.getByTestId('consent-status-atual')).toHaveTextContent('Desconhecido');

    estado.isError = true;
    rerender(<ContactConsentPanel contactId="ctt-1" consentStatus={null} />);
    expect(screen.getByTestId('consent-historico-erro')).toBeInTheDocument();
    expect(screen.queryByTestId('consent-historico-vazio')).not.toBeInTheDocument();
  });
});
