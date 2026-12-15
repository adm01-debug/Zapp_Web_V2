import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({ estado: vi.fn() }));

vi.mock('@/hooks/crm/useContactCrmAttributes', async () => {
  const real = await vi.importActual<typeof import('@/hooks/crm/useContactCrmAttributes')>(
    '@/hooks/crm/useContactCrmAttributes',
  );
  return { ...real, useContactCrmAttributes: () => h.estado() };
});

import { ContactCrmAttributesCard } from '../ContactCrmAttributesCard';

const DADOS = {
  contactId: '11111111-1111-4111-8111-111111111111',
  company: 'Promo Brindes',
  city: 'Goiânia',
  state: 'GO',
  sellerName: 'Marcos',
  relationshipStage: 'cliente',
  relationshipScore: 78,
  crmSentiment: 'positivo',
  leadSource: 'indicação',
  lastPurchaseAt: '2026-11-20T15:00:00+00:00',
  ordersCount: 12,
  totalSpent: 48500.5,
  avgTicket: 4041.71,
  rfmSegment: 'campeão',
  rfmRecencyDays: 16,
  rfmFrequency: 4,
  rfmMonetary: 5,
  updatedAt: '2026-12-05T10:00:00+00:00',
};

function estado(over: Record<string, unknown> = {}) {
  return { data: DADOS, isLoading: false, isError: false, error: null, ...over };
}

beforeEach(() => {
  h.estado.mockReset();
  h.estado.mockReturnValue(estado());
});

describe('ContactCrmAttributesCard', () => {
  it('mostra empresa, local, vendedor, pedidos e valores', () => {
    render(<ContactCrmAttributesCard contactId={DADOS.contactId} />);

    expect(screen.getByTestId('contato-crm-empresa')).toHaveTextContent('Promo Brindes');
    expect(screen.getByTestId('contato-crm-local')).toHaveTextContent('Goiânia / GO');
    expect(screen.getByTestId('contato-crm-vendedor')).toHaveTextContent('Marcos');
    expect(screen.getByTestId('contato-crm-pedidos')).toHaveTextContent('12');
    expect(screen.getByTestId('contato-crm-total')).toHaveTextContent('48.500,50');
    expect(screen.getByTestId('contato-crm-ticket')).toHaveTextContent('4.041,71');
    expect(screen.getByTestId('contato-crm-ultima-compra')).toHaveTextContent('20/11/2026');
  });

  it('mostra estágio, score, sentimento e RFM como selos', () => {
    render(<ContactCrmAttributesCard contactId={DADOS.contactId} />);

    const selos = screen.getByTestId('contato-crm-selos');
    expect(selos).toHaveTextContent('cliente');
    expect(selos).toHaveTextContent('score 78');
    expect(selos).toHaveTextContent('positivo');
    expect(selos).toHaveTextContent('RFM campeão');
  });

  it('ticket médio ausente mostra traço, não R$ 0,00', () => {
    h.estado.mockReturnValue(estado({ data: { ...DADOS, avgTicket: null } }));

    render(<ContactCrmAttributesCard contactId={DADOS.contactId} />);

    expect(screen.getByTestId('contato-crm-ticket')).toHaveTextContent('—');
  });

  it('sem compra registrada diz isso, não uma data inventada', () => {
    h.estado.mockReturnValue(estado({ data: { ...DADOS, lastPurchaseAt: null } }));

    render(<ContactCrmAttributesCard contactId={DADOS.contactId} />);

    expect(screen.getByTestId('contato-crm-ultima-compra')).toHaveTextContent('sem compra registrada');
  });

  it('carregando mostra esqueleto', () => {
    h.estado.mockReturnValue(estado({ data: undefined, isLoading: true }));

    render(<ContactCrmAttributesCard contactId={DADOS.contactId} />);

    expect(screen.getByTestId('contato-crm-carregando')).toBeInTheDocument();
    expect(screen.queryByTestId('contato-crm-dados')).toBeNull();
  });

  it('erro mostra aviso, não zeros', () => {
    h.estado.mockReturnValue(estado({ data: undefined, isError: true }));

    render(<ContactCrmAttributesCard contactId={DADOS.contactId} />);

    expect(screen.getByTestId('contato-crm-erro')).toBeInTheDocument();
    expect(screen.queryByTestId('contato-crm-dados')).toBeNull();
  });

  it('contato sem projeção (ou escondido pela RLS) mostra vazio', () => {
    h.estado.mockReturnValue(estado({ data: null }));

    render(<ContactCrmAttributesCard contactId={DADOS.contactId} />);

    expect(screen.getByTestId('contato-crm-vazio')).toBeInTheDocument();
    expect(screen.queryByTestId('contato-crm-dados')).toBeNull();
  });

  it('projeção existente mas toda vazia também mostra vazio', () => {
    h.estado.mockReturnValue(
      estado({
        data: {
          ...DADOS,
          company: null,
          city: null,
          state: null,
          sellerName: null,
          relationshipStage: null,
          relationshipScore: null,
          crmSentiment: null,
          leadSource: null,
          lastPurchaseAt: null,
          ordersCount: 0,
          totalSpent: 0,
          avgTicket: null,
          rfmSegment: null,
        },
      }),
    );

    render(<ContactCrmAttributesCard contactId={DADOS.contactId} />);

    expect(screen.getByTestId('contato-crm-vazio')).toBeInTheDocument();
  });
});
