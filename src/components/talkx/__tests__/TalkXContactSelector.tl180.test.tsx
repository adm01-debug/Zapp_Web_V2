/**
 * TL-180 — o selo do CRM 360 na lista de destinatários precisa dizer o ESTADO do
 * vínculo, não só o nome da empresa.
 *
 * O DEFEITO: `TalkXCRMBadge` começava com `if (!crmInfo?.company_name) return null`.
 * Com o CRM ligado, o contato vinculado mostrava empresa + RFM, mas o contato SEM
 * vínculo e o contato AINDA CARREGANDO ficavam iguais: nada aparecia. O pendente
 * de vínculo era invisível na tela onde ele deveria ser resolvido.
 *
 * O selo é montado direto (e não pela lista): a lista é virtualizada por
 * `@tanstack/react-virtual`, que em jsdom não tem elemento com altura e portanto
 * não renderiza linha nenhuma. O contrato preso aqui é o do selo.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TalkXCRMBadge } from '../TalkXContactSelector';

describe('TL-180 — estado do vínculo no selo do CRM 360', () => {
  // `CRMBatchResult` tem 8 campos; só os do selo importam aqui, o resto entra nulo.
  const semVinculo = {
    company_name: null,
    rfm_segment: null,
    rfm_score: null,
    logo_url: null,
    vendedor_nome: null,
    cliente_ativado: null,
    total_pedidos: null,
    valor_total_compras: null,
  };

  it('contato vinculado mostra a empresa e o score RFM', () => {
    render(
      <TalkXCRMBadge
        crmInfo={{
          ...semVinculo,
          company_name: 'Promo Brindes',
          rfm_segment: 'Champions',
          rfm_score: 9,
        }}
        isLoading={false}
      />,
    );
    expect(screen.getByText('Promo Brindes')).toBeInTheDocument();
    expect(screen.getByText('9')).toBeInTheDocument();
    expect(screen.queryByText(/Sem vínculo no CRM 360/)).toBeNull();
  });

  it('contato sem vínculo diz que está sem vínculo (antes: nada aparecia)', () => {
    render(<TalkXCRMBadge crmInfo={undefined} isLoading={false} />);
    const selo = screen.getByText(/Sem vínculo no CRM 360/);
    expect(selo).toBeInTheDocument();
    // O caminho de resolução precisa estar no title, senão o selo só informa.
    expect(selo.closest('[title]')?.getAttribute('title')).toMatch(/vínculo em lote/i);
  });

  it('resposta sem nome de empresa (vínculo sem empresa) também acusa pendência', () => {
    render(<TalkXCRMBadge crmInfo={semVinculo} isLoading={false} />);
    expect(screen.getByText(/Sem vínculo no CRM 360/)).toBeInTheDocument();
  });

  it('enquanto o CRM carrega, o selo diz CRM… e não acusa falta de vínculo', () => {
    render(<TalkXCRMBadge crmInfo={undefined} isLoading />);
    expect(screen.getByText('CRM…')).toBeInTheDocument();
    expect(screen.queryByText(/Sem vínculo no CRM 360/)).toBeNull();
  });
});
