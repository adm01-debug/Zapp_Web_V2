import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// Fronteira: só o hook de CRM é dublado (ele chama a RPC `talkx_contact_attributes_batch`
// via React Query). useTradeOffer, useMinQuantityAlternative e useFreightEstimate são os
// hooks reais do painel.
const h = vi.hoisted(() => ({ estado: vi.fn() }));
vi.mock('@/hooks/crm/useContactCrmAttributes', async () => {
  const real = await vi.importActual<typeof import('@/hooks/crm/useContactCrmAttributes')>(
    '@/hooks/crm/useContactCrmAttributes',
  );
  return {
    ...real,
    useContactCrmAttributes: () => h.estado(),
    buscarAtributosCrm: async () => h.estado().data,
  };
});

import { RadarPhase8to15Panel } from '../RadarPhase8to15Panel';

function crmEstado(state: string | null) {
  return {
    data: state ? { state } : null,
    isLoading: false,
    isError: false,
    error: null,
  };
}

describe('RadarPhase8to15Panel — logística e oferta (CV-076/078/087)', () => {
  beforeEach(() => {
    h.estado.mockReset();
    h.estado.mockReturnValue(crmEstado(null));
  });

  it('pedido de desconto vira oferta de troca com script e botão', () => {
    const onInsertText = vi.fn();
    render(
      <RadarPhase8to15Panel
        lastClientMessage="Você consegue baixar o preço desse pedido?"
        draftText=""
        onInsertText={onInsertText}
      />,
    );

    expect(screen.getByText('Peça algo em troca da concessão')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Usar script de troca/i }));
    expect(onInsertText).toHaveBeenCalledWith(
      expect.stringContaining('condição especial'),
    );
  });

  it('pedido abaixo do mínimo vira alternativa de quantidade com botão', () => {
    const onInsertText = vi.fn();
    render(
      <RadarPhase8to15Panel
        lastClientMessage="Preciso de só umas 10 unidades, é pedido pequeno mesmo."
        draftText=""
        onInsertText={onInsertText}
      />,
    );

    expect(screen.getByText('Quantidade abaixo do mínimo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Usar sugestão/i }));
    expect(onInsertText).toHaveBeenCalledWith(expect.stringContaining('30 unidades'));
  });

  it('contato com UF cadastrada mostra frete estimado', () => {
    h.estado.mockReturnValue(crmEstado('RJ'));

    render(
      <RadarPhase8to15Panel
        lastClientMessage="Oi, bom dia."
        draftText=""
        contactId="11111111-1111-4111-8111-111111111111"
        onInsertText={() => {}}
      />,
    );

    expect(screen.getByText(/Frete estimado: R\$ 40 – R\$ 80/)).toBeInTheDocument();
    expect(screen.getByText(/2–3 dias úteis/)).toBeInTheDocument();
  });

  it('sem contato e sem gatilho nenhum dos três cards aparece', () => {
    render(
      <RadarPhase8to15Panel lastClientMessage="Oi, bom dia." draftText="" onInsertText={() => {}} />,
    );

    expect(screen.queryByText('Peça algo em troca da concessão')).not.toBeInTheDocument();
    expect(screen.queryByText('Quantidade abaixo do mínimo')).not.toBeInTheDocument();
    expect(screen.queryByText(/Frete estimado/)).not.toBeInTheDocument();
  });
});
